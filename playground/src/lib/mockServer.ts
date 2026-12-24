import { reactive } from 'vue'
import type { SchedulerEvent, SchedulerResource } from '@vishwjeet/vue-scheduler'

/**
 * In-memory REST backend for the API demo, exposed as a `fetch`-compatible
 * function. It mimics a typical JSON API: snake_case extra fields, `{ data,
 * meta }` envelopes, pagination, 422 validation errors and auth headers.
 */
export interface MockServerOptions {
  latency: number
  failRate: number
  /** Reject titles containing "invalid" with a 422 response. */
  validation: boolean
  pageSize: number
}

export interface RequestLogEntry {
  id: number
  method: string
  url: string
  status: number
  ms: number
  auth: boolean
}

export function createMockServer(seed: {
  events: SchedulerEvent[]
  resources: SchedulerResource[]
}) {
  const db = {
    events: seed.events.map((e) => toServer(e)),
    resources: seed.resources.map((r) => ({ ...r })),
  }
  const options = reactive<MockServerOptions>({
    latency: 450,
    failRate: 0,
    validation: true,
    pageSize: 10,
  })
  const log = reactive<RequestLogEntry[]>([])
  let nextId = 1000
  let logId = 0

  /** Server representation: extra fields live at the top level, as many APIs do. */
  function toServer(e: SchedulerEvent): Record<string, unknown> {
    const { extendedProps, ...rest } = e
    return { ...rest, ...extendedProps, updated_at: new Date().toISOString() }
  }

  const json = (status: number, body: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })

  function overlaps(e: Record<string, unknown>, start: string, end: string) {
    const s = String(e.start)
    const en = String(e.end ?? e.start)
    if (e.recurrence) return true
    return s.slice(0, 19) < end.slice(0, 19) && en.slice(0, 19) >= start.slice(0, 10)
  }

  function validate(body: Record<string, unknown>) {
    const errors: Record<string, string[]> = {}
    if (!body.title || String(body.title).trim() === '')
      errors.title = ['The title field is required.']
    if (
      options.validation &&
      String(body.title ?? '')
        .toLowerCase()
        .includes('invalid')
    )
      errors.title = ['The title may not contain the word "invalid".']
    if (!body.start) errors.start = ['The start field is required.']
    return Object.keys(errors).length ? errors : null
  }

  async function handle(
    method: string,
    path: string,
    params: URLSearchParams,
    body: Record<string, unknown> | null,
  ): Promise<Response> {
    const parts = path.replace(/^\/api\//, '').split('/')
    const [collection, id, action] = parts
    if (collection === 'events') {
      if (method === 'GET' && !id) {
        const start = params.get('start') ?? ''
        const end = params.get('end') ?? ''
        let list = db.events.filter((e) => overlaps(e, start, end))
        const statuses = params.getAll('status')
        if (statuses.length) list = list.filter((e) => statuses.includes(String(e.status)))
        const search = params.get('search')?.toLowerCase()
        if (search) list = list.filter((e) => String(e.title).toLowerCase().includes(search))
        const page = Number(params.get('page') ?? 1)
        const perPage = Number(params.get('per_page') ?? options.pageSize)
        const lastPage = Math.max(1, Math.ceil(list.length / perPage))
        return json(200, {
          data: list.slice((page - 1) * perPage, page * perPage),
          meta: { current_page: page, last_page: lastPage, total: list.length },
        })
      }
      if (method === 'POST' && !id) {
        const errors = validate(body ?? {})
        if (errors) return json(422, { message: 'The given data was invalid.', errors })
        const record = {
          ...body,
          id: `srv-${nextId++}`,
          created_by: 'demo-user',
          updated_at: new Date().toISOString(),
        }
        db.events.push(record)
        return json(201, { data: record })
      }
      const index = db.events.findIndex((e) => e.id === id)
      if (index < 0) return json(404, { message: `Event ${id} not found` })
      if (method === 'DELETE') {
        db.events.splice(index, 1)
        return json(204, null)
      }
      if (action === 'assign' && method === 'PATCH') {
        db.events[index] = {
          ...db.events[index],
          resourceId: body?.resourceId,
          updated_at: new Date().toISOString(),
        }
        return json(200, { data: db.events[index] })
      }
      if (action === 'status' && method === 'PATCH') {
        db.events[index] = {
          ...db.events[index],
          status: body?.status,
          updated_at: new Date().toISOString(),
        }
        return json(200, { data: db.events[index] })
      }
      if (method === 'PUT' || method === 'PATCH') {
        const errors = validate({ ...db.events[index], ...body })
        if (errors) return json(422, { message: 'The given data was invalid.', errors })
        db.events[index] = {
          ...db.events[index],
          ...body,
          id,
          updated_at: new Date().toISOString(),
        }
        return json(200, { data: db.events[index] })
      }
    }
    if (collection === 'resources' && method === 'GET') return json(200, { data: db.resources })
    return json(404, { message: 'Not found' })
  }

  const fetchImpl: typeof fetch = async (input, init) => {
    const started = performance.now()
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
      location.origin,
    )
    const method = (init?.method ?? 'GET').toUpperCase()
    const headers = new Headers(init?.headers)
    const signal = init?.signal
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, options.latency)
      signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        reject(new DOMException('Aborted', 'AbortError'))
      })
    })
    let response: Response
    if (!headers.get('authorization')) response = json(401, { message: 'Unauthenticated.' })
    else if (Math.random() < options.failRate)
      response = json(503, { message: 'Service temporarily unavailable (simulated).' })
    else {
      const body =
        typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null
      response = await handle(method, url.pathname, url.searchParams, body)
    }
    log.unshift({
      id: ++logId,
      method,
      url: url.pathname + url.search,
      status: response.status,
      ms: Math.round(performance.now() - started),
      auth: Boolean(headers.get('authorization')),
    })
    if (log.length > 40) log.pop()
    return response
  }

  return { fetch: fetchImpl, options, log, db }
}
