import type { SchedulerHttpClient, SchedulerHttpRequest, SchedulerHttpResponse } from '../types/api'
import { createHttpError, normalizeError } from './errors'

/**
 * Structural subset of an Axios instance. Axios is NOT a dependency: pass your
 * own configured instance (interceptors, auth headers, baseURL all keep working).
 */
export interface AxiosLikeInstance {
  request(config: {
    method: string
    url: string
    params?: unknown
    data?: unknown
    headers?: Record<string, string>
    signal?: AbortSignal
  }): Promise<{ status: number; data: unknown; headers?: unknown }>
}

interface AxiosLikeError {
  response?: { status: number; data: unknown; statusText?: string }
}

function hasResponse(
  error: unknown,
): error is AxiosLikeError & { response: NonNullable<AxiosLikeError['response']> } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'response' in error &&
    typeof (error as AxiosLikeError).response?.status === 'number'
  )
}

function toHeaderRecord(headers: unknown): Record<string, string> | undefined {
  if (!headers || typeof headers !== 'object') return undefined
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(headers as Record<string, unknown>)) {
    if (typeof v === 'string') out[k.toLowerCase()] = v
  }
  return out
}

/** Wrap an Axios (or Axios-compatible) instance as a `SchedulerHttpClient`. */
export function createAxiosClient(instance: AxiosLikeInstance): SchedulerHttpClient {
  return {
    async request<T>(req: SchedulerHttpRequest): Promise<SchedulerHttpResponse<T>> {
      try {
        const response = await instance.request({
          method: req.method,
          url: req.url,
          params: req.params,
          data: req.data,
          headers: req.headers,
          signal: req.signal,
        })
        return {
          status: response.status,
          data: response.data as T,
          headers: toHeaderRecord(response.headers),
        }
      } catch (error) {
        if (hasResponse(error)) {
          throw createHttpError(
            error.response.status,
            error.response.data,
            error.response.statusText,
          )
        }
        throw normalizeError(error)
      }
    },
  }
}
