import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useSchedulerEvents } from '../../src/composables/useSchedulerEvents'
import { createHttpError } from '../../src/api/errors'
import { createDefaultConfig } from '../../src/core/defaults'
import type { SchedulerDataProvider } from '../../src/types/api'
import type { SchedulerDateRange, SchedulerEvent } from '../../src/types/events'

const range = (start: string, end: string): SchedulerDateRange => ({
  start: new Date(start),
  end: new Date(end),
  startStr: start,
  endStr: end,
  startDate: start,
  endDate: end,
  timeZone: 'UTC',
})
const R1 = range('2026-12-21', '2026-12-28')
const R2 = range('2026-12-28', '2027-01-04')

const ev = (id: string, extra: Partial<SchedulerEvent> = {}): SchedulerEvent => ({
  id,
  title: id,
  start: '2026-12-21T09:00:00',
  ...extra,
})

function makeStore(
  opts: {
    provider?: SchedulerDataProvider
    controlled?: () => SchedulerEvent[] | undefined
    initial?: SchedulerEvent[]
    optimistic?: boolean
    pagination?: { pageSize: number }
  } = {},
) {
  const api = {
    ...createDefaultConfig().api,
    retry: { attempts: 0 },
    optimistic: opts.optimistic ?? true,
    pagination: opts.pagination,
  }
  const onCommit = vi.fn()
  const onError = vi.fn()
  const onSuccess = vi.fn()
  const onLoading = vi.fn()
  const store = useSchedulerEvents({
    controlled: opts.controlled ?? (() => undefined),
    initial: () => opts.initial,
    provider: () => opts.provider,
    api: () => api,
    serverQuery: () => ({ filters: {} }),
    onCommit,
    onError,
    onSuccess,
    onLoading,
  })
  return { store, onCommit, onError, onSuccess, onLoading }
}

const deferred = <T>() => {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)))
  return { promise, resolve, reject }
}

describe('internal state mode', () => {
  it('creates, updates (preserving metadata) and deletes locally', async () => {
    const { store, onCommit } = makeStore({ initial: [ev('a', { extendedProps: { keep: 1 } })] })
    const created = await store.create({ title: 'New', start: '2026-12-22T10:00:00' })
    expect(created.ok).toBe(true)
    expect(store.events.value).toHaveLength(2)
    const updated = await store.update({ ...store.events.value[0]!, title: 'A2' })
    expect(updated.event).toMatchObject({ title: 'A2', extendedProps: { keep: 1 } })
    await store.remove('a')
    expect(store.events.value.map((e) => e.id)).toEqual([created.event!.id])
    expect(onCommit).toHaveBeenCalledTimes(3)
  })
  it('assignResource and updateStatus fall back to local updates', async () => {
    const { store } = makeStore({ initial: [ev('a', { resourceIds: ['x'] })] })
    await store.assignResource('a', 'w2')
    await store.updateStatus('a', 'done')
    expect(store.events.value[0]).toMatchObject({
      resourceId: 'w2',
      resourceIds: undefined,
      status: 'done',
    })
  })
})

describe('controlled mode', () => {
  it('never mutates its own copy; emits the next list for the parent', async () => {
    const parent = ref<SchedulerEvent[]>([ev('a')])
    const { store, onCommit } = makeStore({ controlled: () => parent.value })
    await store.update({ ...parent.value[0]!, title: 'changed' })
    expect(parent.value[0]!.title).toBe('a')
    const next = onCommit.mock.calls[0]![0] as SchedulerEvent[]
    expect(next[0]!.title).toBe('changed')
    parent.value = next
    await nextTick()
    expect(store.events.value[0]!.title).toBe('changed')
  })
})

