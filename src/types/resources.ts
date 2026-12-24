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
  /** Whether the resource can currently accept new events. Defaults to `true`. */
  available?: boolean
  extendedProps?: TMeta
}

export interface SchedulerResourceChangePayload {
  /** Resource ids currently selected (visible). Empty array = all resources. */
  selectedIds: string[]
  resources: SchedulerResource[]
}
