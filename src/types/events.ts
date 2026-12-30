import type { SchedulerResource } from './resources'

/** Any value accepted as a date: ISO-8601 string, `Date` instance or epoch milliseconds. */
export type SchedulerDateInput = string | Date | number

/** Arbitrary application metadata attached to an event. Always preserved by the scheduler. */
export type SchedulerMeta = Record<string, unknown>

/** How an event is drawn. Mirrors the rendering modes supported by the engine. */
export type SchedulerEventDisplay =
  'auto' | 'block' | 'list-item' | 'background' | 'inverse-background' | 'none'

/**
 * Daily, weekly or monthly repeat between `startRecur` and `endRecur`
 * (exclusive). Weekly when `frequency` is omitted.
 */
export interface SchedulerRecurrence {
  frequency?: 'daily' | 'weekly' | 'monthly'
  /** Every `interval` days / weeks / months, counted from `startRecur`. Default `1`. */
  interval?: number
  /**
   * Days of week, 0 = Sunday … 6 = Saturday. Only used by weekly repeats. Monthly
   * ones use the day of `startRecur` (the last day in shorter months).
   */
  daysOfWeek?: number[]
  /** Cancelled dates (`YYYY-MM-DD`). */
  exdates?: string[]
  /** Wall-clock start time, e.g. `"09:00"`. Omit for all-day recurrences. */
  startTime?: string
  /** Wall-clock end time, e.g. `"17:30"`. */
  endTime?: string
  /** First date the recurrence may occur (inclusive). */
  startRecur?: SchedulerDateInput
  /** Date the recurrence stops (exclusive). */
  endRecur?: SchedulerDateInput
}

/** Actions that can be allowed or denied globally, per event or by a resolver. */
export type SchedulerAction =
  'view' | 'create' | 'update' | 'delete' | 'duplicate' | 'drag' | 'resize' | 'select'

export type SchedulerPermissionMap = Record<SchedulerAction, boolean>

/** The standardized event shape used everywhere in the public API. */
export interface SchedulerEvent<TMeta extends SchedulerMeta = SchedulerMeta> {
  id: string
  title: string
  start: SchedulerDateInput
  end?: SchedulerDateInput | null
  allDay?: boolean

  backgroundColor?: string
  textColor?: string
  borderColor?: string
  classNames?: string[]
  display?: SchedulerEventDisplay

  status?: string
  /** Primary category. */
  category?: string
  /** Additional categories; an event may belong to several. */
  categories?: string[]
  description?: string
  location?: string
  /** Short icon text/emoji rendered by the default event renderer. */
  icon?: string
  url?: string

  /** Single assigned resource (e.g. a worker). */
  resourceId?: string
  /** Multiple assigned resources. */
  resourceIds?: string[]

  editable?: boolean
  startEditable?: boolean
  durationEditable?: boolean
  overlap?: boolean

  recurrence?: SchedulerRecurrence
  /** Per-event permission overrides. */
  permissions?: Partial<SchedulerPermissionMap>

  /** Custom application metadata. Never dropped by drag, resize or updates. */
  extendedProps?: TMeta
}

/** An event that has not been persisted yet. `id` is optional. */
export type SchedulerEventDraft<TMeta extends SchedulerMeta = SchedulerMeta> = Omit<
  SchedulerEvent<TMeta>,
  'id'
> & { id?: string }

/** Wall-clock shift produced by drag or resize. */
export interface SchedulerDuration {
  days: number
  minutes: number
}

export type SchedulerChangeSource =
  | 'drag'
  | 'resize'
  | 'form'
  | 'api'
  | 'status'
  | 'assign'
  | 'external'
  | 'duplicate'
  | 'bulk'
  | 'occurrence'
  | 'undo'
  | 'copy'
  | 'import'

/** Information about the currently displayed view. */
export interface SchedulerViewInfo {
  type: string
  title: string
  /** First/last (exclusive) instant rendered, including padding days of month grids. */
  activeStart: Date
  activeEnd: Date
  /** The navigational period (e.g. the month itself). */
  currentStart: Date
  currentEnd: Date
}

/** Visible date range. `end*` values are exclusive. */
export interface SchedulerDateRange {
  start: Date
  end: Date
  /** ISO-8601 with the calendar timezone's offset, e.g. `2026-12-21T00:00:00+11:00`. */
  startStr: string
  endStr: string
  /** Calendar dates, `YYYY-MM-DD`. */
  startDate: string
  endDate: string
  timeZone: string
}

// ---------------------------------------------------------------------------
// Callback payloads
// ---------------------------------------------------------------------------

export interface SchedulerDateClickPayload {
  date: Date
  dateStr: string
  allDay: boolean
  resource?: SchedulerResource
  view: SchedulerViewInfo
  jsEvent: MouseEvent
}

export interface SchedulerDateSelectPayload {
  start: Date
  end: Date
  startStr: string
  endStr: string
  allDay: boolean
  resource?: SchedulerResource
  view: SchedulerViewInfo
}

export interface SchedulerEventClickPayload {
  event: SchedulerEvent
  /** Date of the clicked occurrence of a repeating event (`YYYY-MM-DD`). */
  occurrence?: string
  jsEvent: MouseEvent | KeyboardEvent
  view: SchedulerViewInfo
}

export interface SchedulerEventChangePayload {
  event: SchedulerEvent
  oldEvent: SchedulerEvent
  source: SchedulerChangeSource
  /** Shift applied by drag/drop or resize. */
  delta?: SchedulerDuration
  /** Resource the event was moved from/to (resource views only). */
  oldResourceId?: string
  newResourceId?: string
}

export interface SchedulerEventCreatePayload {
  event: SchedulerEvent
  source: SchedulerChangeSource
}

export interface SchedulerEventDeletePayload {
  event: SchedulerEvent
}

/** `upcoming`: events that have not started yet. `all`: past ones as well. */
export type SchedulerDeleteScope = 'upcoming' | 'all'

/** Result of copying a week or importing a file. */
export interface SchedulerEventsCreatePayload {
  events: SchedulerEvent[]
  /** Number of events or rows left out (clash, past, invalid, already there). */
  skipped: number
}

/** A resource has more booked hours in a week than allowed. The change itself is kept. */
export interface SchedulerHoursExceededPayload {
  resource: SchedulerResource
  /** Booked hours of the week. */
  hours: number
  limit: number
  /** First day of the week, `YYYY-MM-DD`. */
  weekStart: string
}

/** Result of deleting all events of a resource. */
export interface SchedulerEventsDeletePayload {
  resourceId: string
  scope: SchedulerDeleteScope
  /** Deleted events. */
  events: SchedulerEvent[]
  /** Events kept but changed: unassigned from the resource, or a series ended today. */
  updated: SchedulerEvent[]
  /** Events the user may not delete, or that could not be deleted. */
  skipped: SchedulerEvent[]
}

export interface SchedulerViewChangePayload {
  view: SchedulerViewInfo
  previousView?: string
}

export interface SchedulerDatesChangePayload {
  range: SchedulerDateRange
  view: SchedulerViewInfo
}
