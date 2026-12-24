import type { SchedulerEvent } from './events'

export type SchedulerFilterType =
  'select' | 'multiselect' | 'checkbox' | 'text' | 'toggle' | 'daterange'

export type SchedulerPrimitive = string | number | boolean

export interface SchedulerFilterOption {
  label: string
  value: SchedulerPrimitive
  color?: string
}

export interface SchedulerDateRangeValue {
  /** `YYYY-MM-DD` */
  start?: string
  /** `YYYY-MM-DD` (inclusive) */
  end?: string
}

export type SchedulerFilterValue =
  SchedulerPrimitive | SchedulerPrimitive[] | SchedulerDateRangeValue | null | undefined

export type SchedulerFilterState = Record<string, SchedulerFilterValue>

export interface SchedulerFilterContext {
  search: string
  filters: SchedulerFilterState
}

/** Declarative filter definition rendered by `SchedulerFilters`. */
export interface SchedulerFilterDefinition {
  /** Unique key; also the default event field to match (`status`, `category`, `extendedProps.x`…). */
  key: string
  label: string
  type: SchedulerFilterType
  options?: SchedulerFilterOption[]
  placeholder?: string
  /** Event field path to compare. Defaults to `key`. Falls back to `extendedProps[field]`. */
  field?: string
  /** Custom predicate. Return `true` to keep the event. */
  match?: (
    event: SchedulerEvent,
    value: SchedulerFilterValue,
    context: SchedulerFilterContext,
  ) => boolean
  /**
   * When `true` the value is sent to the data provider (`fetchEvents`) and
   * events are refetched, instead of filtering on the client.
   */
  serverSide?: boolean
  defaultValue?: SchedulerFilterValue
}

export interface SchedulerFilterChangePayload {
  filters: SchedulerFilterState
  search: string
  resourceIds: string[]
  /** Key of the filter that changed, if a single one changed. */
  key?: string
}
