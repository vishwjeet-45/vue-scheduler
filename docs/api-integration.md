# API integration

The scheduler never talks to a backend directly. It calls a **data provider** — an object with optional
methods — and the package ships helpers to build one from any HTTP client. No HTTP library is required or
bundled, and no URL or token is hard-coded anywhere.

```
<Scheduler>  ──►  SchedulerDataProvider  ──►  SchedulerHttpClient  ──►  your API
                  (createRestDataProvider       (createFetchClient /
                   or your own object)           createAxiosClient / custom)
```

Everything is optional: without a provider the scheduler works with local events only. With a provider,
operations it doesn't implement are applied locally.

## 1. Choose an HTTP client

### Fetch (built in)

```ts
import { createFetchClient } from '@vishwjeet/vue-scheduler'

const client = createFetchClient({
  baseURL: import.meta.env.VITE_API_URL,                   // never hard-coded in the package
  headers: async () => ({ Authorization: `Bearer ${await auth.getToken()}` }), // evaluated per request
  credentials: 'include',                                   // cookies / Sanctum / session auth
  onRequest: (req) => ({ ...req, headers: { ...req.headers, 'X-Tenant': tenant.id } }),
  onResponse: (res) => metrics.track(res.status),
})
```

### Axios (no dependency — pass your own instance)

```ts
import axios from 'axios'
import { createAxiosClient } from '@vishwjeet/vue-scheduler'

const http = axios.create({ baseURL: '/api' })
http.interceptors.request.use((c) => ((c.headers.Authorization = `Bearer ${store.token}`), c))

const client = createAxiosClient(http) // interceptors, auth and base URL keep working
```

### Any other client

Implement one method:

```ts
import type { SchedulerHttpClient } from '@vishwjeet/vue-scheduler'
import { createHttpError } from '@vishwjeet/vue-scheduler'

const client: SchedulerHttpClient = {
  async request({ method, url, params, data, headers, signal }) {
    const res = await myHttp.send({ method, url, query: params, body: data, headers, signal })
    if (res.status >= 400) throw createHttpError(res.status, res.body) // typed error, validation extraction
    return { status: res.status, data: res.body }
  },
}
```

## 2. Create a data provider

### REST provider

```ts
import { createRestDataProvider } from '@vishwjeet/vue-scheduler'

const provider = createRestDataProvider({
  client,
  endpoints: {
    events: '/events',                    // GET (list) / POST (create)
    event: '/events/:id',                 // PUT|PATCH / DELETE   (also `{id}` or a function)
    assignResource: '/events/:id/assign', // PATCH { resourceId } — `false` → uses updateEvent
    eventStatus: '/events/:id/status',    // PATCH { status }     — `false` → uses updateEvent
    resources: '/resources',
    resource: '/resources/:id',
  },
  updateMethod: 'PATCH',                  // default PUT
  paramNames: { start: 'from', end: 'to', pageSize: 'per_page', timeZone: false },
  params: (query) => ({ include: 'customer' }), // extra query params (static object or function)
  filterParamNames: { status: 'filter[status]' },
  transform: {
    events: (raw) => raw.payload.items.map(toSchedulerEvent),   // custom response formats
    event: (raw) => toSchedulerEvent(raw.payload),
    eventRequest: (event) => ({ ...event, starts_at: event.start }), // custom request bodies
  },
})
```

Requests sent by `fetchEvents`:

```
GET /events?start=2026-12-21T00:00:00%2B11:00&end=2026-12-28T00:00:00%2B11:00&timeZone=Australia/Sydney
    &search=visit&page=1&pageSize=100&status=pending&status=confirmed
```

Default response parsing understands:

- a bare array: `[{…}, {…}]`
- `{ data: [...] }`, `{ items: [...] }`, `{ results: [...] }`, `{ data: { data: [...] } }`
- pagination metadata: `meta.last_page`, `meta.total`, `last_page`, `total`, `hasMore`, `next` …
- single records wrapped in `{ data: {...} }`

Records are normalised: `id` becomes a string and **unknown top-level fields are moved into `extendedProps`**,
so `{ id: 7, title: 'Visit', start: '…', customer: {…} }` keeps `customer`.

### Writing your own provider

Any object satisfying `SchedulerDataProvider` works — GraphQL, Firebase, Supabase, IndexedDB, a Pinia store …

```ts
import type { SchedulerDataProvider } from '@vishwjeet/vue-scheduler'

const provider: SchedulerDataProvider = {
  async fetchEvents({ range, filters, search, page, pageSize }, { signal }) {
    const { data } = await gql(EVENTS_QUERY, { from: range.startStr, to: range.endStr, ...filters }, { signal })
    return data.events // or { data, hasMore, total, lastPage }
  },
  async createEvent(draft, { signal }) { return (await gql(CREATE, { input: draft }, { signal })).event },
  async updateEvent(id, event, { signal }) { /* … */ },
  async deleteEvent(id, { signal }) { /* … */ },
  // fetchResources, createResource, updateResource, deleteResource, assignResource, updateEventStatus
}
```

