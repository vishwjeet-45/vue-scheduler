import { computed, reactive, ref, type Ref } from 'vue'
import type { SchedulerEvent } from '../types/events'
import type {
  SchedulerDateRangeValue,
  SchedulerFilterDefinition,
  SchedulerFilterState,
  SchedulerFilterValue,
  SchedulerPrimitive,
} from '../types/filters'
import { dayFromString } from '../engine/days'
import { getEventField, getEventResourceIds } from '../utils/event'

export interface FilterOptions {
  definitions: () => readonly SchedulerFilterDefinition[]
  searchFields: () => readonly string[]
  /** Search is applied by the server instead of locally. */
  serverSearch: () => boolean
  /** Titles of an event's resources, for the `resource` search field. */
  resourceTitles?: (event: SchedulerEvent) => string[]
  /** Calendar day of an event's start/end (for date-range filters). */
  eventDays?: (event: SchedulerEvent) => { start: number; end: number } | null
}

function isEmpty(value: SchedulerFilterValue): boolean {
  if (value === undefined || value === null || value === '' || value === false) return true
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === 'object') return !value.start && !value.end
  return false
}

function asList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  return value === undefined || value === null ? [] : [value]
}

/** Default predicate for a filter definition. */
export function matchFilter(
  event: SchedulerEvent,
  definition: SchedulerFilterDefinition,
  value: SchedulerFilterValue,
  eventDays?: FilterOptions['eventDays'],
): boolean {
  const field = definition.field ?? definition.key
  const actual =
    field === 'category' || field === 'categories'
      ? [event.category, ...(event.categories ?? [])].filter(Boolean)
      : field === 'resource' || field === 'resourceId' || field === 'resourceIds'
        ? getEventResourceIds(event)
        : getEventField(event, field)
  switch (definition.type) {
    case 'text': {
      const needle = String(value).toLowerCase()
      return asList(actual).some((v) => String(v).toLowerCase().includes(needle))
    }
    case 'toggle':
      return value === true ? Boolean(actual) && asList(actual).length > 0 : true
    case 'daterange': {
      const range = value as SchedulerDateRangeValue
      const days = eventDays?.(event)
      if (!days) return true
      const from = range.start ? dayFromString(range.start) : null
      const to = range.end ? dayFromString(range.end) : null
      return (from === null || days.end > from) && (to === null || days.start <= to)
    }
    default: {
      const wanted = asList(value) as SchedulerPrimitive[]
      const have = asList(actual).map(String)
      return wanted.some((w) => have.includes(String(w)))
    }
  }
}

/**
 * Filter state + predicate. Client-side filters are applied with a single
 * pass over the events; server-side filters are only collected for the
 * data provider.
 */
export function useSchedulerFilters(o: FilterOptions) {
  const values = reactive<SchedulerFilterState>({})
  const search = ref('')
  const selectedResourceIds: Ref<string[]> = ref([])

  function initDefaults() {
    for (const def of o.definitions()) {
      if (!(def.key in values) && def.defaultValue !== undefined) values[def.key] = def.defaultValue
    }
  }
  initDefaults()

  const activeClient = computed(() =>
    o.definitions().filter((d) => !d.serverSide && !isEmpty(values[d.key])),
  )
  const serverFilters = computed<SchedulerFilterState>(() => {
    const out: SchedulerFilterState = {}
    for (const def of o.definitions()) {
      if (def.serverSide && !isEmpty(values[def.key])) out[def.key] = values[def.key]
    }
    return out
  })
  const activeCount = computed(
    () =>
      o.definitions().filter((d) => !isEmpty(values[d.key])).length +
      (selectedResourceIds.value.length ? 1 : 0),
  )

  function predicate(event: SchedulerEvent): boolean {
    const term = o.serverSearch() ? '' : search.value.trim().toLowerCase()
    if (term) {
      const hit = o
        .searchFields()
        .some((field) =>
          asList(
            field === 'resource' && o.resourceTitles
              ? [...o.resourceTitles(event), ...asList(getEventField(event, field))]
              : getEventField(event, field),
          ).some((v) => String(v).toLowerCase().includes(term)),
        )
      if (!hit) return false
    }
    if (selectedResourceIds.value.length) {
      const ids = getEventResourceIds(event)
      if (!ids.some((id) => selectedResourceIds.value.includes(id))) return false
    }
    const ctx = { search: search.value, filters: values }
    for (const def of activeClient.value) {
      const value = values[def.key]
      const keep = def.match
        ? def.match(event, value, ctx)
        : matchFilter(event, def, value, o.eventDays)
      if (!keep) return false
    }
    return true
  }

  function apply(events: readonly SchedulerEvent[]): readonly SchedulerEvent[] {
    const term = o.serverSearch() ? '' : search.value.trim()
    if (!term && !selectedResourceIds.value.length && !activeClient.value.length) return events
    return events.filter(predicate)
  }

  function setFilter(key: string, value: SchedulerFilterValue) {
    if (value === undefined) delete values[key]
    else values[key] = value
  }

  function setFilters(next: SchedulerFilterState) {
    for (const key of Object.keys(values)) delete values[key]
    Object.assign(values, next)
  }

  function clear() {
    for (const key of Object.keys(values)) delete values[key]
    search.value = ''
    selectedResourceIds.value = []
  }

  return {
    values,
    search,
    selectedResourceIds,
    serverFilters,
    activeCount,
    predicate,
    apply,
    setFilter,
    setFilters,
    clear,
  }
}

export type SchedulerFilterStore = ReturnType<typeof useSchedulerFilters>
