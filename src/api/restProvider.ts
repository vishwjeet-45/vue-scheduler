import type {
  SchedulerDataProvider,
  SchedulerFetchEventsQuery,
  SchedulerFetchResourcesQuery,
  SchedulerFetchResult,
  SchedulerHttpClient,
  SchedulerHttpMethod,
  SchedulerPage,
  SchedulerQueryParams,
} from '../types/api'
import type { SchedulerEvent, SchedulerEventDraft } from '../types/events'
import type { SchedulerResource } from '../types/resources'
import { toIsoString } from '../utils/date'
import { interpolatePath } from './query'

/** An endpoint: a path template (`/events/:id`) or a function building the path. */
export type SchedulerEndpoint<TArgs extends Record<string, string> = Record<string, string>> =
  string | ((args: TArgs) => string)

export interface RestEndpoints {
  /** List / create events. Default `/events`. */
  events?: SchedulerEndpoint
  /** Single event. Default `/events/:id`. */
  event?: SchedulerEndpoint<{ id: string }>
  /** Assign a resource. Default `/events/:id/assign`. Set to `false` to use `updateEvent` instead. */
  assignResource?: SchedulerEndpoint<{ id: string; resourceId: string }> | false
  /** Update the status. Default `/events/:id/status`. Set to `false` to use `updateEvent` instead. */
  eventStatus?: SchedulerEndpoint<{ id: string; status: string }> | false
  /** List / create resources. Default `/resources`. */
  resources?: SchedulerEndpoint
  /** Single resource. Default `/resources/:id`. */
  resource?: SchedulerEndpoint<{ id: string }>
}

export interface RestQueryParamNames {
  start?: string
  end?: string
  timeZone?: string | false
  search?: string
  page?: string
  pageSize?: string
}

export interface RestTransforms {
  /** Raw list payload → events. Default handles arrays, `{data}`, `{items}`, `{results}` and common pagination meta. */
  events?: (raw: unknown) => SchedulerFetchResult<SchedulerEvent>
  /** Raw single-record payload → event. Default unwraps `{data}` and normalises the record. */
  event?: (raw: unknown) => SchedulerEvent | void
  resources?: (raw: unknown) => SchedulerFetchResult<SchedulerResource>
  resource?: (raw: unknown) => SchedulerResource | void
  /** Event → request body. Default sends the event with ISO date strings. */
  eventRequest?: (event: SchedulerEvent | SchedulerEventDraft) => unknown
  resourceRequest?: (resource: SchedulerResource | Omit<SchedulerResource, 'id'>) => unknown
}

export interface RestDataProviderOptions {
  client: SchedulerHttpClient
  endpoints?: RestEndpoints
  /** HTTP verb for updates. Default `PUT`. */
  updateMethod?: Extract<SchedulerHttpMethod, 'PUT' | 'PATCH'>
  /** Names of the query params sent with `fetchEvents`. */
  paramNames?: RestQueryParamNames
  /** Extra query params added to every list request (static or computed from the query). */
  params?:
    | SchedulerQueryParams
    | ((query: SchedulerFetchEventsQuery | SchedulerFetchResourcesQuery) => SchedulerQueryParams)
  /** Map server-side filter keys to query param names, e.g. `{ status: 'filter[status]' }`. */
  filterParamNames?: Record<string, string>
  transform?: RestTransforms
}

const KNOWN_EVENT_KEYS = new Set<string>([
  'id',
  'title',
  'start',
  'end',
  'allDay',
  'backgroundColor',
  'textColor',
  'borderColor',
  'classNames',
  'display',
  'status',
  'category',
  'categories',
  'description',
  'location',
  'icon',
  'url',
  'resourceId',
  'resourceIds',
  'editable',
  'startEditable',
  'durationEditable',
  'overlap',
  'recurrence',
  'permissions',
  'extendedProps',
])
const KNOWN_RESOURCE_KEYS = new Set<string>([
  'id',
  'title',
  'avatar',
  'color',
  'group',
  'parentId',
  'businessHours',
  'maxWeeklyHours',
  'available',
  'note',
  'extendedProps',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Normalise a raw record: stringify the id and move every unknown top-level key
 * into `extendedProps`, so no server metadata is ever lost.
 */
export function normalizeRecord<T extends { id: string }>(raw: unknown, known: Set<string>): T {
  if (!isRecord(raw)) throw new TypeError('[vue-scheduler] Expected an object record from the API')
  const out: Record<string, unknown> = {}
  const extra: Record<string, unknown> = isRecord(raw.extendedProps) ? { ...raw.extendedProps } : {}
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'extendedProps') continue
    if (known.has(key)) out[key] = value
    else extra[key] = value
  }
  if (out.id !== undefined && out.id !== null) out.id = String(out.id)
  if (Object.keys(extra).length) out.extendedProps = extra
  return out as T
}

