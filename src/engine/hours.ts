import type { SchedulerBusinessHours } from '../types/resources'
import { getEventResourceIds } from '../utils/event'
import { businessIntervals, nonBusinessGaps, type BusinessHoursInput } from './business'
import { dowOf } from './days'
import type { EventInstance } from './normalize'

/** Whether an occurrence lies completely inside the working hours. No hours configured → always. */
export function withinBusinessHours(
  inst: EventInstance,
  source: BusinessHoursInput | SchedulerBusinessHours | SchedulerBusinessHours[],
): boolean {
  if (!source) return true
  if (inst.allDay) {
    for (let d = inst.startDay; d < inst.endDay; d++)
      if (!businessIntervals(source, dowOf(d))?.length) return false
    return true
  }
  const { startPoint: a, endPoint: b } = inst
  for (let d = a.day; d <= b.day; d++) {
    const from = d === a.day ? a.minute : 0
    const to = d === b.day ? b.minute : 1440
    if (to > from && nonBusinessGaps(businessIntervals(source, dowOf(d)), from, to).length)
      return false
  }
  return true
}

/** Booked hours per resource within [from, to) (instants). All-day and background events do not count. */
export function hoursByResource(
  instances: readonly EventInstance[],
  from: number,
  to: number,
): Map<string, number> {
  const out = new Map<string, number>()
  for (const inst of instances) {
    const { display } = inst.event
    if (inst.allDay || display === 'background' || display === 'inverse-background') continue
    const ms = Math.min(inst.end, to) - Math.max(inst.start, from)
    if (ms <= 0) continue
    for (const id of getEventResourceIds(inst.event))
      out.set(id, (out.get(id) ?? 0) + ms / 3_600_000)
  }
  return out
}

/** `7.5`, `38` — at most two decimals. */
export const formatHours = (hours: number) => String(Math.round(hours * 100) / 100)
