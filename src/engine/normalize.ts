import type { SchedulerDateInput, SchedulerEvent, SchedulerRecurrence } from '../types/events'
import { isDateOnly, parseIso } from '../utils/date'
import {
  addMonths,
  dayFromString,
  dayToString,
  dowOf,
  instantOf,
  parseTimeOfDay,
  startOfWeek,
  startOfDayInstant,
  wallPointOf,
  ymdFromDay,
  type DayNumber,
  type WallPoint,
} from './days'
import type { Zone } from './zone'

/**
 * A concrete occurrence of an event, positioned in the calendar timezone.
 * Non-recurring events have exactly one instance; recurring ones have one per
 * occurrence in the visible range.
 */
export interface EventInstance {
  /** Unique per occurrence: the event id, plus `@YYYY-MM-DD` for recurrences. */
  key: string
  event: SchedulerEvent
  allDay: boolean
  /** Start instant (ms). For all-day events: midnight of the first day. */
  start: number
  /** End instant (ms, exclusive). */
  end: number
  startPoint: WallPoint
  endPoint: WallPoint
  /** Days covered in day grids: [startDay, endDay). */
  startDay: DayNumber
  endDay: DayNumber
  recurring: boolean
}

export interface NormalizeOptions {
  zone: Zone
  /** Duration (minutes) of timed events without an end. */
  defaultTimedMinutes: number
}

/** Instant of a date input in the zone. Floating strings are wall-clock times in the zone. */
export function parseInstant(value: SchedulerDateInput, zone: Zone): number | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime()
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const p = parseIso(value)
  if (!p) {
    const ms = Date.parse(value)
    return Number.isNaN(ms) ? null : ms
  }
  if (p.offset === null) {
    return zone.fromWall({
      year: p.year,
      month: p.month - 1,
      day: p.day,
      hour: p.hour,
      minute: p.minute,
      second: p.second,
      millisecond: p.millisecond,
    })
  }
  return (
    Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.millisecond) -
    p.offset * 60_000
  )
}

/** Calendar day of a date input. Floating strings use their written date. */
export function parseDay(value: SchedulerDateInput, zone: Zone): DayNumber | null {
  if (typeof value === 'string') {
    const p = parseIso(value)
    if (p && p.offset === null) return dayFromString(value)
  }
  const ms = parseInstant(value, zone)
  return ms === null ? null : wallPointOf(ms, zone).day
}

export function isAllDayEvent(event: SchedulerEvent): boolean {
  if (event.allDay !== undefined) return event.allDay
  if (event.recurrence) return !event.recurrence.startTime
  return (
    isDateOnly(event.start) &&
    (event.end === undefined || event.end === null || isDateOnly(event.end))
  )
}

function dayGridSpan(startPoint: WallPoint, endPoint: WallPoint): [DayNumber, DayNumber] {
  // An event ending exactly at midnight does not occupy the following day.
  const endDay =
    endPoint.minute === 0 && endPoint.day > startPoint.day ? endPoint.day : endPoint.day + 1
  return [startPoint.day, Math.max(endDay, startPoint.day + 1)]
}

function buildTimed(
  event: SchedulerEvent,
  key: string,
  start: number,
  end: number,
  zone: Zone,
  recurring: boolean,
): EventInstance {
  const startPoint = wallPointOf(start, zone)
  const endPoint = wallPointOf(end, zone)
  const [startDay, endDay] = dayGridSpan(startPoint, endPoint)
  return {
    key,
    event,
    allDay: false,
    start,
    end,
    startPoint,
    endPoint,
    startDay,
    endDay,
    recurring,
  }
}

function buildAllDay(
  event: SchedulerEvent,
  key: string,
  startDay: DayNumber,
  endDay: DayNumber,
  zone: Zone,
  recurring: boolean,
): EventInstance {
  const end = Math.max(endDay, startDay + 1)
  return {
    key,
    event,
    allDay: true,
    recurring,
    start: startOfDayInstant(startDay, zone),
    end: startOfDayInstant(end, zone),
    startPoint: { day: startDay, minute: 0 },
    endPoint: { day: end, minute: 0 },
    startDay,
    endDay: end,
  }
}

/** Instance of a non-recurring event, or `null` if its dates are invalid. */
export function normalizeSingle(event: SchedulerEvent, o: NormalizeOptions): EventInstance | null {
  if (isAllDayEvent(event)) {
    const startDay = parseDay(event.start, o.zone)
    if (startDay === null) return null
    const endDay = event.end ? parseDay(event.end, o.zone) : null
    return buildAllDay(event, event.id, startDay, endDay ?? startDay + 1, o.zone, false)
  }
  const start = parseInstant(event.start, o.zone)
  if (start === null) return null
  const parsedEnd = event.end ? parseInstant(event.end, o.zone) : null
  let end = parsedEnd ?? start + o.defaultTimedMinutes * 60_000
  if (end < start) end = start
  return buildTimed(event, event.id, start, end, o.zone, false)
}

const intervalOf = (r: SchedulerRecurrence) => Math.max(1, Math.floor(r.interval ?? 1))

