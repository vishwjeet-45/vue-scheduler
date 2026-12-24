import type {
  SchedulerBuiltinView,
  SchedulerCalendarConfig,
  SchedulerViewName,
} from '../types/scheduler'
import {
  addMonths,
  dowOf,
  startOfMonth,
  startOfWeek,
  startOfYear,
  ymdFromDay,
  dayFromYmd,
  type DayNumber,
} from './days'
import type { Formatters } from './format'

export type ViewLayout = 'dayGrid' | 'timeGrid' | 'list' | 'year' | 'timeline'
export type ViewUnit = 'day' | 'week' | 'month' | 'year' | 'custom'

export interface ViewDefinition {
  name: SchedulerBuiltinView
  layout: ViewLayout
  unit: ViewUnit
  /** Time-grid views with one column per resource. */
  resourceColumns?: boolean
}

export const VIEW_DEFINITIONS: Record<SchedulerBuiltinView, ViewDefinition> = {
  month: { name: 'month', layout: 'dayGrid', unit: 'month' },
  dayGridWeek: { name: 'dayGridWeek', layout: 'dayGrid', unit: 'week' },
  dayGridDay: { name: 'dayGridDay', layout: 'dayGrid', unit: 'day' },
  week: { name: 'week', layout: 'timeGrid', unit: 'week' },
  day: { name: 'day', layout: 'timeGrid', unit: 'day' },
  customRange: { name: 'customRange', layout: 'timeGrid', unit: 'custom' },
  listDay: { name: 'listDay', layout: 'list', unit: 'day' },
  listWeek: { name: 'listWeek', layout: 'list', unit: 'week' },
  listMonth: { name: 'listMonth', layout: 'list', unit: 'month' },
  listYear: { name: 'listYear', layout: 'list', unit: 'year' },
  year: { name: 'year', layout: 'year', unit: 'year' },
  timelineDay: { name: 'timelineDay', layout: 'timeline', unit: 'day' },
  timelineWeek: { name: 'timelineWeek', layout: 'timeline', unit: 'week' },
  timelineMonth: { name: 'timelineMonth', layout: 'timeline', unit: 'month' },
  timelineCustom: { name: 'timelineCustom', layout: 'timeline', unit: 'custom' },
  resourceDay: { name: 'resourceDay', layout: 'timeGrid', unit: 'day', resourceColumns: true },
  resourceWeek: { name: 'resourceWeek', layout: 'timeGrid', unit: 'week', resourceColumns: true },
}

export const VIEW_ALIASES: Record<string, SchedulerBuiltinView> = {
  dayGridMonth: 'month',
  timeGridWeek: 'week',
  timeGridDay: 'day',
  multiMonthYear: 'year',
  resourceTimelineDay: 'timelineDay',
  resourceTimelineWeek: 'timelineWeek',
  resourceTimelineMonth: 'timelineMonth',
  resourceTimelineCustom: 'timelineCustom',
  resourceTimeGridDay: 'resourceDay',
  resourceTimeGridWeek: 'resourceWeek',
}

/** Canonical built-in name for a view or alias; `null` if unknown. */
export function resolveViewName(view: SchedulerViewName | string): SchedulerBuiltinView | null {
  if (view in VIEW_DEFINITIONS) return view as SchedulerBuiltinView
  return VIEW_ALIASES[view] ?? null
}

/** Definition for a view, taking the custom-range layout from configuration. */
export function getViewDefinition(
  view: SchedulerBuiltinView,
  calendar: SchedulerCalendarConfig,
): ViewDefinition {
  const def = VIEW_DEFINITIONS[view]
  if (view === 'customRange') {
    const layout: ViewLayout = calendar.customRange.type
    return { ...def, layout }
  }
  return def
}

export function isResourceView(def: ViewDefinition): boolean {
  return def.layout === 'timeline' || Boolean(def.resourceColumns)
}

export interface ViewRange {
  /** Navigational period, end exclusive. */
  currentStart: DayNumber
  currentEnd: DayNumber
  /** Rendered period (month grids pad to whole weeks), end exclusive. */
  activeStart: DayNumber
  activeEnd: DayNumber
}

export interface RangeOptions {
  firstDay: number
  fixedWeekCount: boolean
  customDays: number
  timelineDays: number
}

/** Compute the range a view shows for an anchor day. */
export function computeViewRange(
  def: ViewDefinition,
  anchor: DayNumber,
  o: RangeOptions,
): ViewRange {
  switch (def.unit) {
    case 'day':
      return {
        currentStart: anchor,
        currentEnd: anchor + 1,
        activeStart: anchor,
        activeEnd: anchor + 1,
      }
    case 'week': {
      const start = startOfWeek(anchor, o.firstDay)
      return {
        currentStart: start,
        currentEnd: start + 7,
        activeStart: start,
        activeEnd: start + 7,
      }
    }
    case 'month': {
      const start = startOfMonth(anchor)
      const end = addMonths(start, 1)
      if (def.layout !== 'dayGrid')
        return { currentStart: start, currentEnd: end, activeStart: start, activeEnd: end }
      const activeStart = startOfWeek(start, o.firstDay)
      let activeEnd = startOfWeek(end - 1, o.firstDay) + 7
      if (o.fixedWeekCount) activeEnd = activeStart + 42
      return { currentStart: start, currentEnd: end, activeStart, activeEnd }
    }
    case 'year': {
      const start = startOfYear(anchor)
      const end = dayFromYmd(ymdFromDay(start).year + 1, 0, 1)
      return { currentStart: start, currentEnd: end, activeStart: start, activeEnd: end }
    }
    case 'custom': {
      const days = Math.max(1, def.layout === 'timeline' ? o.timelineDays : o.customDays)
      return {
        currentStart: anchor,
        currentEnd: anchor + days,
        activeStart: anchor,
        activeEnd: anchor + days,
      }
    }
  }
}

/** Anchor day after moving one period in `direction`. */
export function navigateAnchor(
  def: ViewDefinition,
  anchor: DayNumber,
  direction: 1 | -1,
  o: RangeOptions,
): DayNumber {
  switch (def.unit) {
    case 'day':
      return anchor + direction
    case 'week':
      return anchor + 7 * direction
    case 'month':
      return addMonths(startOfMonth(anchor), direction)
    case 'year':
      return addMonths(startOfYear(anchor), 12 * direction)
    case 'custom':
      return (
        anchor + direction * Math.max(1, def.layout === 'timeline' ? o.timelineDays : o.customDays)
      )
  }
}

export function computeViewTitle(def: ViewDefinition, range: ViewRange, f: Formatters): string {
  switch (def.unit) {
    case 'day':
      return f.fullDate(range.currentStart)
    case 'month':
      return f.monthYear(range.currentStart)
    case 'year':
      return f.year(range.currentStart)
    default:
      return f.rangeTitle(range.currentStart, range.currentEnd)
  }
}

/** Visible days of a range, honouring `weekends: false` (Saturday and Sunday hidden). */
export function visibleDays(start: DayNumber, end: DayNumber, weekends: boolean): DayNumber[] {
  const days: DayNumber[] = []
  for (let d = start; d < end; d++) {
    const dow = dowOf(d)
    if (weekends || (dow !== 0 && dow !== 6)) days.push(d)
  }
  return days
}
