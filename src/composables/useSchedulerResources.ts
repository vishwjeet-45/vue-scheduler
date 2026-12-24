import { computed, getCurrentInstance, onBeforeUnmount, ref, shallowRef } from 'vue'
import { normalizeError, type SchedulerApiError } from '../api/errors'
import { fetchAllPages, withRetry } from '../api/retry'
import type {
  SchedulerApiOptions,
  SchedulerApiSuccessPayload,
  SchedulerDataProvider,
  SchedulerLoadStatus,
} from '../types/api'
import type { SchedulerDateRange } from '../types/events'
import type { SchedulerResource } from '../types/resources'
import type { SchedulerErrorPayload } from '../types/scheduler'
import { generateId } from '../utils/helpers'
import { removeById, replaceById } from '../utils/event'

export interface ResourceStoreOptions {
  controlled: () => readonly SchedulerResource[] | undefined
  provider: () => SchedulerDataProvider | undefined
  api: () => SchedulerApiOptions
  onCommit?: (resources: SchedulerResource[]) => void
  onError?: (payload: SchedulerErrorPayload) => void
  onSuccess?: (payload: SchedulerApiSuccessPayload) => void
}

/** Resource state: controlled via the `resources` prop, or loaded/managed through the data provider. */
export function useSchedulerResources(o: ResourceStoreOptions) {
  const internal = shallowRef<SchedulerResource[]>([])
  const isControlled = computed(() => o.controlled() !== undefined)
  const resources = computed<readonly SchedulerResource[]>(() => o.controlled() ?? internal.value)
  const byId = computed(() => new Map(resources.value.map((r) => [r.id, r])))
  const status = ref<SchedulerLoadStatus>('idle')
  const error = shallowRef<SchedulerApiError | null>(null)
  let controller: AbortController | null = null
  let lastRange: SchedulerDateRange | undefined

  function commit(next: SchedulerResource[]) {
    if (!isControlled.value) internal.value = next
    o.onCommit?.(next)
  }

  async function load(range?: SchedulerDateRange): Promise<void> {
    const provider = o.provider()
    if (!provider?.fetchResources) return
    lastRange = range
    controller?.abort()
    const current = (controller = new AbortController())
    status.value = 'loading'
    const fetchResources = provider.fetchResources.bind(provider)
    const api = o.api()
    try {
      const list = await withRetry(
        () =>
          fetchAllPages(
            (page, pageSize) =>
              fetchResources({ range, page, pageSize }, { signal: current.signal }),
            api.pagination,
            current.signal,
          ),
        api.retry,
        current.signal,
      )
      if (current.signal.aborted) return
      status.value = 'success'
      error.value = null
      commit(list)
      o.onSuccess?.({ operation: 'fetchResources', result: list })
    } catch (e) {
      const err = normalizeError(e)
      if (err.isAborted || current.signal.aborted) return
      status.value = 'error'
      error.value = err
      o.onError?.({ error: err, operation: 'fetchResources' })
    } finally {
      if (controller === current) controller = null
    }
  }

  async function run<T>(
    operation: 'createResource' | 'updateResource' | 'deleteResource',
    apply: (list: readonly SchedulerResource[]) => SchedulerResource[],
    rollback: (list: readonly SchedulerResource[]) => SchedulerResource[],
    persist: ((signal: AbortSignal) => Promise<T>) | undefined,
    reconcile?: (list: readonly SchedulerResource[], server: T) => SchedulerResource[],
  ): Promise<boolean> {
    const optimistic = o.api().optimistic !== false
    if (!persist || optimistic) commit(apply(resources.value))
    if (!persist) return true
    try {
      const server = await persist(new AbortController().signal)
      let list = optimistic ? resources.value : apply(resources.value)
      if (server && reconcile) list = reconcile(list, server)
      commit([...list])
      o.onSuccess?.({ operation, result: server ?? null })
      return true
    } catch (e) {
      const err = normalizeError(e)
      if (optimistic) commit(rollback(resources.value))
      o.onError?.({ error: err, operation })
      return false
    }
  }

  function create(draft: Omit<SchedulerResource, 'id'> & { id?: string }) {
    const resource: SchedulerResource = { ...draft, id: draft.id ?? generateId('res') }
    const provider = o.provider()
    const fn = provider?.createResource?.bind(provider)
    return run(
      'createResource',
      (l) => [...l, resource],
      (l) => removeById(l, resource.id),
      fn ? (signal) => fn(draft, { signal }) : undefined,
      (l, server) =>
        server ? l.map((r) => (r.id === resource.id ? { ...resource, ...server } : r)) : [...l],
    )
  }

  function update(resource: SchedulerResource) {
    const prev = byId.value.get(resource.id)
    if (!prev) return Promise.resolve(false)
    const provider = o.provider()
    const fn = provider?.updateResource?.bind(provider)
    return run(
      'updateResource',
      (l) => replaceById(l, resource),
      (l) => replaceById(l, prev),
      fn ? (signal) => fn(resource.id, resource, { signal }) : undefined,
      (l, server) => (server ? replaceById(l, { ...resource, ...server }) : [...l]),
    )
  }

  function remove(id: string) {
    const prev = byId.value.get(id)
    if (!prev) return Promise.resolve(false)
    const provider = o.provider()
    const fn = provider?.deleteResource?.bind(provider)
    return run(
      'deleteResource',
      (l) => removeById(l, id),
      (l) => [...l, prev],
      fn ? (signal) => fn(id, { signal }) : undefined,
    )
  }

  if (getCurrentInstance()) onBeforeUnmount(() => controller?.abort())

  return {
    resources,
    byId,
    status,
    error,
    load,
    refetch: () => load(lastRange),
    create,
    update,
    remove,
  }
}

export type SchedulerResourceStore = ReturnType<typeof useSchedulerResources>
