import { ref } from 'vue'
import type { SchedulerExpose } from '../types/scheduler'

/**
 * Typed handle to a <Scheduler> instance.
 *
 * ```vue
 * const { scheduler, next, changeView } = useScheduler()
 * <Scheduler ref="scheduler" />
 * ```
 * Methods are safe to call before mount (they no-op and return `null`/empty).
 */
export function useScheduler() {
  const scheduler = ref<SchedulerExpose | null>(null)
  const call =
    <K extends keyof SchedulerExpose>(name: K) =>
    (...args: Parameters<SchedulerExpose[K]>): ReturnType<SchedulerExpose[K]> | undefined => {
      const instance = scheduler.value
      if (!instance) return undefined
      return (
        instance[name] as (...a: Parameters<SchedulerExpose[K]>) => ReturnType<SchedulerExpose[K]>
      )(...args)
    }
  return {
    scheduler,
    next: call('next'),
    prev: call('prev'),
    today: call('today'),
    gotoDate: call('gotoDate'),
    changeView: call('changeView'),
    getCurrentDate: call('getCurrentDate'),
    getCurrentView: call('getCurrentView'),
    getCurrentRange: call('getCurrentRange'),
    getEvents: call('getEvents'),
    getVisibleEvents: call('getVisibleEvents'),
    addEvent: call('addEvent'),
    updateEvent: call('updateEvent'),
    removeEvent: call('removeEvent'),
    removeResourceEvents: call('removeResourceEvents'),
    cancelOccurrence: call('cancelOccurrence'),
    undo: call('undo'),
    copyWeek: call('copyWeek'),
    exportEvents: call('exportEvents'),
    print: call('print'),
    openImportDialog: call('openImportDialog'),
    duplicateEvent: call('duplicateEvent'),
    assignResource: call('assignResource'),
    updateEventStatus: call('updateEventStatus'),
    refetchEvents: call('refetchEvents'),
    refetchResources: call('refetchResources'),
    getResources: call('getResources'),
    addResource: call('addResource'),
    updateResource: call('updateResource'),
    removeResource: call('removeResource'),
    setFilters: call('setFilters'),
    setSearch: call('setSearch'),
    clearFilters: call('clearFilters'),
    openCreateDialog: call('openCreateDialog'),
    openEditDialog: call('openEditDialog'),
    openEventDetails: call('openEventDetails'),
    closeDialogs: call('closeDialogs'),
    getLoadStatus: call('getLoadStatus'),
    getEngine: call('getEngine'),
  }
}
