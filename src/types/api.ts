import type { SchedulerDateRange, SchedulerEvent, SchedulerEventDraft } from './events'
import type { SchedulerFilterState } from './filters'
import type { SchedulerResource } from './resources'

// ---------------------------------------------------------------------------
// HTTP layer — the only contract an HTTP library has to satisfy.
// ---------------------------------------------------------------------------

export type SchedulerHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export type SchedulerQueryValue =
  string | number | boolean | null | undefined | Array<string | number | boolean>

export type SchedulerQueryParams = Record<string, SchedulerQueryValue>

export interface SchedulerHttpRequest {
  method: SchedulerHttpMethod
  /** Path or absolute URL. Relative paths are resolved by the client (e.g. against `baseURL`). */
  url: string
  params?: SchedulerQueryParams
  data?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
}

export interface SchedulerHttpResponse<T = unknown> {
  status: number
  data: T
  headers?: Record<string, string>
}

/**
 * Minimal HTTP client contract. Use `createFetchClient`, `createAxiosClient`
 * or implement it yourself to plug in any HTTP library.
 * Implementations must reject with a `SchedulerApiError` (or any error, which
 * is normalised) for non-2xx responses.
 */
export interface SchedulerHttpClient {
  request<T = unknown>(request: SchedulerHttpRequest): Promise<SchedulerHttpResponse<T>>
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type SchedulerApiErrorKind = 'network' | 'http' | 'validation' | 'aborted' | 'unknown'

/** Field-level validation errors, e.g. `{ title: ['Title is required'] }`. */
export type SchedulerValidationErrors = Record<string, string[]>

export type SchedulerOperation =
  | 'fetchEvents'
  | 'createEvent'
  | 'updateEvent'
  | 'deleteEvent'
  | 'fetchResources'
  | 'createResource'
  | 'updateResource'
  | 'deleteResource'
  | 'assignResource'
  | 'updateEventStatus'

// ---------------------------------------------------------------------------
// Data provider — the backend-agnostic integration point used by <Scheduler>.
// ---------------------------------------------------------------------------

export interface SchedulerRequestContext {
  /** Aborted when the request becomes obsolete (navigation, unmount, newer request). */
  signal: AbortSignal
}

export interface SchedulerFetchEventsQuery {
  range: SchedulerDateRange
  /** Values of filters marked `serverSide: true`, plus the search term under `search` if `serverSearch` is enabled. */
  filters: SchedulerFilterState
  search?: string
  /** 1-based page number when pagination is enabled. */
  page?: number
  pageSize?: number
}

export interface SchedulerFetchResourcesQuery {
  range?: SchedulerDateRange
  page?: number
  pageSize?: number
}

/** A page of results. Returning a bare array means "everything, no more pages". */
export interface SchedulerPage<T> {
  data: T[]
  /** Whether another page exists. Takes precedence over `total`/`lastPage`. */
  hasMore?: boolean
  total?: number
  page?: number
  lastPage?: number
}

export type SchedulerFetchResult<T> = T[] | SchedulerPage<T>

/**
 * Every operation is optional. Unimplemented mutations are applied locally only.
 * Mutations may resolve with the server's version of the record (e.g. with a
 * server-assigned id); it is merged into local state, preserving metadata.
 */
export interface SchedulerDataProvider {
  fetchEvents?(
    query: SchedulerFetchEventsQuery,
    ctx: SchedulerRequestContext,
  ): Promise<SchedulerFetchResult<SchedulerEvent>>
  createEvent?(
    event: SchedulerEventDraft,
    ctx: SchedulerRequestContext,
  ): Promise<SchedulerEvent | void>
  updateEvent?(
    id: string,
    event: SchedulerEvent,
    ctx: SchedulerRequestContext,
  ): Promise<SchedulerEvent | void>
  deleteEvent?(id: string, ctx: SchedulerRequestContext): Promise<void>
  fetchResources?(
    query: SchedulerFetchResourcesQuery,
    ctx: SchedulerRequestContext,
  ): Promise<SchedulerFetchResult<SchedulerResource>>
  createResource?(
    resource: Omit<SchedulerResource, 'id'> & { id?: string },
    ctx: SchedulerRequestContext,
  ): Promise<SchedulerResource | void>
  updateResource?(
    id: string,
    resource: SchedulerResource,
    ctx: SchedulerRequestContext,
  ): Promise<SchedulerResource | void>
  deleteResource?(id: string, ctx: SchedulerRequestContext): Promise<void>
  assignResource?(
    eventId: string,
    resourceId: string,
    ctx: SchedulerRequestContext,
  ): Promise<SchedulerEvent | void>
  updateEventStatus?(
    id: string,
    status: string,
    ctx: SchedulerRequestContext,
  ): Promise<SchedulerEvent | void>
}

export interface SchedulerRetryOptions {
  /** Extra attempts after the first failure. Default `2`. `0` disables automatic retry. */
  attempts?: number
  /** Initial delay in ms. Default `400`. */
  delay?: number
  /** Delay multiplier per attempt. Default `2`. */
  factor?: number
}

export interface SchedulerPaginationOptions {
  /** Page size sent to the provider. */
  pageSize: number
  /** Safety cap on pages loaded for a single range. Default `50`. */
  maxPages?: number
}

/** Options controlling how <Scheduler> talks to the data provider. */
export interface SchedulerApiOptions {
  /** Apply mutations immediately and roll back if the provider fails. Default `true`. */
  optimistic?: boolean
  /** Automatic retry for fetch operations (never for validation errors / 4xx). */
  retry?: SchedulerRetryOptions | false
  pagination?: SchedulerPaginationOptions
  /** Send the search box value to `fetchEvents` instead of filtering locally. */
  serverSearch?: boolean
  /** Debounce (ms) before refetching after a server-side filter/search change. Default `300`. */
  filterDebounce?: number
  /** Load resources via `fetchResources` when mounted. Default `true` when the provider implements it. */
  loadResources?: boolean
  /** Reload resources whenever the visible range changes. Default `false`. */
  resourcesPerRange?: boolean
}

export type SchedulerLoadStatus = 'idle' | 'loading' | 'success' | 'error'

export interface SchedulerApiSuccessPayload {
  operation: SchedulerOperation
  result: unknown
}
