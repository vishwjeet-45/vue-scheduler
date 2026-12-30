import { computed, getCurrentInstance, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { normalizeError, type SchedulerApiError } from '../api/errors'
import { fetchAllPages, withRetry } from '../api/retry'
import type {
  SchedulerApiOptions,
  SchedulerApiSuccessPayload,
  SchedulerDataProvider,
  SchedulerLoadStatus,
  SchedulerOperation,
  SchedulerRequestContext,
} from '../types/api'
import type { SchedulerDateRange, SchedulerEvent, SchedulerEventDraft } from '../types/events'
import type { SchedulerFilterState } from '../types/filters'
import type { SchedulerErrorPayload } from '../types/scheduler'
import { findById, materializeDraft, mergeEvent, removeById, replaceById } from '../utils/event'
import { warn } from '../utils/helpers'
import { findDuplicateIds } from '../utils/validation'

export interface EventStoreOptions {
  /** Controlled events (`events` prop). `undefined` → internal state mode. */
  controlled: () => readonly SchedulerEvent[] | undefined
  /** Initial internal events (`default-events` prop). */
  initial?: () => readonly SchedulerEvent[] | undefined
  provider: () => SchedulerDataProvider | undefined
  api: () => SchedulerApiOptions
  /** Server-side filter values and search, sent to `fetchEvents`. */
  serverQuery: () => { filters: SchedulerFilterState; search?: string }
  onCommit?: (events: SchedulerEvent[]) => void
  onError?: (payload: SchedulerErrorPayload) => void
  onSuccess?: (payload: SchedulerApiSuccessPayload) => void
  onLoading?: (loading: boolean) => void
}

export interface MutationResult {
  ok: boolean
  event: SchedulerEvent | null
  error?: SchedulerApiError
}

interface MutationSpec {
  operation: SchedulerOperation
  apply: (list: readonly SchedulerEvent[]) => SchedulerEvent[]
  rollback: (list: readonly SchedulerEvent[]) => SchedulerEvent[]
  persist?: (ctx: SchedulerRequestContext) => Promise<SchedulerEvent | void>
  reconcile?: (list: readonly SchedulerEvent[], server: SchedulerEvent) => SchedulerEvent[]
  result: (server?: SchedulerEvent) => SchedulerEvent | null
}

/**
 * Event state for the scheduler. Supports three modes that can be combined:
 * controlled (`events` prop + `update:events`), internal state, and API
 * loading through a data provider. Mutations are optimistic by default and
 * are rolled back when the provider rejects.
 */
export function useSchedulerEvents(o: EventStoreOptions) {
  const internal = shallowRef<SchedulerEvent[]>([...(o.initial?.() ?? [])])
  const isControlled = computed(() => o.controlled() !== undefined)
  const events = computed<readonly SchedulerEvent[]>(() => o.controlled() ?? internal.value)

  const status = ref<SchedulerLoadStatus>('idle')
  const error = shallowRef<SchedulerApiError | null>(null)
  const pendingMutations = ref(0)
  const loading = computed(() => status.value === 'loading')

  let controller: AbortController | null = null
  let inflightKey: string | null = null
  let inflight: Promise<void> | null = null
  let loadedKey: string | null = null
  let lastRange: SchedulerDateRange | null = null
  const mutationControllers = new Set<AbortController>()

  watch(
    events,
    (list) => {
      const dupes = findDuplicateIds(list)
      if (dupes.length) warn(`Duplicate event ids: ${dupes.join(', ')}. Event ids must be unique.`)
    },
    { immediate: true },
  )

  function commit(next: SchedulerEvent[]) {
    if (!isControlled.value) internal.value = next
    o.onCommit?.(next)
  }

  function setLoading(value: boolean) {
    o.onLoading?.(value)
  }

  /** Load events for a range. Duplicate calls are deduplicated; obsolete ones aborted. */
  function load(range: SchedulerDateRange, options: { force?: boolean } = {}): Promise<void> {
    const provider = o.provider()
    lastRange = range
    if (!provider?.fetchEvents) return Promise.resolve()
    const query = o.serverQuery()
    const key = JSON.stringify([range.startStr, range.endStr, range.timeZone, query])
    if (!options.force && key === loadedKey) return Promise.resolve()
    if (!options.force && key === inflightKey && inflight) return inflight

    controller?.abort()
    const current = new AbortController()
    controller = current
    inflightKey = key
    status.value = 'loading'
    error.value = null
    setLoading(true)
    const api = o.api()
    const fetchEvents = provider.fetchEvents.bind(provider)

    const run = (async () => {
      try {
        const list = await withRetry(
          () =>
            fetchAllPages(
              (page, pageSize) =>
                fetchEvents(
                  { range, filters: query.filters, search: query.search, page, pageSize },
                  { signal: current.signal },
                ),
              api.pagination,
              current.signal,
            ),
          api.retry,
          current.signal,
        )
        if (current.signal.aborted) return
        loadedKey = key
        status.value = 'success'
        commit(list)
        o.onSuccess?.({ operation: 'fetchEvents', result: list })
      } catch (e) {
        const err = normalizeError(e)
        if (err.isAborted || current.signal.aborted) return
        loadedKey = null
        status.value = 'error'
        error.value = err
        o.onError?.({ error: err, operation: 'fetchEvents' })
      } finally {
        if (controller === current) {
          inflightKey = null
          inflight = null
          controller = null
          setLoading(false)
        }
      }
    })()
    inflight = run
    return run
  }

  /** Reload the last range, ignoring the cache. */
  function refetch(): Promise<void> {
    loadedKey = null
    return lastRange ? load(lastRange, { force: true }) : Promise.resolve()
  }

  async function mutate(spec: MutationSpec): Promise<MutationResult> {
    if (!spec.persist) {
      commit(spec.apply(events.value))
      return { ok: true, event: spec.result() }
    }
    const optimistic = o.api().optimistic !== false
    if (optimistic) commit(spec.apply(events.value))
    const ctrl = new AbortController()
    mutationControllers.add(ctrl)
    pendingMutations.value++
    try {
      const server = (await spec.persist({ signal: ctrl.signal })) || undefined
      let list: readonly SchedulerEvent[] = events.value
      if (!optimistic) list = spec.apply(list)
      if (server && spec.reconcile) list = spec.reconcile(list, server)
      if (!optimistic || server) commit([...list])
      o.onSuccess?.({ operation: spec.operation, result: server ?? null })
      return { ok: true, event: spec.result(server) }
    } catch (e) {
      const err = normalizeError(e)
      if (optimistic) commit(spec.rollback(events.value))
      if (!err.isAborted) o.onError?.({ error: err, operation: spec.operation })
      return { ok: false, event: null, error: err }
    } finally {
      pendingMutations.value--
      mutationControllers.delete(ctrl)
    }
  }

  function create(draft: SchedulerEventDraft): Promise<MutationResult> {
    const provider = o.provider()
    const event = materializeDraft(draft)
    const create = provider?.createEvent?.bind(provider)
    let finalEvent = event
    return mutate({
      operation: 'createEvent',
      apply: (list) => [...list, event],
      rollback: (list) => removeById(list, event.id),
      persist: create
        ? (ctx) => create(draft.id ? event : { ...event, id: undefined }, ctx)
        : undefined,
      reconcile: (list, server) => {
        finalEvent = mergeEvent(event, server)
        return list.map((e) => (e.id === event.id ? finalEvent : e))
      },
      result: () => finalEvent,
    })
  }

  function update(next: SchedulerEvent, previous?: SchedulerEvent): Promise<MutationResult> {
    const prev = previous ?? findById(events.value, next.id)
    if (!prev) return Promise.resolve({ ok: false, event: null })
    const provider = o.provider()
    const updateFn = provider?.updateEvent?.bind(provider)
    let finalEvent = next
    return mutate({
      operation: 'updateEvent',
      apply: (list) => replaceById(list, next),
      rollback: (list) => replaceById(list, prev),
      persist: updateFn ? (ctx) => updateFn(next.id, next, ctx) : undefined,
      reconcile: (list, server) => replaceById(list, (finalEvent = mergeEvent(next, server))),
      result: () => finalEvent,
    })
  }

  function remove(id: string): Promise<MutationResult> {
    const list = events.value
    const index = list.findIndex((e) => e.id === id)
    const target = list[index]
    if (!target) return Promise.resolve({ ok: false, event: null })
    const provider = o.provider()
    const deleteFn = provider?.deleteEvent?.bind(provider)
    return mutate({
      operation: 'deleteEvent',
      apply: (l) => removeById(l, id),
      rollback: (l) =>
        l.some((e) => e.id === id) ? [...l] : [...l.slice(0, index), target, ...l.slice(index)],
      persist: deleteFn ? (ctx) => deleteFn(id, ctx).then(() => undefined) : undefined,
      result: () => target,
    })
  }

  /**
   * Delete, update and create many events with a single commit. With a provider
   * every change is saved separately; the ones that fail are put back.
   */
  async function applyMany(
    remove: readonly SchedulerEvent[],
    updates: ReadonlyArray<{ next: SchedulerEvent; previous: SchedulerEvent }>,
    creates: readonly SchedulerEvent[] = [],
    /** Send the ids of created events (restoring deleted ones) instead of letting the server choose. */
    keepIds = false,
  ): Promise<{ failed: Set<string>; created: SchedulerEvent[] }> {
    const provider = o.provider()
    const deleteFn = provider?.deleteEvent?.bind(provider)
    const updateFn = provider?.updateEvent?.bind(provider)
    const createFn = provider?.createEvent?.bind(provider)
    const order = events.value.map((e) => e.id)
    const removed = new Set(remove.map((e) => e.id))
    const changed = new Map(updates.map((u) => [u.next.id, u.next]))
    commit([
      ...events.value.filter((e) => !removed.has(e.id)).map((e) => changed.get(e.id) ?? e),
      ...creates,
    ])

    const jobs: Array<{
      id: string
      /** Restored when saving fails; a created event has none and disappears. */
      previous?: SchedulerEvent
      operation: SchedulerOperation
      run: (ctx: SchedulerRequestContext) => Promise<unknown>
    }> = []
    if (deleteFn)
      for (const previous of remove)
        jobs.push({
          id: previous.id,
          previous,
          operation: 'deleteEvent',
          run: (ctx) => deleteFn(previous.id, ctx),
        })
    if (updateFn)
      for (const { next, previous } of updates)
        jobs.push({
          id: previous.id,
          previous,
          operation: 'updateEvent',
          run: (ctx) => updateFn(next.id, next, ctx),
        })
    /** Created events as returned by the server, by local id. */
    const saved = new Map<string, SchedulerEvent>()
    if (createFn)
      for (const event of creates)
        jobs.push({
          id: event.id,
          operation: 'createEvent',
          run: async (ctx) => {
            const server = await createFn(keepIds ? event : { ...event, id: undefined }, ctx)
            if (server) saved.set(event.id, mergeEvent(event, server))
          },
        })
    const failed = new Map<string, SchedulerEvent | undefined>()
    if (!jobs.length) return { failed: new Set(), created: [...creates] }

    const ctrl = new AbortController()
    mutationControllers.add(ctrl)
    pendingMutations.value++
    const queue = [...jobs]
    // A few requests at a time, so a long list does not flood the server.
    const worker = async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        try {
          await job.run({ signal: ctrl.signal })
        } catch (e) {
          failed.set(job.id, job.previous)
          const err = normalizeError(e)
          if (!err.isAborted) o.onError?.({ error: err, operation: job.operation })
        }
      }
    }
    await Promise.all(Array.from({ length: 4 }, worker))
    pendingMutations.value--
    mutationControllers.delete(ctrl)

    if (failed.size || saved.size) {
      const position = new Map(order.map((id, i) => [id, i]))
      const rest = events.value.filter((e) => !failed.has(e.id)).map((e) => saved.get(e.id) ?? e)
      const restored = [...failed.values()].filter((e): e is SchedulerEvent => Boolean(e))
      const at = (e: SchedulerEvent) => position.get(e.id) ?? order.length
      commit([...rest, ...restored].sort((a, b) => at(a) - at(b)))
    }
    return {
      failed: new Set(failed.keys()),
      created: creates.filter((e) => !failed.has(e.id)).map((e) => saved.get(e.id) ?? e),
    }
  }

  /** Dedicated operation if the provider has one, otherwise a regular update. */
  function patchWith(
    id: string,
    patch: Partial<SchedulerEvent>,
    operation: 'assignResource' | 'updateEventStatus',
    dedicated?: (ctx: SchedulerRequestContext) => Promise<SchedulerEvent | void>,
  ): Promise<MutationResult> {
    const prev = findById(events.value, id)
    if (!prev) return Promise.resolve({ ok: false, event: null })
    const next = mergeEvent(prev, patch)
    if (!dedicated) return update(next, prev)
    let finalEvent = next
    return mutate({
      operation,
      apply: (list) => replaceById(list, next),
      rollback: (list) => replaceById(list, prev),
      persist: dedicated,
      reconcile: (list, server) => replaceById(list, (finalEvent = mergeEvent(next, server))),
      result: () => finalEvent,
    })
  }

  function assignResource(eventId: string, resourceId: string | null) {
    const provider = o.provider()
    const fn = provider?.assignResource?.bind(provider)
    if (resourceId === null) {
      const prev = findById(events.value, eventId)
      if (!prev) return Promise.resolve({ ok: false, event: null })
      return update({ ...prev, resourceId: undefined, resourceIds: undefined }, prev)
    }
    return patchWith(
      eventId,
      { resourceId, resourceIds: undefined },
      'assignResource',
      fn ? (ctx) => fn(eventId, resourceId, ctx) : undefined,
    )
  }

  function updateStatus(eventId: string, status: string) {
    const provider = o.provider()
    const fn = provider?.updateEventStatus?.bind(provider)
    return patchWith(
      eventId,
      { status },
      'updateEventStatus',
      fn ? (ctx) => fn(eventId, status, ctx) : undefined,
    )
  }

  /** Abort the in-flight fetch (and, with `includeMutations`, pending saves). */
  function abortAll(includeMutations = false) {
    controller?.abort()
    if (includeMutations) mutationControllers.forEach((c) => c.abort())
  }

  // Obsolete fetches are cancelled on unmount; in-flight saves are allowed to finish.
  if (getCurrentInstance()) onBeforeUnmount(() => abortAll(false))

  return {
    events,
    isControlled,
    status,
    error,
    loading,
    pendingMutations,
    load,
    refetch,
    create,
    update,
    remove,
    applyMany,
    assignResource,
    updateStatus,
    abortAll,
  }
}

export type SchedulerEventStore = ReturnType<typeof useSchedulerEvents>
