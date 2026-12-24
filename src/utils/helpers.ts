/** Small framework-agnostic helpers. */

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

type Mergeable = Record<string, unknown>

/**
 * Deep-merge plain objects (right wins). Arrays, functions, class instances and
 * Vue components are replaced, never merged. `undefined` values are ignored so
 * an omitted option never wipes a default.
 */
export function deepMerge<T extends object>(
  base: T,
  ...sources: Array<object | undefined | null>
): T {
  const out: Mergeable = { ...(base as Mergeable) }
  for (const source of sources) {
    if (!source) continue
    for (const [key, value] of Object.entries(source)) {
      if (value === undefined) continue
      const current = out[key]
      out[key] = isPlainObject(value) && isPlainObject(current) ? deepMerge(current, value) : value
    }
  }
  return out as T
}

/** Convert a number to `px`; pass strings through. */
export function toCssLength(value: string | number | undefined): string | undefined {
  if (value === undefined || value === '') return undefined
  return typeof value === 'number' ? `${value}px` : value
}

export interface Debounced<A extends unknown[]> {
  (...args: A): void
  cancel(): void
  flush(): void
}

export function debounce<A extends unknown[]>(
  fn: (...args: A) => void,
  wait: number,
): Debounced<A> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let lastArgs: A | undefined
  const debounced = ((...args: A) => {
    lastArgs = args
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      fn(...args)
    }, wait)
  }) as Debounced<A>
  debounced.cancel = () => {
    if (timer) clearTimeout(timer)
    timer = undefined
  }
  debounced.flush = () => {
    if (timer && lastArgs) {
      debounced.cancel()
      fn(...lastArgs)
    }
  }
  return debounced
}

/** Resolve after `ms`, rejecting with an AbortError if the signal aborts first. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

const PREFIX = '[vue-scheduler]'

/** Development warning. Never throws. */
export function warn(message: string, ...details: unknown[]): void {
  console.warn(`${PREFIX} ${message}`, ...details)
}

/** Read a dotted path from an object (`a.b.c`). */
export function getPath(source: unknown, path: string): unknown {
  let current: unknown = source
  for (const part of path.split('.')) {
    if (current === null || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[part]
  }
  return current
}

let counter = 0
/** Unique id. Uses `crypto.randomUUID` when available. */
export function generateId(prefix = 'evt'): string {
  const c = (globalThis as { crypto?: Crypto }).crypto
  if (c && typeof c.randomUUID === 'function') return `${prefix}-${c.randomUUID()}`
  counter += 1
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
