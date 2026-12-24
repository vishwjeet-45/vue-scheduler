import { describe, expect, it, vi } from 'vitest'
import { createFetchClient } from '../../src/api/fetchClient'
import { createAxiosClient } from '../../src/api/axiosClient'
import {
  createRestDataProvider,
  normalizeEventRecord,
  parseListPayload,
} from '../../src/api/restProvider'
import {
  createHttpError,
  extractValidationErrors,
  normalizeError,
  SchedulerApiError,
} from '../../src/api/errors'
import { fetchAllPages, withRetry } from '../../src/api/retry'
import { buildQueryString, interpolatePath, joinUrl } from '../../src/api/query'
import type { SchedulerDateRange } from '../../src/types/events'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const range: SchedulerDateRange = {
  start: new Date('2026-12-21'),
  end: new Date('2026-12-28'),
  startStr: '2026-12-21T00:00:00Z',
  endStr: '2026-12-28T00:00:00Z',
  startDate: '2026-12-21',
  endDate: '2026-12-28',
  timeZone: 'UTC',
}

describe('query helpers', () => {
  it('builds query strings with arrays and skips empty values', () => {
    expect(buildQueryString({ a: 1, b: ['x', 'y'], c: undefined, d: null, e: 'é' })).toBe(
      '?a=1&b=x&b=y&e=%C3%A9',
    )
    expect(buildQueryString({})).toBe('')
  })
  it('joins urls and interpolates paths', () => {
    expect(joinUrl('https://api.test/v1/', '/events')).toBe('https://api.test/v1/events')
    expect(joinUrl(undefined, '/events')).toBe('/events')
    expect(joinUrl('https://api.test', 'https://other.test/x')).toBe('https://other.test/x')
    expect(
      interpolatePath('/events/:id/assign/{resourceId}', { id: 'a b', resourceId: 'r1' }),
    ).toBe('/events/a%20b/assign/r1')
  })
})

describe('errors', () => {
  it('classifies HTTP errors and extracts Laravel-style validation errors', () => {
    const e = createHttpError(422, { message: 'Invalid', errors: { title: ['Required'] } })
    expect(e).toBeInstanceOf(SchedulerApiError)
    expect(e.kind).toBe('validation')
    expect(e.validationErrors).toEqual({ title: ['Required'] })
    expect(e.isRetryable).toBe(false)
    expect(createHttpError(503, null).isRetryable).toBe(true)
    expect(createHttpError(401, null).kind).toBe('http')
  })
  it('supports other validation formats', () => {
    expect(extractValidationErrors({ errors: [{ field: 'start', message: 'Bad' }] })).toEqual({
      start: ['Bad'],
    })
    expect(extractValidationErrors({ errors: { end: 'Too early' } })).toEqual({
      end: ['Too early'],
    })
  })
  it('normalizes aborts and network failures', () => {
    expect(normalizeError(new DOMException('x', 'AbortError')).isAborted).toBe(true)
    expect(normalizeError(new TypeError('Failed to fetch')).kind).toBe('network')
    expect(normalizeError({ code: 'ERR_CANCELED', name: 'CanceledError' }).isAborted).toBe(true)
  })
})

describe('createFetchClient', () => {
  it('sends method, params, JSON body and dynamic auth headers', async () => {
    let token = 'a'
    const fetchMock = vi.fn(async () => json(200, { ok: true }))
    const client = createFetchClient({
      baseURL: 'https://api.test',
      fetch: fetchMock,
      headers: async () => ({ Authorization: `Bearer ${token}` }),
    })
    await client.request({
      method: 'POST',
      url: '/events',
      params: { start: 'x' },
      data: { title: 'T' },
    })
    token = 'b'
    await client.request({ method: 'GET', url: '/events' })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.test/events?start=x')
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{"title":"T"}')
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer a')
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json')
    expect(
      new Headers((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].headers).get(
        'Authorization',
      ),
    ).toBe('Bearer b')
  })
  it('throws typed errors for non-2xx and handles empty bodies', async () => {
    const client = createFetchClient({
      fetch: async () => json(422, { errors: { title: ['Required'] } }),
    })
    await expect(client.request({ method: 'POST', url: '/e' })).rejects.toMatchObject({
      kind: 'validation',
      status: 422,
    })
    const empty = createFetchClient({ fetch: async () => new Response(null, { status: 204 }) })
    await expect(empty.request({ method: 'DELETE', url: '/e/1' })).resolves.toMatchObject({
      status: 204,
    })
  })
  it('passes the abort signal', async () => {
    const ctrl = new AbortController()
    const client = createFetchClient({
      fetch: (_url, init) =>
        new Promise((_, reject) =>
          init!.signal!.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          ),
        ),
    })
    const p = client.request({ method: 'GET', url: '/x', signal: ctrl.signal })
    ctrl.abort()
    await expect(p).rejects.toMatchObject({ isAborted: true })
  })
})