/** Whether the rule matches `day`, counting intervals from `anchor`. */
function recursOn(r: SchedulerRecurrence, day: DayNumber, anchor: DayNumber): boolean {
  const every = intervalOf(r)
  if (r.frequency === 'daily') return (day - anchor) % every === 0
  if (r.frequency === 'monthly') {
    const a = ymdFromDay(anchor)
    const b = ymdFromDay(day)
    const months = (b.year - a.year) * 12 + b.month - a.month
    return months % every === 0 && day === addMonths(anchor, months)
  }
  if (!r.daysOfWeek?.includes(dowOf(day))) return false
  return every === 1 || ((startOfWeek(day, 1) - startOfWeek(anchor, 1)) / 7) % every === 0
}

/** Days that certainly contain the next occurrence, if there is one. */
export function recurrenceHorizon(r: SchedulerRecurrence): number {
  const unit = r.frequency === 'daily' ? 1 : r.frequency === 'monthly' ? 31 : 7
  return unit * intervalOf(r) * ((r.exdates?.length ?? 0) + 2) + 8
}

/** Occurrences of a recurring event within [fromDay, toDay). */
export function expandRecurrence(
  event: SchedulerEvent,
  fromDay: DayNumber,
  toDay: DayNumber,
  o: NormalizeOptions,
): EventInstance[] {
  const r = event.recurrence
  if (!r) return []
  const weekly = r.frequency === undefined || r.frequency === 'weekly'
  const anchor = parseDay(r.startRecur ?? event.start, o.zone)
  const counted = !weekly || intervalOf(r) > 1
  if (counted && anchor === null) return []
  // A plain weekly rule without `startRecur` has no beginning.
  const first = r.startRecur !== undefined || counted ? anchor : null
  const skipped = new Set(r.exdates)
  const last = r.endRecur !== undefined ? parseDay(r.endRecur, o.zone) : null
  const startTime = r.startTime ? parseTimeOfDay(r.startTime) : null
  const allDay = event.allDay ?? startTime === null
  let endTime = r.endTime ? parseTimeOfDay(r.endTime) : null
  const out: EventInstance[] = []
  // Start one day early so occurrences crossing midnight into the range are included.
  for (
    let d = Math.max(fromDay - 1, first ?? -Infinity);
    d < toDay && (last === null || d < last);
    d++
  ) {
    if (!recursOn(r, d, anchor ?? 0)) continue
    const date = dayToString(d)
    if (skipped.has(date)) continue
    const key = `${event.id}@${date}`
    if (allDay || startTime === null) {
      if (d >= fromDay) out.push(buildAllDay(event, key, d, d + 1, o.zone, true))
      continue
    }
    if (endTime === null) endTime = startTime + o.defaultTimedMinutes
    const endMinute = endTime <= startTime ? endTime + 1440 : endTime
    const start = instantOf({ day: d, minute: startTime }, o.zone)
    const end = instantOf({ day: d, minute: endMinute }, o.zone)
    out.push(buildTimed(event, key, start, end, o.zone, true))
  }
  return out
}

interface CacheEntry {
  signature: string
  instance: EventInstance | null
}

/**
 * Normalises events into instances overlapping [fromDay, toDay).
 * Non-recurring results are memoised per event object, so re-rendering with
 * an unchanged event list does no date parsing.
 */
export function createNormalizer() {
  let cache = new WeakMap<SchedulerEvent, CacheEntry>()
  const warned = new WeakSet<SchedulerEvent>()

  function single(event: SchedulerEvent, o: NormalizeOptions): EventInstance | null {
    const signature = `${o.zone.name}|${o.defaultTimedMinutes}`
    const hit = cache.get(event)
    if (hit && hit.signature === signature) return hit.instance
    const instance = normalizeSingle(event, o)
    if (!instance && !warned.has(event)) {
      warned.add(event)
      console.warn(
        `[vue-scheduler] Event "${event.id}" has an invalid start date and is not displayed.`,
        event,
      )
    }
    cache.set(event, { signature, instance })
    return instance
  }

  return {
    normalize(
      events: readonly SchedulerEvent[],
      fromDay: DayNumber,
      toDay: DayNumber,
      o: NormalizeOptions,
    ): EventInstance[] {
      const rangeStart = startOfDayInstant(fromDay, o.zone)
      const rangeEnd = startOfDayInstant(toDay, o.zone)
      const out: EventInstance[] = []
      for (const event of events) {
        if (event.display === 'none') continue
        if (event.recurrence) {
          for (const inst of expandRecurrence(event, fromDay, toDay, o)) {
            if (inst.start < rangeEnd && (inst.end > rangeStart || inst.start >= rangeStart))
              out.push(inst)
          }
          continue
        }
        const inst = single(event, o)
        if (!inst) continue
        // Zero-length events at the range start are still shown.
        if (inst.start < rangeEnd && (inst.end > rangeStart || inst.start >= rangeStart))
          out.push(inst)
      }
      return out
    },
    /** Normalise one event regardless of range (used by drag previews). */
    one(event: SchedulerEvent, o: NormalizeOptions): EventInstance | null {
      return event.recurrence ? null : normalizeSingle(event, o)
    },
    clear() {
      cache = new WeakMap()
    },
  }
}

export type Normalizer = ReturnType<typeof createNormalizer>
