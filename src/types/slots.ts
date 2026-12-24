import type { SchedulerApiError } from '../api/errors'
import type { SchedulerDateRange, SchedulerEvent } from './events'
import type { SchedulerResource } from './resources'
import type { SchedulerViewName } from './scheduler'

/** Props of the `event` / `eventContent` slot. */
export interface SchedulerEventSlotProps {
  event: SchedulerEvent
  /** Formatted time, empty for all-day events or when times are hidden. */
  timeText: string
  allDay: boolean
  start: Date
  end: Date
  /** Whether this segment contains the real start/end (multi-day events are split per row/day). */
  isStart: boolean
  isEnd: boolean
  /** Rendering a drag preview. */
  isMirror: boolean
  variant: 'block' | 'dot' | 'list'
  view: string
  statusLabel?: string
}

/** Props of the `dateCell` slot (month / day-grid cells). */
export interface SchedulerDateCellSlotProps {
  date: Date
  dateStr: string
  dayNumber: string
  isToday: boolean
  isOtherMonth: boolean
  isWeekend: boolean
  events: SchedulerEvent[]
}

/** Props of the `dayHeader` slot (column headers). */
export interface SchedulerDayHeaderSlotProps {
  date: Date
  dateStr: string
  label: string
  weekday: string
  isToday: boolean
  resource?: SchedulerResource
}

export interface SchedulerResourceLabelSlotProps {
  resource: SchedulerResource
  eventCount: number
}

export interface SchedulerToolbarSlotProps {
  title: string
  view: SchedulerViewName
  views: SchedulerViewName[]
  range: SchedulerDateRange | null
  next: () => void
  prev: () => void
  today: () => void
  changeView: (view: SchedulerViewName) => void
  gotoDate: (date: string) => void
  openCreate: () => void
  search: string
  setSearch: (value: string) => void
  toggleSidebar: () => void
  loading: boolean
}

export interface SchedulerEventDetailsSlotProps {
  event: SchedulerEvent
  close: () => void
  edit: () => void
  remove: () => void
  duplicate: () => void
  canEdit: boolean
  canDelete: boolean
  canDuplicate: boolean
}

export type SchedulerEventActionsSlotProps = SchedulerEventDetailsSlotProps

export interface SchedulerErrorSlotProps {
  error: SchedulerApiError
  retry: () => void
}

export interface SchedulerEmptyStateSlotProps {
  view: string
  range: SchedulerDateRange | null
}

export interface SchedulerEventFormSlotProps {
  mode: 'create' | 'edit'
  draft: Partial<SchedulerEvent>
  errors: Record<string, string[]>
  saving: boolean
  save: (draft: Partial<SchedulerEvent>) => void
  cancel: () => void
}