describe('API mode', () => {
  it('loads by range, dedupes identical requests and aborts obsolete ones', async () => {
    const signals: AbortSignal[] = []
    const fetchEvents = vi.fn(
      async (q: { range: SchedulerDateRange }, ctx: { signal: AbortSignal }) => {
        signals.push(ctx.signal)
        await new Promise((r) => setTimeout(r, 10))
        return [ev(q.range.startDate)]
      },
    )
    const { store, onLoading } = makeStore({ provider: { fetchEvents } })
    const p1 = store.load(R1)
    const p1b = store.load(R1) // deduplicated
    expect(p1b).toBe(p1)
    const p2 = store.load(R2) // aborts R1
    await Promise.all([p1, p2])
    expect(fetchEvents).toHaveBeenCalledTimes(2)
    expect(signals[0]!.aborted).toBe(true)
    expect(store.events.value.map((e) => e.id)).toEqual(['2026-12-28'])
    expect(store.status.value).toBe('success')
    await store.load(R2) // cached
    expect(fetchEvents).toHaveBeenCalledTimes(2)
    await store.refetch()
    expect(fetchEvents).toHaveBeenCalledTimes(3)
    expect(onLoading).toHaveBeenCalledWith(true)
    expect(onLoading).toHaveBeenLastCalledWith(false)
  })

  it('reports errors and recovers with a retry', async () => {
    let fail = true
    const fetchEvents = vi.fn(async () => {
      if (fail) throw createHttpError(500, { message: 'boom' })
      return [ev('x')]
    })
    const { store, onError } = makeStore({ provider: { fetchEvents } })
    await store.load(R1)
    expect(store.status.value).toBe('error')
    expect(store.error.value?.message).toBe('boom')
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ operation: 'fetchEvents' }))
    fail = false
    await store.refetch()
    expect(store.status.value).toBe('success')
    expect(store.events.value).toHaveLength(1)
  })

  it('loads every page when pagination is enabled', async () => {
    const fetchEvents = vi.fn(async (q: { page?: number }) => ({
      data: [ev(`p${q.page}`)],
      lastPage: 3,
    }))
    const { store } = makeStore({ provider: { fetchEvents }, pagination: { pageSize: 1 } })
    await store.load(R1)
    expect(store.events.value.map((e) => e.id)).toEqual(['p1', 'p2', 'p3'])
  })

  it('optimistic update is visible immediately, reconciled with the server response', async () => {
    const d = deferred<SchedulerEvent>()
    const { store } = makeStore({
      initial: [ev('a', { extendedProps: { local: true } })],
      provider: { updateEvent: () => d.promise },
    })
    const p = store.update({ ...ev('a', { extendedProps: { local: true } }), title: 'optimistic' })
    expect(store.events.value[0]!.title).toBe('optimistic')
    expect(store.pendingMutations.value).toBe(1)
    d.resolve({
      id: 'a',
      title: 'server',
      start: '2026-12-21T09:00:00',
      extendedProps: { version: 2 },
    })
    const result = await p
    expect(result.ok).toBe(true)
    expect(store.events.value[0]).toMatchObject({
      title: 'server',
      extendedProps: { local: true, version: 2 },
    })
  })

  it('rolls back optimistic changes when the server rejects, exposing validation errors', async () => {
    const { store, onError } = makeStore({
      initial: [ev('a'), ev('b')],
      provider: {
        updateEvent: async () => {
          throw createHttpError(422, { errors: { title: ['Taken'] } })
        },
        deleteEvent: async () => {
          throw createHttpError(500, null)
        },
        createEvent: async () => {
          throw createHttpError(500, null)
        },
      },
    })
    const upd = await store.update({ ...ev('a'), title: 'bad' })
    expect(upd.ok).toBe(false)
    expect(upd.error?.validationErrors).toEqual({ title: ['Taken'] })
    expect(store.events.value[0]!.title).toBe('a')
    await store.remove('a')
    expect(store.events.value.map((e) => e.id)).toEqual(['a', 'b']) // restored at its position
    await store.create({ title: 'x', start: '2026-12-21' })
    expect(store.events.value).toHaveLength(2)
    expect(onError).toHaveBeenCalledTimes(3)
  })

  it('non-optimistic mode waits for the server and uses its id', async () => {
    const d = deferred<SchedulerEvent>()
    const createEvent = vi.fn(() => d.promise)
    const { store } = makeStore({ initial: [], optimistic: false, provider: { createEvent } })
    const p = store.create({ title: 'n', start: '2026-12-21' })
    expect(store.events.value).toHaveLength(0)
    expect((createEvent.mock.calls[0] as unknown[])[0]).not.toHaveProperty('id', expect.anything())
    d.resolve({ id: 'srv-1', title: 'n', start: '2026-12-21' })
    const r = await p
    expect(r.event?.id).toBe('srv-1')
    expect(store.events.value.map((e) => e.id)).toEqual(['srv-1'])
  })

  it('uses dedicated assign/status operations when provided', async () => {
    const assignResource = vi.fn(async () => undefined)
    const updateEventStatus = vi.fn(async (id: string, status: string) => ({
      id,
      title: 'a',
      start: '2026-12-21T09:00:00',
      status,
      extendedProps: { audited: true },
    }))
    const updateEvent = vi.fn()
    const { store } = makeStore({
      initial: [ev('a')],
      provider: { assignResource, updateEventStatus, updateEvent },
    })
    await store.assignResource('a', 'w9')
    await store.updateStatus('a', 'confirmed')
    expect(assignResource).toHaveBeenCalledWith('a', 'w9', expect.anything())
    expect(updateEvent).not.toHaveBeenCalled()
    expect(store.events.value[0]).toMatchObject({
      resourceId: 'w9',
      status: 'confirmed',
      extendedProps: { audited: true },
    })
  })
})
