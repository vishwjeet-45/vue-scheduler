import type { SchedulerDateInput } from '../types/events'
import { dayToString, type DayNumber } from './days'
import type { Zone } from './zone'

/**
 * Turning engine positions back into the strings stored on events.
 * The output mirrors the style of the application's original value, so an app
 * that stores floating local times (`2026-12-25T09:00:00`) keeps getting them,
 * while an app that stores offsets/UTC keeps getting offsets.
 */
export type DateStyle = 'floating' | 'offset' | 'utc'

const OFFSET_RE = /(Z|[+-]\d{2}:?\d{2})$/i

export function detectDateStyle(value: SchedulerDateInput | null | undefined): DateStyle {
  if (typeof value !== 'string') return 'offset'
  const v = value.trim()
  if (/z$/i.test(v)) return 'utc'
  return OFFSET_RE.test(v) ? 'offset' : 'floating'
}

const pad = (n: number, l = 2) => String(Math.abs(n)).padStart(l, '0')

export function formatOffset(minutes: number): string {
  if (minutes === 0) return '+00:00'
  const sign = minutes < 0 ? '-' : '+'
  const abs = Math.abs(minutes)
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

/** Serialise an instant as ISO-8601 in the given zone and style. */
export function formatInstant(ms: number, zone: Zone, style: DateStyle = 'offset'): string {
  if (style === 'utc') return new Date(ms).toISOString().replace('.000Z', 'Z')
  const w = zone.toWall(ms)
  const base = `${pad(w.year, 4)}-${pad(w.month + 1)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}`
  return style === 'floating' ? base : base + formatOffset(zone.offsetAt(ms))
}

export function formatDay(day: DayNumber): string {
  return dayToString(day)
}