| Method | Called when | Return |
| --- | --- | --- |
| `fetchEvents(query, ctx)` | visible range / server filters / search change, `refetchEvents()` | `SchedulerEvent[]` or `{ data, hasMore?, total?, lastPage? }` |
| `createEvent(draft, ctx)` | form, select, external drop, duplicate, `addEvent()` | saved event (e.g. with server id) or nothing |
| `updateEvent(id, event, ctx)` | drag, resize, edit, `updateEvent()` | saved event or nothing |
| `deleteEvent(id, ctx)` | delete | — |
| `assignResource(eventId, resourceId, ctx)` | drag between resources, `assignResource()` | saved event or nothing |
| `updateEventStatus(id, status, ctx)` | status change in details, `updateEventStatus()` | saved event or nothing |
| `fetchResources(query, ctx)` | mount (or every range with `resourcesPerRange`), `refetchResources()` | resources or a page |
| `createResource` / `updateResource` / `deleteResource` | your code via the exported resource store | saved resource or nothing |

`ctx.signal` is aborted when the request becomes obsolete (navigation, newer query, unmount).

## 3. Use it

```vue
<Scheduler
  :data-provider="provider"
  :filters="[{ key: 'status', label: 'Status', type: 'multiselect', serverSide: true, options }]"
  :config="{ api: { optimistic: true, retry: { attempts: 3 }, pagination: { pageSize: 100 }, serverSearch: true } }"
  @loading="busy = $event"
  @error="({ error, operation }) => toast.error(`${operation}: ${error.message}`)"
  @api-success="({ operation }) => operation !== 'fetchEvents' && toast.success('Saved')"
/>
```

## Options

| `config.api` key | Default | Description |
| --- | --- | --- |
| `optimistic` | `true` | Apply changes immediately, roll back if the provider rejects. `false` → wait for the server and use its record (e.g. server ids) |
| `retry` | `{ attempts: 2, delay: 400, factor: 2 }` | Exponential backoff for **fetches** on network errors, 5xx, 408 and 429. Never for validation / other 4xx / aborts. `false` disables |
| `pagination` | — | `{ pageSize, maxPages = 50 }` — all pages of the range are loaded |
| `serverSearch` | `false` | Send the search box to `fetchEvents` instead of filtering locally |
| `filterDebounce` | `300` | ms before refetching after server-side filter/search changes |
| `loadResources` | auto | Load resources on mount when `fetchResources` exists and no `resources` prop is given |
| `resourcesPerRange` | `false` | Reload resources with every range change |

## Behaviour

- **Range-based loading** — `fetchEvents` receives the visible range (`startStr`/`endStr` with the calendar's
  offset, plus `startDate`/`endDate` and `timeZone`).
- **No duplicate requests** — an identical in-flight or already-loaded query is reused.
- **Cancellation** — navigating while a request is running aborts it (`AbortSignal`); its result is ignored.
  Saves in flight are allowed to finish when the component unmounts.
- **Loading / success / error states** — `@loading`, `@api-success`, `@error`, a loading overlay
  (`#loading` slot) and an error banner with **Retry** (`#error` slot). `getLoadStatus()` returns
  `idle | loading | success | error`.
- **Optimistic updates with rollback** — on failure the exact previous state is restored (deleted events
  return to their position) and `@error` fires with the `operation`.
- **Validation errors** — `400`/`422` responses are parsed into `{ field: ['message'] }`. Supported shapes:
  `{ errors: { title: ['…'] } }` (Laravel), `{ errors: { title: '…' } }`, `{ errors: [{ field, message }] }`
  and `{ detail: [{ loc: [..., 'title'], msg }] }` (FastAPI). The built-in form shows them next to the fields; `error.validationErrors` carries them.
- **Errors are typed** — every failure is a `SchedulerApiError` with `kind` (`network | http | validation |
  aborted | unknown`), `status`, `data`, `validationErrors`, `isRetryable`, `isAborted`.
- **Metadata preserved** — server responses are merged into the local event; fields the server omits are kept.

## Authentication

Authentication is your client's job — the package only forwards what your client sends:

- **Bearer tokens**: `createFetchClient({ headers: () => ({ Authorization: … }) })` (per request, so rotation works)
- **Cookies / sessions / CSRF**: `credentials: 'include'` and/or `onRequest` to add `X-XSRF-TOKEN`
- **Axios**: keep using your interceptors

The UI permission system does **not** replace server-side authorization: always authorise every request on the
backend.

## Mixing local and remote data

- `v-model:events` together with a provider keeps your local copy in sync with loaded data.
- `:loading="myStoreLoading"` shows the loading state for data you fetch yourself.
- `refetchEvents()` / `refetchResources()` reload on demand (e.g. after a websocket message).