describe('createAxiosClient', () => {
  it('adapts any axios-like instance and maps errors', async () => {
    const instance = {
      request: vi.fn(async (config: { url: string }) => {
        if (config.url === '/fail')
          throw {
            isAxiosError: true,
            response: { status: 422, data: { errors: { title: ['x'] } }, statusText: '' },
          }
        return { data: [1], status: 200, headers: {} }
      }),
    }
    const client = createAxiosClient(instance)
    await expect(
      client.request({ method: 'GET', url: '/ok', params: { a: 1 } }),
    ).resolves.toMatchObject({ data: [1], status: 200 })
    expect(instance.request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', url: '/ok', params: { a: 1 } }),
    )
    await expect(client.request({ method: 'GET', url: '/fail' })).rejects.toMatchObject({
      kind: 'validation',
    })
  })
})

describe('createRestDataProvider', () => {
  function setup(
    responder: (req: { method: string; url: string; params?: unknown; data?: unknown }) => unknown,
    extra = {},
  ) {
    const calls: Array<{ method: string; url: string; params?: unknown; data?: unknown }> = []
    const client = {
      request: vi.fn(
        async (req: { method: string; url: string; params?: unknown; data?: unknown }) => {
          calls.push(req)
          return { data: responder(req), status: 200, headers: {} }
        },
      ),
    }
    return { calls, provider: createRestDataProvider({ client: client as never, ...extra }) }
  }
  const ctx = { signal: new AbortController().signal }

  it('fetches events with range, search, pagination and server-side filters', async () => {
    const { calls, provider } = setup(
      () => ({
        data: [{ id: 1, title: 'A', start: '2026-12-21', customer: { id: 9 } }],
        meta: { current_page: 1, last_page: 3, total: 25 },
      }),
      {
        paramNames: { pageSize: 'per_page', timeZone: false },
        filterParamNames: { status: 'filter[status]' },
        params: { include: 'customer' },
      },
    )
    const page = await provider.fetchEvents!(
      {
        range,
        filters: { status: ['pending', 'confirmed'], when: { start: '2026-12-01' } },
        search: 'visit',
        page: 1,
        pageSize: 10,
      },
      ctx,
    )
    expect(calls[0]!.params).toEqual({
      start: range.startStr,
      end: range.endStr,
      include: 'customer',
      search: 'visit',
      page: 1,
      per_page: 10,
      'filter[status]': ['pending', 'confirmed'],
      when_start: '2026-12-01',
    })
    expect(page).toMatchObject({ lastPage: 3, total: 25 })
    const first = (page as unknown as { data: Array<Record<string, unknown>> }).data[0]!
    expect(first).toMatchObject({ id: '1', title: 'A', extendedProps: { customer: { id: 9 } } })
  })

  it('CRUD uses dynamic endpoints, update method and unwraps responses', async () => {
    const { calls, provider } = setup(
      (req) =>
        req.method === 'DELETE'
          ? null
          : { data: { id: 'e1', title: 'Saved', start: '2026-12-21', extra: 1 } },
      {
        endpoints: {
          events: '/v2/bookings',
          event: ({ id }: { id: string }) => `/v2/bookings/${id}`,
        },
        updateMethod: 'PATCH',
      },
    )
    const created = await provider.createEvent!(
      { title: 'New', start: new Date(Date.UTC(2026, 11, 21, 9)) },
      ctx,
    )
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/v2/bookings' })
    expect((calls[0]!.data as { start: string }).start).toBe('2026-12-21T09:00:00.000Z')
    expect(created).toMatchObject({ id: 'e1', title: 'Saved', extendedProps: { extra: 1 } })
    await provider.updateEvent!('e1', { id: 'e1', title: 'X', start: '2026-12-21' }, ctx)
    expect(calls[1]).toMatchObject({ method: 'PATCH', url: '/v2/bookings/e1' })
    await provider.deleteEvent!('e1', ctx)
    expect(calls[2]).toMatchObject({ method: 'DELETE', url: '/v2/bookings/e1' })
    await provider.assignResource!('e1', 'w2', ctx)
    expect(calls[3]).toMatchObject({
      method: 'PATCH',
      url: '/events/e1/assign',
      data: { resourceId: 'w2' },
    })
    await provider.updateEventStatus!('e1', 'done', ctx)
    expect(calls[4]).toMatchObject({
      method: 'PATCH',
      url: '/events/e1/status',
      data: { status: 'done' },
    })
  })

  it('omits dedicated operations when disabled and supports resources', async () => {
    const { calls, provider } = setup(() => [{ id: 'r1', title: 'Room', floor: 2 }], {
      endpoints: { assignResource: false, eventStatus: false },
    })
    expect(provider.assignResource).toBeUndefined()
    expect(provider.updateEventStatus).toBeUndefined()
    const res = await provider.fetchResources!({ range }, ctx)
    expect(calls[0]).toMatchObject({ method: 'GET', url: '/resources' })
    expect((res as { data: unknown[] }).data[0]).toMatchObject({
      id: 'r1',
      extendedProps: { floor: 2 },
    })
  })

  it('custom transforms for custom response formats', async () => {
    const { provider } = setup(
      () => ({ payload: { rows: [{ key: 'k', name: 'N', from: '2026-12-21' }] } }),
      {
        transform: {
          events: (raw: {
            payload: { rows: Array<{ key: string; name: string; from: string }> }
          }) => raw.payload.rows.map((r) => ({ id: r.key, title: r.name, start: r.from })),
        },
      },
    )
    await expect(provider.fetchEvents!({ range, filters: {} }, ctx)).resolves.toEqual([
      { id: 'k', title: 'N', start: '2026-12-21' },
    ])
  })

  it('parses common list shapes', () => {
    expect(
      parseListPayload([{ id: 1, title: 'a', start: 'x' }], normalizeEventRecord).data,
    ).toHaveLength(1)
    expect(parseListPayload({ items: [], hasMore: true }, normalizeEventRecord)).toMatchObject({
      hasMore: true,
    })
    expect(
      parseListPayload({ results: [], next: null, count: 0 }, normalizeEventRecord).data,
    ).toEqual([])
  })
})

