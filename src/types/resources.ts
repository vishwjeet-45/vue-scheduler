import type { SchedulerMeta } from './events'

/** Weekly working hours. Same semantics as business hours. */
export interface SchedulerBusinessHours {
  /** Days of week, 0 = Sunday … 6 = Saturday. */
  daysOfWeek: number[]
  /** e.g. `"09:00"` */
  startTime: string
  /** e.g. `"17:00"` */
  endTime: string
}

/** A schedulable resource: a worker, room, vehicle, etc. */
export interface SchedulerResource<TMeta extends SchedulerMeta = SchedulerMeta> {
  id: string
  title: string
  avatar?: string
  color?: string
  /** Group name used by resource grouping (sidebar and timeline). */
  group?: string
  parentId?: string
  /** Resource-specific working hours (shaded in resource and timeline views). */
  businessHours?: SchedulerBusinessHours | SchedulerBusinessHours[]
  /** Most hours per week; more only gives a warning. Overrides `resources.maxWeeklyHours`. */
  maxWeeklyHours?: number
  /** Whether the resource can currently accept new events. Defaults to `true`. */
  available?: boolean
  /** Free-text note for this row, shown on hover (enable with `resources.notes`). */
  note?: string
  extendedProps?: TMeta
}

/** Emitted when a row note is written or cleared from the scheduler UI. */
export interface SchedulerResourceNoteChangePayload {
  resource: SchedulerResource
  note: string
  oldNote: string
}

export interface SchedulerResourceChangePayload {
  /** Resource ids currently selected (visible). Empty array = all resources. */
  selectedIds: string[]
  resources: SchedulerResource[]
}
