import { dayToUtcDate, type DayNumber } from './days'
import type { Zone } from './zone'

/** Locale-aware formatting built on `Intl.DateTimeFormat`, with cached formatters. */
export interface FormatterOptions {
  locale: string
  zone: Zone
  hour12?: boolean
  timeFormat?: Intl.DateTimeFormatOptions
  dayHeaderFormat?: Intl.DateTimeFormatOptions
  titleFormat?: Intl.DateTimeFormatOptions
  listDayFormat?: Intl.DateTimeFormatOptions
  monthNames?: string[]
  dayNames?: string[]
}

export interface Formatters {
  /** Time of an instant, in the calendar timezone. */
  time(ms: number): string
  /** Label for a time-of-day slot (`minutes` since midnight). */
  slotLabel(minutes: number): string
  /** Column header (`Mon 21`). */
  dayHeader(day: DayNumber): string
  /** Weekday name (`Mon`). */
  weekday(day: DayNumber, width?: 'short' | 'long' | 'narrow'): string
  /** Day-of-month number. */
  dayOfMonth(day: DayNumber): string
  monthName(day: DayNumber, width?: 'long' | 'short'): string
  monthYear(day: DayNumber): string
  year(day: DayNumber): string
  /** Full date (`Friday, 25 December 2026`). */
  fullDate(day: DayNumber): string
  listDay(day: DayNumber): string
  /** Title for the range [start, endExclusive). */
  rangeTitle(start: DayNumber, endExclusive: DayNumber): string
  /** Full date + time of an instant for accessible labels. */
  dateTime(ms: number): string
}

function safeFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat(locale, options)
  } catch {
    return new Intl.DateTimeFormat('en', options)
  }
}

export function createFormatters(o: FormatterOptions): Formatters {
  const cache = new Map<string, Intl.DateTimeFormat>()
  const zoneName = o.zone.name === 'local' ? undefined : o.zone.name
  const get = (key: string, options: Intl.DateTimeFormatOptions) => {
    let f = cache.get(key)
    if (!f) cache.set(key, (f = safeFormat(o.locale, options)))
    return f
  }
  // Calendar days are formatted as UTC midnights, so their timezone never shifts them.
  const fmtDay = (key: string, options: Intl.DateTimeFormatOptions, day: DayNumber) =>
    get(key, { ...options, timeZone: 'UTC' }).format(dayToUtcDate(day))
  const timeOptions: Intl.DateTimeFormatOptions = o.timeFormat ?? {
    hour: 'numeric',
    minute: '2-digit',
    ...(o.hour12 === undefined ? {} : { hour12: o.hour12 }),
  }
  const utcDate = (day: DayNumber) => dayToUtcDate(day)
  const monthName = (day: DayNumber, width: 'long' | 'short' = 'long') => {
    if (o.monthNames?.length === 12) {
      const name = o.monthNames[utcDate(day).getUTCMonth()]!
      return width === 'short' ? name.slice(0, 3) : name
    }
    return fmtDay(`month-${width}`, { month: width }, day)
  }
  const weekday = (day: DayNumber, width: 'short' | 'long' | 'narrow' = 'short') => {
    if (o.dayNames?.length === 7) {
      const name = o.dayNames[utcDate(day).getUTCDay()]!
      return width === 'long' ? name : width === 'narrow' ? name.slice(0, 1) : name.slice(0, 3)
    }
    return fmtDay(`weekday-${width}`, { weekday: width }, day)
  }
  const yearOf = (day: DayNumber) => fmtDay('year', { year: 'numeric' }, day)
  const custom = Boolean(o.monthNames?.length === 12 || o.dayNames?.length === 7)

  return {
    time: (ms) => get('time', { ...timeOptions, timeZone: zoneName }).format(new Date(ms)),
    slotLabel: (minutes) =>
      get('slot', { ...timeOptions, timeZone: 'UTC' }).format(
        new Date(Math.round(minutes) * 60_000),
      ),
    dayHeader: (day) =>
      o.dayHeaderFormat
        ? fmtDay('dayHeader', o.dayHeaderFormat, day)
        : `${weekday(day)} ${utcDate(day).getUTCDate()}`,
    weekday,
    dayOfMonth: (day) => String(utcDate(day).getUTCDate()),
    monthName,
    monthYear: (day) =>
      custom || !o.titleFormat
        ? custom
          ? `${monthName(day)} ${yearOf(day)}`
          : fmtDay('monthYear', { month: 'long', year: 'numeric' }, day)
        : fmtDay('title', o.titleFormat, day),
    year: yearOf,
    fullDate: (day) =>
      custom
        ? `${weekday(day, 'long')}, ${utcDate(day).getUTCDate()} ${monthName(day)} ${yearOf(day)}`
        : fmtDay(
            'full',
            o.titleFormat ?? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
            day,
          ),
    listDay: (day) =>
      o.listDayFormat
        ? fmtDay('listDay', o.listDayFormat, day)
        : custom
          ? `${weekday(day, 'long')}, ${utcDate(day).getUTCDate()} ${monthName(day)}`
          : fmtDay('listDayDefault', { weekday: 'long', day: 'numeric', month: 'long' }, day),
    rangeTitle(start, endExclusive) {
      const last = endExclusive - 1
      if (last <= start) return this.fullDate(start)
      if (custom) {
        const a = utcDate(start)
        const b = utcDate(last)
        const sameYear = a.getUTCFullYear() === b.getUTCFullYear()
        return `${a.getUTCDate()} ${monthName(start, 'short')}${sameYear ? '' : ` ${yearOf(start)}`} – ${b.getUTCDate()} ${monthName(last, 'short')} ${yearOf(last)}`
      }
      const f = get('range', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
      const range = f as Intl.DateTimeFormat & { formatRange?: (a: Date, b: Date) => string }
      return typeof range.formatRange === 'function'
        ? range.formatRange(utcDate(start), utcDate(last))
        : `${f.format(utcDate(start))} – ${f.format(utcDate(last))}`
    },
    dateTime: (ms) =>
      get('dateTime', {
        dateStyle: 'full',
        timeStyle: 'short',
        timeZone: zoneName,
        ...(o.hour12 === undefined ? {} : { hour12: o.hour12 }),
      }).format(new Date(ms)),
  }
}