export const normalizeEventRecord = (raw: unknown): SchedulerEvent =>
  normalizeRecord<SchedulerEvent>(raw, KNOWN_EVENT_KEYS)
export const normalizeResourceRecord = (raw: unknown): SchedulerResource =>
  normalizeRecord<SchedulerResource>(raw, KNOWN_RESOURCE_KEYS)

function unwrap(raw: unknown): unknown {
  return isRecord(raw) && 'data' in raw && !('id' in raw) ? raw.data : raw
}

/** Parse common list payload shapes into a page. */
export function parseListPayload<T>(
  raw: unknown,
  normalize: (item: unknown) => T,
): SchedulerPage<T> {
  let list: unknown = raw
  let meta: Record<string, unknown> = {}
  if (isRecord(raw)) {
    meta = raw
    list = raw.data ?? raw.items ?? raw.results ?? raw.records
    // Nested pagination envelope: { data: { data: [...], current_page, last_page } }
    if (isRecord(list) && Array.isArray(list.data)) {
      meta = list
      list = list.data
    }
    if (isRecord(meta.meta)) meta = { ...meta, ...meta.meta }
    if (isRecord(meta.pagination)) meta = { ...meta, ...meta.pagination }
  }
  if (!Array.isArray(list)) {
    throw new TypeError(
      '[vue-scheduler] Could not find a list in the API response; provide transform.events',
    )
  }
  const num = (...keys: string[]) => {
    for (const key of keys) if (typeof meta[key] === 'number') return meta[key] as number
    return undefined
  }
  const page = num('page', 'current_page', 'currentPage')
  const lastPage = num('lastPage', 'last_page', 'totalPages', 'total_pages', 'pages')
  let hasMore: boolean | undefined
  if (typeof meta.hasMore === 'boolean') hasMore = meta.hasMore
  else if (typeof meta.has_more === 'boolean') hasMore = meta.has_more
  else if ('next' in meta || 'next_page_url' in meta)
    hasMore = Boolean(meta.next ?? meta.next_page_url)
  return {
    data: list.map(normalize),
    page,
    lastPage,
    total: num('total', 'count', 'totalCount'),
    hasMore,
  }
}

function serializeDates<T extends { start?: unknown; end?: unknown }>(record: T): T {
  const out = { ...record } as Record<string, unknown>
  if (out.start instanceof Date || typeof out.start === 'number')
    out.start = toIsoString(out.start as Date)
  if (out.end instanceof Date || typeof out.end === 'number') out.end = toIsoString(out.end as Date)
  return out as T
}

function resolveEndpoint<A extends Record<string, string>>(
  endpoint: SchedulerEndpoint<A>,
  args: A,
): string {
  return typeof endpoint === 'function' ? endpoint(args) : interpolatePath(endpoint, args)
}

/**
 * Data provider for conventional REST/JSON APIs.
 * Every endpoint, param name, verb and payload transform is configurable.
 */
