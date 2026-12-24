import type { SchedulerEvent, SchedulerDuration } from '../types/events'
import { mergeEvent } from '../utils/event'
import { dayToString, instantOf, type WallPoint } from './days'
import type { EventInstance } from './normalize'
import { detectDateStyle, formatInstant } from './serialize'
import type { Zone } from './zone'

/** Where an event is dropped when it changes between all-day and timed. */
export type DropTarget =
  { kind: 'delta' } | { kind: 'allDay'; day: number } | { kind: 'timed'; point: WallPoint }

export interface MutationOptions {
  zone: Zone
  defaultTimedMinutes: number
}

/**
 * New version of `event` after dragging `instance` by `delta` (wall-clock
 * days + minutes). Shifting in wall-clock terms means 09:00 stays 09:00 across
 * a DST change. Duration in absolute time is preserved for timed events.
 */
export function moveEvent(
  event: SchedulerEvent,
  instance: EventInstance,
  delta: SchedulerDuration,
  target: DropTarget,
  o: MutationOptions,
): SchedulerEvent {
  const startStyle = detectDateStyle(event.start)
  const endStyle = event.end ? detectDateStyle(event.end) : startStyle

  if (target.kind === 'allDay' && !instance.allDay) {
    return mergeEvent(event, { start: dayToString(target.day), end: null, allDay: true })
  }
  if (target.kind === 'timed' && instance.allDay) {
    const start = instantOf(target.point, o.zone)
    const end = start + o.defaultTimedMinutes * 60_000
    const style =
      startStyle === 'floating' || typeof event.start !== 'string' ? 'floating' : startStyle
    return mergeEvent(event, {
      start: formatInstant(start, o.zone, style),
      end: formatInstant(end, o.zone, style),
      allDay: false,
    })
  }
  if (instance.allDay) {
    const span = instance.endDay - instance.startDay
    const startDay = instance.startDay + delta.days
    const keepEnd = (event.end !== undefined && event.end !== null) || span > 1
    return mergeEvent(event, {
      start: dayToString(startDay),
      end: keepEnd ? dayToString(startDay + span) : event.end,
      allDay: event.allDay,
    })
  }
  const start = instantOf(
    {
      day: instance.startPoint.day + delta.days,
      minute: instance.startPoint.minute + delta.minutes,
    },
    o.zone,
  )
  const end = start + (instance.end - instance.start)
  return mergeEvent(event, {
    start: formatInstant(start, o.zone, startStyle),
    end:
      event.end !== undefined && event.end !== null
        ? formatInstant(end, o.zone, endStyle)
        : event.end,
    allDay: event.allDay,
  })
}

/** New version of `event` after dragging its end edge by `delta`. Never shorter than `minMinutes`. */
export function resizeEvent(
  event: SchedulerEvent,
  instance: EventInstance,
  delta: SchedulerDuration,
  o: MutationOptions & { minMinutes: number },
): SchedulerEvent {
  if (instance.allDay) {
    const endDay = Math.max(instance.startDay + 1, instance.endDay + delta.days)
    return mergeEvent(event, { end: dayToString(endDay) })
  }
  const style = event.end ? detectDateStyle(event.end) : detectDateStyle(event.start)
  const proposed = instantOf(
    { day: instance.endPoint.day + delta.days, minute: instance.endPoint.minute + delta.minutes },
    o.zone,
  )
  const end = Math.max(proposed, instance.start + o.minMinutes * 60_000)
  return mergeEvent(event, { end: formatInstant(end, o.zone, style) })
}
