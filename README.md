# @vishwjeet/vue-scheduler

A fully customizable **Vue 3 scheduler and calendar** with **zero runtime dependencies**.
Month, week, day, list, year, custom-range, resource and timeline views, drag & drop, resizing, CRUD dialogs,
API integration, theming, i18n, timezones and permissions — all written from scratch, MIT-licensed, no
commercial plugins or licence keys required.

![Week view](docs/screenshots/week.png)

## Features

- **13+ views** — month, week, day, day-grid week/day, list day/week/month/year, year overview, custom range,
  timeline day/week/month/custom, resource day/week (workers, rooms, vehicles …).
- **Interactions** — drag & drop (mouse, pen and touch long-press), resize, range selection, click / double-click,
  external drag-in, overlap prevention, keyboard support. Every interaction can be switched off independently.
- **Event management** — built-in details / create / edit / duplicate / delete dialogs, or bring your own.
  Works in **controlled** (`v-model:events`) or **internal state** mode. `extendedProps` metadata is never lost.
- **Backend-agnostic API layer** — data-provider interface with ready adapters for `fetch`, Axios (no dependency)
  or any HTTP client: range loading, pagination, server-side filters, retry with backoff, request cancellation,
  optimistic updates with rollback, validation errors, custom response formats.
- **Resource scheduling** — per-resource columns and timeline rows, grouping, availability, working hours,
  colours, search, selection and re-assignment by drag.
- **Customization** — configure every toolbar item, sidebar section, calendar option, event style and label; replace
  any part with typed slots.
- **Theming** — light, dark and system themes, 25+ CSS variables, theme objects; no Tailwind or CSS framework required.
- **i18n & timezones** — English, Australian English and Hindi built in, custom locales, RTL, every label overridable;
  `local`, `UTC` or any IANA timezone with correct DST handling (uses the platform `Intl` API).
- **Accessible & responsive** — ARIA roles and labels, focus management, keyboard navigation, container-based
  breakpoints, mobile drawer and bottom-sheet dialogs.
- **TypeScript first** — strict types for props, events, slots, config, payloads and the imperative API.

## Installation

```bash
npm install @vishwjeet/vue-scheduler
```

Vue `^3.3` is the only peer dependency.

```ts
// main.ts
import { createApp } from 'vue'
import VueScheduler from '@vishwjeet/vue-scheduler'
import '@vishwjeet/vue-scheduler/style.css'
import App from './App.vue'

createApp(App).use(VueScheduler).mount('#app')
```

Or import components directly (tree-shakable):

```ts
import { Scheduler, SchedulerMiniCalendar } from '@vishwjeet/vue-scheduler'
import '@vishwjeet/vue-scheduler/style.css'
```

## Basic usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, type SchedulerEvent } from '@vishwjeet/vue-scheduler'

const events = ref<SchedulerEvent[]>([
  { id: '1', title: 'Team stand-up', start: '2026-12-21T09:00:00', end: '2026-12-21T09:30:00', status: 'confirmed' },
  { id: '2', title: 'Conference', start: '2026-12-28', end: '2026-12-31' },
])
</script>

<template>
  <Scheduler
    v-model:events="events"
    :views="['month', 'week', 'day', 'listWeek']"
    default-view="week"
    theme="light"
    locale="en-au"
    timezone="Australia/Sydney"
    @event-drop="({ event, oldEvent }) => console.log(oldEvent.start, '→', event.start)"
  />
</template>
```

## Connecting a backend

```ts
import { createFetchClient, createRestDataProvider } from '@vishwjeet/vue-scheduler'

const provider = createRestDataProvider({
  client: createFetchClient({
    baseURL: import.meta.env.VITE_API_URL,
    headers: () => ({ Authorization: `Bearer ${auth.token}` }), // evaluated per request
  }),
  endpoints: { events: '/bookings', event: '/bookings/:id' },
  updateMethod: 'PATCH',
})
```

```vue
<Scheduler :data-provider="provider" :config="{ api: { pagination: { pageSize: 100 } } }" @error="notify" />
```

See [API integration](docs/api-integration.md) for Axios, custom clients, custom response formats and
optimistic updates.

## Documentation

| Topic | |
| --- | --- |
| [Installation](docs/installation.md) | Setup, plugin options, SSR notes |
| [Configuration](docs/configuration.md) | Every config key with defaults |
| [Events](docs/events.md) | Event model, controlled vs internal state, recurrence, dates & timezones |
| [API integration](docs/api-integration.md) | Data providers, fetch/Axios/custom clients, pagination, retries, rollback |
| [Customization](docs/customization.md) | Toolbar, sidebar, event styles, interactions, permissions, responsive |
| [Theming](docs/theming.md) | Themes, CSS variables, dark mode |
| [Slots](docs/slots.md) | All slots and their typed props |
| [Callbacks](docs/callbacks.md) | All emitted events and payloads |
| [Resources](docs/resources.md) | Worker / room scheduling and timelines |
| [Localization](docs/localization.md) | Locales, RTL, labels, timezones |
| [API reference](docs/api-reference.md) | Props, methods, composables, utilities, types |
| [Examples](docs/examples.md) | Copy-paste recipes |
| [Publishing & licensing](docs/publishing.md) | Release workflow, licence audit |

A playground with 20 interactive demos lives in [`playground/`](playground): `npm run dev`.

## Screenshots

| Month | Resource timeline | Dark mode |
| --- | --- | --- |
| ![Month](docs/screenshots/month.png) | ![Timeline](docs/screenshots/resources.png) | ![Dark](docs/screenshots/dark.png) |

| Workers | API integration | Mobile |
| --- | --- | --- |
| ![Workers](docs/screenshots/workers.png) | ![API](docs/screenshots/api.png) | ![Mobile](docs/screenshots/mobile.png) |

## Browser support

Evergreen browsers (Chrome/Edge 105+, Firefox 110+, Safari 16+). Uses `Intl`, `ResizeObserver`, Pointer Events and CSS
container queries.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Calendar renders without styles | Import `@vishwjeet/vue-scheduler/style.css` once. |
| Events don't move after dragging | In controlled mode use `v-model:events` (or update `events` in `@update:events`). |
| Events appear at the wrong time | Floating strings (`2026-12-21T09:00:00`) are interpreted in the `timezone` prop; strings with `Z`/offsets are absolute. See [Events → Dates](docs/events.md#dates-and-timezones). |
| Unknown view warning | Check `views` / `defaultView` names ([list](docs/configuration.md#views)). Listen to `@config-issues` for details. |
| Duplicate id warning | Every event `id` must be unique. |

## Development

```bash
npm install
npm run dev            # playground at http://localhost:5173
npm test               # unit + component + integration tests (Vitest)
npm run test:e2e       # Playwright E2E against the playground
npm run lint && npm run typecheck
npm run build          # dist/: index.js (ESM), index.cjs, index.d.ts, style.css
npm run verify:pack    # npm pack → install into a fresh Vue app → build → browser smoke test
node scripts/license-report.mjs
```

## Author

Built by [Vishwjeet](https://www.vishwjeet.in/).

## License

[MIT](LICENSE). The package has no runtime dependencies; see [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)
for the tooling used to build and test it.
