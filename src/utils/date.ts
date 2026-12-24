import type { SchedulerDateInput } from '../types/events'

/**
 * Date helpers. The scheduler keeps dates as the strings the application
 * supplied (or the engine produced) and never re-serialises them through the
 * local timezone, which is the usual source of timezone/DST bugs.
 */

const ISO_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i

export interface ParsedIso {
  year: number
  month: number // 1-12
  day: number
  hour: number
  minute: number
  second: number
  millisecond: number
  hasTime: boolean
  /** Offset in minutes east of UTC, or `null` when the string is floating (no offset). */
  offset: number | null
}

export function parseIso(value: string): ParsedIso | null {
  const m = ISO_RE.exec(value.trim())
  if (!m) return null
  const [, y, mo, d, h, mi, s, ms, tz] = m
  let offset: number | null = null
  if (tz) {
    if (tz.toUpperCase() === 'Z') offset = 0
    else {
      const sign = tz.startsWith('-') ? -1 : 1
      const digits = tz.slice(1).replace(':', '')
      offset = sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4)))
    }
  }
  const parsed: ParsedIso = {
    year: Number(y),
    month: Number(mo),
    day: Number(d),
    hour: h ? Number(h) : 0,
    minute: mi ? Number(mi) : 0,
    second: s ? Number(s) : 0,
    millisecond: ms ? Number(ms.padEnd(3, '0')) : 0,
    hasTime: h !== undefined,
    offset,
  }
  // Reject impossible dates such as 2026-02-31.
  const check = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day))
  if (check.getUTCMonth() !== parsed.month - 1 || check.getUTCDate() !== parsed.day) return null
  if (parsed.hour > 24 || parsed.minute > 59 || parsed.second > 59) return null
  return parsed
}

export function isValidDateInput(value: unknown): value is SchedulerDateInput {
  if (value instanceof Date) return !Number.isNaN(value.getTime())
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value === 'string') return parseIso(value) !== null || !Number.isNaN(Date.parse(value))
  return false
}

/** `true` when the input is a date-only string such as `2026-12-25`. */
export function isDateOnly(value: SchedulerDateInput | null | undefined): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
}

/**
 * Comparable number for a date input. Floating strings (no offset) are treated
 * as wall-clock values in a fixed frame, so two floating values compare
 * correctly regardless of the browser's timezone.
 */
export function toComparable(value: SchedulerDateInput): number {
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  const p = parseIso(value)
  if (!p) return Date.parse(value)
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.millisecond)
  return p.offset === null ? wall : wall - p.offset * 60_000
}

export function toDate(value: SchedulerDateInput | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : new Date(value.getTime())
  if (typeof value === 'number') return new Date(value)
  const p = parseIso(value)
  if (p) {
    if (p.offset === null) {
      return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.millisecond)
    }
    return new Date(toComparable(value))
  }
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? null : new Date(ms)
}

export function toIsoString(value: SchedulerDateInput): string {
  if (typeof value === 'string') return value
  return new Date(value).toISOString()
}

const pad = (n: number, len = 2) => String(n).padStart(len, '0')

/**
 * Value for `<input type="date|datetime-local">`. Strings are sliced (their
 * wall-clock part is kept verbatim, matching what the calendar displays);
 * `Date`s use local components.
 */
export function toInputValue(
  value: SchedulerDateInput | null | undefined,
  allDay: boolean,
): string {
  if (value === null || value === undefined || value === '') return ''
  let p: Pick<ParsedIso, 'year' | 'month' | 'day' | 'hour' | 'minute'> | null = null
  if (typeof value === 'string') p = parseIso(value)
  if (!p) {
    const d = toDate(value)
    if (!d) return ''
    p = {
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      day: d.getDate(),
      hour: d.getHours(),
      minute: d.getMinutes(),
    }
  }
  const date = `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`
  return allDay ? date : `${date}T${pad(p.hour)}:${pad(p.minute)}`
}

/** Add minutes to a wall-clock input value (`YYYY-MM-DD[THH:mm]`) without touching timezones. */
export function addMinutesToInputValue(value: string, minutes: number): string {
  const p = parseIso(value)
  if (!p) return value
  const t = new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) + minutes * 60_000)
  const date = `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
  return p.hasTime ? `${date}T${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}` : date
}

/** Add whole days to a `YYYY-MM-DD` string. */
export function addDaysToDateString(value: string, days: number): string {
  return addMinutesToInputValue(value.slice(0, 10), days * 1440).slice(0, 10)
}

/** `YYYY-MM-DD` of a `Date` in local time. */
export function toDateString(date: Date): string {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Half-open interval overlap test: [aStart, aEnd) ∩ [bStart, bEnd). */
export function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd
}

export interface FormatOptions {
  locale?: string
  /** `'local'`, `'UTC'` or an IANA zone. */
  timeZone?: string
  hour12?: boolean
}

/**
 * Human-readable date/time for UI text (details dialog, aria labels).
 * Floating strings are shown as written; instants are shown in `timeZone`.
 */
export function formatDateTime(
  value: SchedulerDateInput,
  { allDay = false, ...options }: FormatOptions & { allDay?: boolean } = {},
): string {
  const fmt: Intl.DateTimeFormatOptions = allDay
    ? { dateStyle: 'medium' }
    : { dateStyle: 'medium', timeStyle: 'short', hour12: options.hour12 }
  const parsed = typeof value === 'string' ? parseIso(value) : null
  try {
    if (parsed && parsed.offset === null) {
      const wall = new Date(
        Date.UTC(parsed.year, parsed.month - 1, parsed.day, parsed.hour, parsed.minute),
      )
      return new Intl.DateTimeFormat(options.locale, { ...fmt, timeZone: 'UTC' }).format(wall)
    }
    const date = toDate(value)
    if (!date) return String(value)
    const timeZone = options.timeZone && options.timeZone !== 'local' ? options.timeZone : undefined
    return new Intl.DateTimeFormat(options.locale, { ...fmt, timeZone }).format(date)
  } catch {
    // Invalid locale/timezone strings throw RangeError — fall back to ISO text.
    return typeof value === 'string' ? value : new Date(value).toISOString()
  }
}

/** Whether an IANA timezone name is supported by the runtime. */
export function isValidTimeZone(timeZone: string): boolean {
  if (timeZone === 'local' || timeZone === 'UTC') return true
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}
