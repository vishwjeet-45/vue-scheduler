import type { SchedulerHttpClient, SchedulerHttpRequest, SchedulerHttpResponse } from '../types/api'
import { createHttpError, normalizeError } from './errors'
import { buildQueryString, joinUrl } from './query'

type HeadersInput =
  Record<string, string> | (() => Record<string, string> | Promise<Record<string, string>>)

export interface FetchClientOptions {
  /** Prefix for relative request URLs. */
  baseURL?: string
  /**
   * Static headers or a (possibly async) function evaluated per request —
   * the place to attach auth tokens: `headers: () => ({ Authorization: `Bearer ${getToken()}` })`.
   */
  headers?: HeadersInput
  credentials?: RequestCredentials
  /** Custom fetch implementation (SSR, testing, instrumentation). Defaults to `globalThis.fetch`. */
  fetch?: typeof fetch
  /** Hook to modify the request before it is sent. */
  onRequest?: (
    request: SchedulerHttpRequest,
  ) => SchedulerHttpRequest | Promise<SchedulerHttpRequest>
  /** Hook called with every successful response. */
  onResponse?: (response: SchedulerHttpResponse) => void
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null
  const text = await response.text()
  if (!text) return null
  const type = response.headers.get('content-type') ?? ''
  if (type.includes('json') || /^[\s]*[[{]/.test(text)) {
    try {
      return JSON.parse(text) as unknown
    } catch {
      return text
    }
  }
  return text
}

/** HTTP client backed by the Fetch API. No dependencies. */
export function createFetchClient(options: FetchClientOptions = {}): SchedulerHttpClient {
  return {
    async request<T>(input: SchedulerHttpRequest): Promise<SchedulerHttpResponse<T>> {
      const req = options.onRequest ? await options.onRequest(input) : input
      const fetchImpl = options.fetch ?? globalThis.fetch
      if (!fetchImpl)
        throw new Error(
          '[vue-scheduler] fetch is not available; pass `fetch` to createFetchClient().',
        )
      const baseHeaders =
        typeof options.headers === 'function' ? await options.headers() : (options.headers ?? {})
      const headers: Record<string, string> = {
        Accept: 'application/json',
        ...baseHeaders,
        ...req.headers,
      }
      let body: BodyInit | undefined
      if (req.data !== undefined && req.method !== 'GET') {
        if (typeof FormData !== 'undefined' && req.data instanceof FormData) body = req.data
        else {
          headers['Content-Type'] ??= 'application/json'
          body = JSON.stringify(req.data)
        }
      }
      let response: Response
      try {
        response = await fetchImpl(
          joinUrl(options.baseURL, req.url) + buildQueryString(req.params),
          {
            method: req.method,
            headers,
            body,
            signal: req.signal,
            credentials: options.credentials,
          },
        )
      } catch (error) {
        throw normalizeError(error)
      }
      const data = await parseBody(response)
      if (!response.ok) throw createHttpError(response.status, data, response.statusText)
      const responseHeaders: Record<string, string> = {}
      response.headers.forEach((value, key) => (responseHeaders[key] = value))
      const result: SchedulerHttpResponse<T> = {
        status: response.status,
        data: data as T,
        headers: responseHeaders,
      }
      options.onResponse?.(result)
      return result
    },
  }
}
