import type {
  SchedulerDateInput,
  SchedulerDateRange,
  SchedulerEvent,
  SchedulerViewInfo,
} from './events'
import type { SchedulerBuiltinView } from './scheduler'

/** Calendar day as days since 1970-01-01 (timezone-free). */
export type SchedulerDayNumber = number

export interface CalendarEngineState {
  /** Canonical view name. */
  view: SchedulerBuiltinView
  /** Day the navigation is anchored to. */
  anchor: SchedulerDayNumber
  /** Navigational period [start, end). */
  currentStart: SchedulerDayNumber
  currentEnd: SchedulerDayNumber
  /** Rendered period [start, end) (month grids include padding days). */
  activeStart: SchedulerDayNumber
  activeEnd: SchedulerDayNumber
  title: string
  today: SchedulerDayNumber
}

/**
 * Contract between the scheduler UI and its calendar engine. The UI, API
 * integration and business logic only talk to this interface, so the engine
 * can be replaced without touching them.
 */
export interface CalendarEngine {
  readonly state: Readonly<CalendarEngineState>
  /** Timezone name in use (`local`, `UTC` or IANA). */
  readonly timeZone: string
  next(): void
  prev(): void
  today(): void
  gotoDate(date: SchedulerDateInput): void
  changeView(view: SchedulerBuiltinView, date?: SchedulerDateInput): void
  /** Visible range as instants and strings. */
  getDateRange(): SchedulerDateRange
  getViewInfo(): SchedulerViewInfo
  /** Calendar day of a date input, in the calendar timezone. */
  toDay(date: SchedulerDateInput): SchedulerDayNumber | null
  /** Midnight of a calendar day as a `Date`. */
  dayToDate(day: SchedulerDayNumber): Date
  /** `YYYY-MM-DD` of a calendar day. */
  dayToString(day: SchedulerDayNumber): string
  /** ISO string for a wall-clock position in the calendar timezone. */
  formatPoint(day: SchedulerDayNumber, minute: number, style?: 'floating' | 'offset'): string
  /** Whether an event occurs in the visible range. */
  isEventVisible(event: SchedulerEvent): boolean
}