describe('retry & pagination', () => {
  it('retries retryable errors with backoff then succeeds', async () => {
    let n = 0
    const r = await withRetry(
      async () => {
        if (++n < 3) throw createHttpError(503, null)
        return 'ok'
      },
      { attempts: 3, delay: 1 },
    )
    expect(r).toBe('ok')
    expect(n).toBe(3)
  })
  it('never retries validation errors', async () => {
    let n = 0
    await expect(
      withRetry(
        async () => {
          n++
          throw createHttpError(422, {})
        },
        { attempts: 3, delay: 1 },
      ),
    ).rejects.toMatchObject({ kind: 'validation' })
    expect(n).toBe(1)
  })
  it('stops when aborted', async () => {
    const ctrl = new AbortController()
    let n = 0
    const p = withRetry(
      async () => {
        n++
        throw createHttpError(500, null)
      },
      { attempts: 5, delay: 50 },
      ctrl.signal,
    )
    ctrl.abort()
    await expect(p).rejects.toBeTruthy()
    expect(n).toBe(1)
  })
  it('fetches all pages via lastPage / total / hasMore', async () => {
    const pages = [[1, 2], [3, 4], [5]]
    const viaLast = await fetchAllPages(async (p) => ({ data: pages[p! - 1]!, lastPage: 3 }), {
      pageSize: 2,
    })
    expect(viaLast).toEqual([1, 2, 3, 4, 5])
    const viaSize = await fetchAllPages(async (p) => ({ data: pages[p! - 1]! }), { pageSize: 2 })
    expect(viaSize).toEqual([1, 2, 3, 4, 5])
    const unpaged = await fetchAllPages(async () => [9], undefined)
    expect(unpaged).toEqual([9])
  })
})
