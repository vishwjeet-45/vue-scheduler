import type {
  SchedulerFetchResult,
  SchedulerPage,
  SchedulerPaginationOptions,
  SchedulerRetryOptions,
} from '../types/api'
import { sleep } from '../utils/helpers'
import { normalizeError } from './errors'

/**
 * Run `task`, retrying retryable failures (network, 5xx, 408, 429) with
 * exponential backoff. Validation errors, other 4xx and aborts are never retried.
 */
export async function withRetry<T>(
  task: () => Promise<T>,
  options: SchedulerRetryOptions | false | undefined,
  signal?: AbortSignal,
): Promise<T> {
  const attempts = options === false ? 0 : (options?.attempts ?? 2)
  const factor = options === false ? 1 : (options?.factor ?? 2)
  let delay = options === false ? 0 : (options?.delay ?? 400)
  for (let attempt = 0; ; attempt++) {
    try {
      return await task()
    } catch (error) {
      const normalized = normalizeError(error)
      if (attempt >= attempts || !normalized.isRetryable || signal?.aborted) throw normalized
      await sleep(delay, signal)
      delay *= factor
    }
  }
}

export function toPage<T>(result: SchedulerFetchResult<T>): SchedulerPage<T> {
  return Array.isArray(result) ? { data: result, hasMore: false } : result
}

/** Fetch every page of a paginated operation (capped by `maxPages`). */
export async function fetchAllPages<T>(
  fetchPage: (
    page: number | undefined,
    pageSize: number | undefined,
  ) => Promise<SchedulerFetchResult<T>>,
  pagination: SchedulerPaginationOptions | undefined,
  signal?: AbortSignal,
): Promise<T[]> {
  if (!pagination) return toPage(await fetchPage(undefined, undefined)).data
  const maxPages = pagination.maxPages ?? 50
  const all: T[] = []
  for (let page = 1; page <= maxPages; page++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const result = toPage(await fetchPage(page, pagination.pageSize))
    all.push(...result.data)
    const more =
      result.hasMore ??
      (result.lastPage !== undefined
        ? page < result.lastPage
        : result.total !== undefined
          ? all.length < result.total
          : result.data.length >= pagination.pageSize)
    if (!more || result.data.length === 0) break
  }
  return all
}
