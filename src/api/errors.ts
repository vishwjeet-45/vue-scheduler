import type { SchedulerApiErrorKind, SchedulerValidationErrors } from '../types/api'

export interface SchedulerApiErrorInit {
  kind: SchedulerApiErrorKind
  status?: number
  validationErrors?: SchedulerValidationErrors
  data?: unknown
  cause?: unknown
}

/** Normalised error thrown by HTTP clients and surfaced through `@error`. */
export class SchedulerApiError extends Error {
  readonly kind: SchedulerApiErrorKind
  readonly status?: number
  readonly validationErrors?: SchedulerValidationErrors
  readonly data?: unknown

  constructor(message: string, init: SchedulerApiErrorInit) {
    super(message, init.cause === undefined ? undefined : { cause: init.cause })
    this.name = 'SchedulerApiError'
    this.kind = init.kind
    this.status = init.status
    this.validationErrors = init.validationErrors
    this.data = init.data
  }

  get isAborted(): boolean {
    return this.kind === 'aborted'
  }

  /** Network errors and 5xx/408/429 responses are worth retrying. */
  get isRetryable(): boolean {
    if (this.kind === 'network') return true
    if (this.kind !== 'http' || this.status === undefined) return false
    return this.status >= 500 || this.status === 408 || this.status === 429
  }
}

export function isSchedulerApiError(value: unknown): value is SchedulerApiError {
  return value instanceof SchedulerApiError
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Extract field errors from common validation payload shapes:
 * `{ errors: { field: ['msg'] } }`, `{ errors: { field: 'msg' } }`,
 * `{ errors: [{ field, message }] }`, `{ detail: [{ loc: [.., field], msg }] }`.
 */
export function extractValidationErrors(data: unknown): SchedulerValidationErrors | undefined {
  if (!isRecord(data)) return undefined
  const result: SchedulerValidationErrors = {}
  const errors = data.errors ?? data.detail
  if (isRecord(errors)) {
    for (const [field, value] of Object.entries(errors)) {
      if (Array.isArray(value)) result[field] = value.map(String)
      else if (value != null) result[field] = [String(value)]
    }
  } else if (Array.isArray(errors)) {
    for (const item of errors) {
      if (!isRecord(item)) continue
      const field =
        typeof item.field === 'string'
          ? item.field
          : Array.isArray(item.loc)
            ? String(item.loc[item.loc.length - 1])
            : typeof item.path === 'string'
              ? item.path
              : undefined
      const message = item.message ?? item.msg
      if (field && message != null) (result[field] ??= []).push(String(message))
    }
  }
  return Object.keys(result).length ? result : undefined
}

function messageFrom(data: unknown, fallback: string): string {
  if (isRecord(data)) {
    if (typeof data.message === 'string' && data.message) return data.message
    if (typeof data.error === 'string' && data.error) return data.error
    if (typeof data.title === 'string' && data.title) return data.title
  }
  if (typeof data === 'string' && data && data.length < 300) return data
  return fallback
}

/** Build an error for an HTTP response with a non-2xx status. */
export function createHttpError(status: number, data: unknown, statusText = ''): SchedulerApiError {
  const validationErrors =
    status === 422 || status === 400 ? extractValidationErrors(data) : undefined
  return new SchedulerApiError(
    messageFrom(data, statusText || `Request failed with status ${status}`),
    {
      kind: validationErrors || status === 422 ? 'validation' : 'http',
      status,
      data,
      validationErrors,
    },
  )
}

function isAbortLike(error: unknown): boolean {
  if (!isRecord(error) && !(error instanceof Error)) return false
  const e = error as { name?: unknown; code?: unknown; __CANCEL__?: unknown }
  return (
    e.name === 'AbortError' ||
    e.name === 'CanceledError' ||
    e.code === 'ERR_CANCELED' ||
    e.__CANCEL__ === true
  )
}

/** Convert anything thrown by a client or provider into a `SchedulerApiError`. */
export function normalizeError(error: unknown): SchedulerApiError {
  if (error instanceof SchedulerApiError) return error
  if (isAbortLike(error)) {
    return new SchedulerApiError('Request aborted', { kind: 'aborted', cause: error })
  }
  const code = (error as { code?: unknown } | null)?.code
  if (
    error instanceof TypeError ||
    code === 'ERR_NETWORK' ||
    code === 'ECONNABORTED' ||
    code === 'ETIMEDOUT'
  ) {
    return new SchedulerApiError((error as Error).message || 'Network error', {
      kind: 'network',
      cause: error,
    })
  }
  if (error instanceof Error) {
    return new SchedulerApiError(error.message, { kind: 'unknown', cause: error })
  }
  return new SchedulerApiError(typeof error === 'string' ? error : 'Unknown error', {
    kind: 'unknown',
    cause: error,
  })
}
