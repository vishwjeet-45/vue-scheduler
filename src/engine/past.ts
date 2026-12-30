import type { SchedulerDeleteScope, SchedulerEvent } from '../types/events'
import { getEventResourceIds } from '../utils/event'
import { dayToString, wallPointOf } from './days'
import {
  expandRecurrence,
  normalizeSingle,
  parseDay,
  type EventInstance,
  type NormalizeOptions,
} from './normalize'

/** Longest stretch searched for the next occurrence: a weekly rule repeats within 7 days. */
const WEEK = 8

function hasStarted(inst: EventInstance, now: number, today: number): boolean {
  // An all-day event today can still be booked today.
  return inst.allDay ? inst.startDay < today : inst.start < now
}

/** First occurrence of an event; for a series the first one on or after its start date. */
export function firstInstance(event: SchedulerEvent, o: NormalizeOptions): EventInstance | null {
  if (!event.recurrence) return normalizeSingle(event, o)
  const from = parseDay(event.recurrence.startRecur ?? event.start, o.zone)
  if (from === null) return null
  return expandRecurrence(event, from, from + WEEK, o).find((i) => i.startDay >= from) ?? null
}

/** Whether an event (or the first occurrence of a series) starts in the past. */
export function startsInPast(event: SchedulerEvent, now: number, o: NormalizeOptions): boolean {
  const inst = firstInstance(event, o)
  return inst !== null && hasStarted(inst, now, wallPointOf(now, o.zone).day)
}

/**
 * Whether changing `original` into `next` moves its start into the past.
 * Editing a past event without touching its start stays possible, and so does
 * editing a series that is already running.
 */
export function movesIntoPast(
  next: SchedulerEvent,
  original: SchedulerEvent | undefined,
  now: number,
  o: NormalizeOptions,
): boolean {
  if (!startsInPast(next, now, o)) return false
  const before = original && firstInstance(original, o)
  if (!before) return true
  const after = firstInstance(next, o)!
  if (next.recurrence && original.recurrence) return after.startDay < before.startDay
  return after.start !== before.start || after.allDay !== before.allDay
}

export interface ResourceDeletePlan {
  /** Events to delete. */
  remove: SchedulerEvent[]
  /** Events to keep in changed form. */
  update: Array<{ next: SchedulerEvent; previous: SchedulerEvent }>
  /** Events that may not be deleted. */
  skipped: SchedulerEvent[]
}

/**
 * What deleting all events of a resource does. Background blocks (leave,
 * holidays) are not bookings and stay. Events shared with other resources
 * only lose this one. With `upcoming`, a running series ends instead of
 * disappearing, so its past occurrences are kept.
 */
export function planResourceDelete(
  events: readonly SchedulerEvent[],
  resourceId: string,
  scope: SchedulerDeleteScope,
  now: number,
  canDelete: (event: SchedulerEvent) => boolean,
  o: NormalizeOptions,
): ResourceDeletePlan {
  const plan: ResourceDeletePlan = { remove: [], update: [], skipped: [] }
  const today = wallPointOf(now, o.zone).day
  for (const event of events) {
    const ids = getEventResourceIds(event)
    if (!ids.includes(resourceId)) continue
    if (event.display === 'background' || event.display === 'inverse-background') continue

    const running = Boolean(event.recurrence) && startsInPast(event, now, o)
    if (scope === 'upcoming') {
      if (event.recurrence) {
        const from = Math.max(today, firstInstance(event, o)?.startDay ?? today)
        const ahead = expandRecurrence(event, from, from + WEEK, o)
        if (!ahead.some((i) => !hasStarted(i, now, today))) continue
      } else if (startsInPast(event, now, o)) continue
    }
    const others = ids.filter((id) => id !== resourceId)
    const endsSeries = scope === 'upcoming' && running
    // Ending a series would also end it for the other resources.
    if (!canDelete(event) || (endsSeries && others.length)) plan.skipped.push(event)
    else if (endsSeries) {
      const startedToday = expandRecurrence(event, today, today + 1, o).some(
        (i) => i.startDay === today && hasStarted(i, now, today),
      )
      const endRecur = dayToString(startedToday ? today + 1 : today)
      plan.update.push({
        previous: event,
        next: { ...event, recurrence: { ...event.recurrence!, endRecur } },
      })
    } else if (others.length) {
      plan.update.push({
        previous: event,
        next: { ...event, resourceId: undefined, resourceIds: others },
      })
    } else plan.remove.push(event)
  }
  return plan
}