export function createRestDataProvider(options: RestDataProviderOptions): SchedulerDataProvider {
  const { client } = options
  const endpoints = {
    events: '/events',
    event: '/events/:id',
    assignResource: '/events/:id/assign',
    eventStatus: '/events/:id/status',
    resources: '/resources',
    resource: '/resources/:id',
    ...options.endpoints,
  } satisfies RestEndpoints
  const names: Required<Omit<RestQueryParamNames, 'timeZone'>> & { timeZone: string | false } = {
    start: 'start',
    end: 'end',
    timeZone: 'timeZone',
    search: 'search',
    page: 'page',
    pageSize: 'pageSize',
    ...options.paramNames,
  }
  const updateMethod = options.updateMethod ?? 'PUT'
  const t = options.transform ?? {}
  const parseEvent = (raw: unknown): SchedulerEvent | void => {
    if (t.event) return t.event(raw)
    const record = unwrap(raw)
    return isRecord(record) && record.id !== undefined ? normalizeEventRecord(record) : undefined
  }
  const parseResource = (raw: unknown): SchedulerResource | void => {
    if (t.resource) return t.resource(raw)
    const record = unwrap(raw)
    return isRecord(record) && record.id !== undefined ? normalizeResourceRecord(record) : undefined
  }
  const eventBody = t.eventRequest ?? ((event) => serializeDates(event))
  const resourceBody = t.resourceRequest ?? ((resource) => resource)
  const extraParams = (query: SchedulerFetchEventsQuery | SchedulerFetchResourcesQuery) =>
    typeof options.params === 'function' ? options.params(query) : (options.params ?? {})

  const provider: SchedulerDataProvider = {
    async fetchEvents(query, { signal }) {
      const params: SchedulerQueryParams = {
        [names.start]: query.range.startStr,
        [names.end]: query.range.endStr,
        ...extraParams(query),
      }
      if (names.timeZone) params[names.timeZone] = query.range.timeZone
      if (query.search) params[names.search] = query.search
      if (query.page !== undefined) params[names.page] = query.page
      if (query.pageSize !== undefined) params[names.pageSize] = query.pageSize
      for (const [key, value] of Object.entries(query.filters)) {
        if (value === undefined || value === null || value === '') continue
        const name = options.filterParamNames?.[key] ?? key
        if (Array.isArray(value)) {
          if (value.length) params[name] = value
        } else if (typeof value === 'object') {
          if (value.start) params[`${name}_start`] = value.start
          if (value.end) params[`${name}_end`] = value.end
        } else params[name] = value
      }
      const res = await client.request({
        method: 'GET',
        url: resolveEndpoint(endpoints.events, {}),
        params,
        signal,
      })
      return t.events ? t.events(res.data) : parseListPayload(res.data, normalizeEventRecord)
    },
    async createEvent(event, { signal }) {
      const res = await client.request({
        method: 'POST',
        url: resolveEndpoint(endpoints.events, {}),
        data: eventBody(event),
        signal,
      })
      return parseEvent(res.data)
    },
    async updateEvent(id, event, { signal }) {
      const res = await client.request({
        method: updateMethod,
        url: resolveEndpoint(endpoints.event, { id }),
        data: eventBody(event),
        signal,
      })
      return parseEvent(res.data)
    },
    async deleteEvent(id, { signal }) {
      await client.request({
        method: 'DELETE',
        url: resolveEndpoint(endpoints.event, { id }),
        signal,
      })
    },
    async fetchResources(query, { signal }) {
      const params: SchedulerQueryParams = { ...extraParams(query) }
      if (query.range) {
        params[names.start] = query.range.startStr
        params[names.end] = query.range.endStr
      }
      if (query.page !== undefined) params[names.page] = query.page
      if (query.pageSize !== undefined) params[names.pageSize] = query.pageSize
      const res = await client.request({
        method: 'GET',
        url: resolveEndpoint(endpoints.resources, {}),
        params,
        signal,
      })
      return t.resources
        ? t.resources(res.data)
        : parseListPayload(res.data, normalizeResourceRecord)
    },
    async createResource(resource, { signal }) {
      const res = await client.request({
        method: 'POST',
        url: resolveEndpoint(endpoints.resources, {}),
        data: resourceBody(resource),
        signal,
      })
      return parseResource(res.data)
    },
    async updateResource(id, resource, { signal }) {
      const res = await client.request({
        method: updateMethod,
        url: resolveEndpoint(endpoints.resource, { id }),
        data: resourceBody(resource),
        signal,
      })
      return parseResource(res.data)
    },
    async deleteResource(id, { signal }) {
      await client.request({
        method: 'DELETE',
        url: resolveEndpoint(endpoints.resource, { id }),
        signal,
      })
    },
  }
  // Only expose the dedicated operations when an endpoint exists; otherwise the
  // scheduler falls back to `updateEvent` with the modified event.
  if (endpoints.assignResource !== false) {
    const endpoint = endpoints.assignResource
    provider.assignResource = async (id, resourceId, { signal }) => {
      const res = await client.request({
        method: 'PATCH',
        url: resolveEndpoint(endpoint, { id, resourceId }),
        data: { resourceId },
        signal,
      })
      return parseEvent(res.data)
    }
  }
  if (endpoints.eventStatus !== false) {
    const endpoint = endpoints.eventStatus
    provider.updateEventStatus = async (id, status, { signal }) => {
      const res = await client.request({
        method: 'PATCH',
        url: resolveEndpoint(endpoint, { id, status }),
        data: { status },
        signal,
      })
      return parseEvent(res.data)
    }
  }
  return provider
}
