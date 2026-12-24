/**
 * Hit testing. Views mark their drop zones with data attributes; this module
 * converts a pointer position over such an element into a calendar position.
 *
 *   data-vsch-hit="time"      data-day  data-min  data-max  [data-resource]   (vertical time column)
 *   data-vsch-hit="day"       data-day  [data-resource] [data-allday-row]     (day cell)
 *   data-vsch-hit="timeline"  data-start-day data-days data-min data-max data-resource
 */
import { axisPoint, axisLength, type TimelineAxis } from './layout'

export interface HitPoint {
  kind: 'time' | 'day' | 'timeline'
  day: number
  /** Minutes since wall midnight; `null` for day cells. */
  minute: number | null
  resourceId?: string
  /** All-day row of a time grid (dropping converts events to all-day). */
  allDayRow: boolean
  /** Whether the hit target accepts events (resource availability). */
  disabled: boolean
}

export interface HitOptions {
  snapMinutes: number
  timelineSnapMinutes: number
  rtl: boolean
}

const num = (el: HTMLElement, name: string) => Number(el.dataset[name])

/** Calendar position of (x, y) over a hit element. */
export function hitFromElement(
  el: HTMLElement,
  x: number,
  y: number,
  o: HitOptions,
): HitPoint | null {
  const kind = el.dataset.vschHit as HitPoint['kind'] | undefined
  if (!kind) return null
  const resourceId = el.dataset.resource || undefined
  const disabled = el.dataset.disabled === 'true'
  const rect = el.getBoundingClientRect()
  if (kind === 'day') {
    return {
      kind,
      day: num(el, 'day'),
      minute: null,
      resourceId,
      allDayRow: el.dataset.alldayRow === 'true',
      disabled,
    }
  }
  if (kind === 'time') {
    const min = num(el, 'min')
    const max = num(el, 'max')
    const frac = rect.height > 0 ? Math.min(Math.max((y - rect.top) / rect.height, 0), 0.9999) : 0
    const raw = min + frac * (max - min)
    const minute = Math.floor(raw / o.snapMinutes) * o.snapMinutes
    return {
      kind,
      day: num(el, 'day'),
      minute: Math.max(min, minute),
      resourceId,
      allDayRow: false,
      disabled,
    }
  }
  const axis: TimelineAxis = {
    startDay: num(el, 'startDay'),
    days: num(el, 'days'),
    minMinute: num(el, 'min'),
    maxMinute: num(el, 'max'),
  }
  let frac = rect.width > 0 ? (x - rect.left) / rect.width : 0
  if (o.rtl) frac = 1 - frac
  frac = Math.min(Math.max(frac, 0), 0.9999)
  const position =
    Math.floor((frac * axisLength(axis)) / o.timelineSnapMinutes) * o.timelineSnapMinutes
  const point = axisPoint(axis, position)
  return { kind, day: point.day, minute: point.minute, resourceId, allDayRow: false, disabled }
}

/** First hit zone under the pointer, looking through events and overlays. */
export function hitTest(
  x: number,
  y: number,
  o: HitOptions,
  root?: HTMLElement | null,
): HitPoint | null {
  if (typeof document === 'undefined') return null
  const stack: Element[] =
    typeof document.elementsFromPoint === 'function'
      ? document.elementsFromPoint(x, y)
      : [document.elementFromPoint?.(x, y)].filter((e): e is Element => Boolean(e))
  for (const el of stack) {
    const zone = (el as HTMLElement).closest?.('[data-vsch-hit]') as HTMLElement | null
    if (zone && (!root || root.contains(zone))) return hitFromElement(zone, x, y, o)
  }
  return null
}
