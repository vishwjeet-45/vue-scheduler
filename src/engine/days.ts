/**
 * Calendar-day arithmetic using "day numbers": whole days since 1970-01-01 in
 * the wall calendar. Day numbers are timezone-free, so adding days, finding
 * week starts or comparing dates can never be shifted by DST or offsets.
 */
import type { WallTime, Zone } from './zone'

export type DayNumber = number

const MS_PER_DAY = 86_400_000

export function dayFromYmd(year: number, month: number, day: number): DayNumber {
  return Math.floor(Date.UTC(year, month, day) / MS_PER_DAY)
}

export interface Ymd {
  year: number
  /** 0-11 */
  month: number
  day: number
  /** 0 = Sunday */
  dow: number
}

export function ymdFromDay(day: DayNumber): Ymd {
  const d = new Date(day * MS_PER_DAY)
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    dow: d.getUTCDay(),
  }
}

/** 0 = Sunday … 6 = Saturday. 1970-01-01 was a Thursday. */
export function dowOf(day: DayNumber): number {
  return (((day + 4) % 7) + 7) % 7
}

export function startOfWeek(day: DayNumber, firstDay: number): DayNumber {
  return day - ((dowOf(day) - firstDay + 7) % 7)
}

export function startOfMonth(day: DayNumber): DayNumber {
  const { year, month } = ymdFromDay(day)
  return dayFromYmd(year, month, 1)
}

export function addMonths(day: DayNumber, months: number): DayNumber {
  const { year, month, day: dom } = ymdFromDay(day)
  const target = dayFromYmd(year, month + months, 1)
  const t = ymdFromDay(target)
  const daysInTarget = ymdFromDay(dayFromYmd(t.year, t.month + 1, 1) - 1).day
  return dayFromYmd(t.year, t.month, Math.min(dom, daysInTarget))
}

export function startOfYear(day: DayNumber): DayNumber {
  return dayFromYmd(ymdFromDay(day).year, 0, 1)
}

/** `YYYY-MM-DD` */
export function dayToString(day: DayNumber): string {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10)
}

/** Parse `YYYY-MM-DD…` (only the date part is used). */
export function dayFromString(value: string): DayNumber | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!m) return null
  return dayFromYmd(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/** A day as a `Date` at UTC midnight — for `Intl` formatting with `timeZone: 'UTC'`. */
export function dayToUtcDate(day: DayNumber): Date {
  return new Date(day * MS_PER_DAY)
}

/** Wall position: a calendar day and minutes since wall midnight. */
export interface WallPoint {
  day: DayNumber
  minute: number
}

export function wallPointOf(ms: number, zone: Zone): WallPoint {
  const w = zone.toWall(ms)
  return { day: dayFromYmd(w.year, w.month, w.day), minute: w.hour * 60 + w.minute + w.second / 60 }
}

export function wallTimeOf(point: WallPoint): WallTime {
  const { year, month, day } = ymdFromDay(point.day)
  const total = Math.round(point.minute * 60_000)
  return {
    year,
    month,
    day,
    hour: Math.floor(total / 3_600_000),
    minute: Math.floor((total % 3_600_000) / 60_000),
    second: Math.floor((total % 60_000) / 1000),
    millisecond: total % 1000,
  }
}

/** Instant of a wall position. Minutes ≥ 1440 roll over to the following days. */
export function instantOf(point: WallPoint, zone: Zone): number {
  const extraDays = Math.floor(point.minute / 1440)
  return zone.fromWall(
    wallTimeOf({ day: point.day + extraDays, minute: point.minute - extraDays * 1440 }),
  )
}

/** Midnight of a calendar day in the zone. */
export function startOfDayInstant(day: DayNumber, zone: Zone): number {
  return instantOf({ day, minute: 0 }, zone)
}

/** `HH:mm[:ss]` → minutes. Accepts values ≥ 24h such as `26:00`. */
export function parseTimeOfDay(value: string): number | null {
  const m = /^(\d{1,3}):(\d{2})(?::(\d{2}))?$/.exec(value.trim())
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / 60 : 0)
}

export function todayDay(zone: Zone, now: number = Date.now()): DayNumber {
  return wallPointOf(now, zone).day
}

/** ISO-8601 week number (weeks start Monday; week 1 contains the first Thursday). */
export function isoWeek(day: DayNumber): number {
  const thursday = day - ((dowOf(day) + 6) % 7) + 3
  const { year } = ymdFromDay(thursday)
  return Math.floor((thursday - dayFromYmd(year, 0, 1)) / 7) + 1
}
