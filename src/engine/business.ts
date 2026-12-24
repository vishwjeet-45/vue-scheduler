import type { SchedulerBusinessHours } from '../types/resources'
import { parseTimeOfDay } from './days'

export const DEFAULT_BUSINESS_HOURS: SchedulerBusinessHours = {
  daysOfWeek: [1, 2, 3, 4, 5],
  startTime: '09:00',
  endTime: '17:00',
}

export type BusinessHoursInput =
  boolean | SchedulerBusinessHours | SchedulerBusinessHours[] | undefined

/** Working intervals `[startMinute, endMinute)` for a weekday, or `null` when business hours are off. */
export function businessIntervals(
  input: BusinessHoursInput,
  dow: number,
): Array<[number, number]> | null {
  if (!input) return null
  const list = input === true ? [DEFAULT_BUSINESS_HOURS] : Array.isArray(input) ? input : [input]
  const out: Array<[number, number]> = []
  for (const bh of list) {
    if (!bh.daysOfWeek.includes(dow)) continue
    const a = parseTimeOfDay(bh.startTime)
    const b = parseTimeOfDay(bh.endTime)
    if (a !== null && b !== null && b > a) out.push([a, b])
  }
  return out.sort((x, y) => x[0] - y[0])
}

/** Non-working gaps within [min, max) — the ranges to shade. */
export function nonBusinessGaps(
  intervals: Array<[number, number]> | null,
  min: number,
  max: number,
): Array<[number, number]> {
  if (!intervals) return []
  const gaps: Array<[number, number]> = []
  let cursor = min
  for (const [a, b] of intervals) {
    if (a > cursor) gaps.push([cursor, Math.min(a, max)])
    cursor = Math.max(cursor, b)
  }
  if (cursor < max) gaps.push([cursor, max])
  return gaps.filter(([a, b]) => b > a)
}
