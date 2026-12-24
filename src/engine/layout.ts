/**
 * Pure layout algorithms. Each turns event instances into positioned segments
 * that view components render; none of them touch the DOM.
 */
import type { DayNumber, WallPoint } from './days'
import type { EventInstance } from './normalize'

function compareInstances(a: EventInstance, b: EventInstance): number {
  return (
    a.start - b.start ||
    b.end - b.start - (a.end - a.start) ||
    Number(b.allDay) - Number(a.allDay) ||
    a.event.title.localeCompare(b.event.title) ||
    a.key.localeCompare(b.key)
  )
}

// ---------------------------------------------------------------------------
// Day grid (month / week / day grids and the all-day row)
// ---------------------------------------------------------------------------

export interface DayGridSegment {
  key: string
  instance: EventInstance
  /** First and last column (inclusive). */
  startCol: number
  endCol: number
  level: number
  isStart: boolean
  isEnd: boolean
}

export interface DayRowLayout {
  segments: DayGridSegment[]
  /** Number of hidden events per column ("+N more"). */
  hiddenCount: number[]
  /** All instances per column, for the "more" popover. */
  byColumn: EventInstance[][]
  levels: number
}

/**
 * Lay out a row of day cells. `days` are the visible columns in order (hidden
 * weekends are simply absent). Segments are stacked into levels without overlap.
 */
export function layoutDayRow(
  instances: readonly EventInstance[],
  days: readonly DayNumber[],
  maxLevels: number | false,
): DayRowLayout {
  const cols = days.length
  const byColumn: EventInstance[][] = days.map(() => [])
  const placed: Omit<DayGridSegment, 'level'>[] = []
  if (!cols) return { segments: [], hiddenCount: [], byColumn, levels: 0 }
  const first = days[0]!
  const last = days[cols - 1]!
  for (const inst of instances) {
    if (inst.endDay <= first || inst.startDay > last) continue
    let startCol = -1
    let endCol = -1
    for (let c = 0; c < cols; c++) {
      const d = days[c]!
      if (d >= inst.startDay && d < inst.endDay) {
        if (startCol < 0) startCol = c
        endCol = c
        byColumn[c]!.push(inst)
      }
    }
    if (startCol < 0) continue
    placed.push({
      key: inst.key,
      instance: inst,
      startCol,
      endCol,
      isStart: days[startCol] === inst.startDay,
      isEnd: days[endCol] === inst.endDay - 1,
    })
  }
  placed.sort(
    (a, b) =>
      a.startCol - b.startCol ||
      b.endCol - b.startCol - (a.endCol - a.startCol) ||
      Number(b.instance.allDay) - Number(a.instance.allDay) ||
      compareInstances(a.instance, b.instance),
  )
  const occupancy: boolean[][] = []
  const segments: DayGridSegment[] = []
  for (const seg of placed) {
    let level = 0
    for (; ; level++) {
      const row = (occupancy[level] ??= new Array<boolean>(cols).fill(false))
      let free = true
      for (let c = seg.startCol; c <= seg.endCol; c++)
        if (row[c]) {
          free = false
          break
        }
      if (free) {
        for (let c = seg.startCol; c <= seg.endCol; c++) row[c] = true
        break
      }
    }
    segments.push({ ...seg, level })
  }
  for (const col of byColumn) col.sort(compareInstances)
  const hiddenCount = new Array<number>(cols).fill(0)
  let visible = segments
  if (maxLevels !== false && maxLevels > 0) {
    visible = []
    for (const seg of segments) {
      if (seg.level < maxLevels) visible.push(seg)
      else for (let c = seg.startCol; c <= seg.endCol; c++) hiddenCount[c]! += 1
    }
  }
  const levels = visible.reduce((m, s) => Math.max(m, s.level + 1), 0)
  return { segments: visible, hiddenCount, byColumn, levels }
}

// ---------------------------------------------------------------------------
// Time grid (week / day / resource columns)
// ---------------------------------------------------------------------------

export interface TimeSegment {
  key: string
  instance: EventInstance
  /** Minutes since wall midnight. */
  startMinute: number
  endMinute: number
  /** Whether the real start/end falls in this column (vs. continuing from another day). */
  isStart: boolean
  isEnd: boolean
  /** Horizontal placement within the column: column index and total columns of its overlap group. */
  col: number
  cols: number
  /** How many columns (starting at `col`) the event may occupy because nothing overlaps it there. */
  span: number
}

/**
 * Lay out timed instances in one day column, clipped to [minMinute, maxMinute).
 * Overlapping events are split into side-by-side columns (classic calendar packing).
 */
export function layoutTimeColumn(
  instances: readonly EventInstance[],
  day: DayNumber,
  minMinute: number,
  maxMinute: number,
  minDuration = 15,
): TimeSegment[] {
  const raw: Omit<TimeSegment, 'col' | 'cols' | 'span'>[] = []
  for (const inst of instances) {
    if (inst.allDay) continue
    if (inst.startPoint.day > day || inst.endPoint.day < day) continue
    if (inst.endPoint.day === day && inst.endPoint.minute === 0 && inst.startPoint.day < day)
      continue
    const isStart = inst.startPoint.day === day
    const isEnd = inst.endPoint.day === day
    let startMinute = isStart ? inst.startPoint.minute : 0
    let endMinute = isEnd ? inst.endPoint.minute : 1440
    if (endMinute <= minMinute || startMinute >= maxMinute) {
      if (!(startMinute === endMinute && startMinute >= minMinute && startMinute < maxMinute))
        continue
    }
    startMinute = Math.max(startMinute, minMinute)
    endMinute = Math.min(Math.max(endMinute, startMinute + minDuration), maxMinute)
    raw.push({ key: inst.key, instance: inst, startMinute, endMinute, isStart, isEnd })
  }
  raw.sort(
    (a, b) =>
      a.startMinute - b.startMinute ||
      b.endMinute - b.startMinute - (a.endMinute - a.startMinute) ||
      compareInstances(a.instance, b.instance),
  )
  const result: TimeSegment[] = []
  let cluster: TimeSegment[] = []
  let columnsEnd: number[] = []
  let clusterEnd = -Infinity
  const flush = () => {
    const cols = columnsEnd.length
    for (const seg of cluster) {
      seg.cols = cols
      // Expand to the right over columns that have no overlapping event.
      let span = 1
      while (
        seg.col + span < cols &&
        !cluster.some(
          (o) =>
            o.col === seg.col + span &&
            o.startMinute < seg.endMinute &&
            o.endMinute > seg.startMinute,
        )
      ) {
        span++
      }
      seg.span = span
    }
    cluster = []
    columnsEnd = []
  }
  for (const seg of raw) {
    if (seg.startMinute >= clusterEnd) flush()
    let col = columnsEnd.findIndex((end) => end <= seg.startMinute)
    if (col < 0) col = columnsEnd.push(seg.endMinute) - 1
    else columnsEnd[col] = seg.endMinute
    const placed: TimeSegment = { ...seg, col, cols: 1, span: 1 }
    cluster.push(placed)
    result.push(placed)
    clusterEnd = cluster.length === 1 ? seg.endMinute : Math.max(clusterEnd, seg.endMinute)
  }
  flush()
  return result
}

// ---------------------------------------------------------------------------
// Timeline (resource rows on a horizontal time axis)
// ---------------------------------------------------------------------------

export interface TimelineAxis {
  startDay: DayNumber
  days: number
  /** Visible minutes of each day, e.g. 0–1440, or 8*60–18*60. */
  minMinute: number
  maxMinute: number
}

export function axisLength(axis: TimelineAxis): number {
  return axis.days * (axis.maxMinute - axis.minMinute)
}

/** Position (minutes along the axis) of a wall point, clamped to the axis. */
export function axisPosition(axis: TimelineAxis, point: WallPoint): number {
  const perDay = axis.maxMinute - axis.minMinute
  const index = point.day - axis.startDay
  if (index < 0) return 0
  if (index >= axis.days) return axisLength(axis)
  return index * perDay + Math.min(Math.max(point.minute - axis.minMinute, 0), perDay)
}

/** Wall point at an axis position. */
export function axisPoint(axis: TimelineAxis, position: number): WallPoint {
  const perDay = axis.maxMinute - axis.minMinute
  const clamped = Math.min(Math.max(position, 0), axisLength(axis))
  const index = Math.min(Math.floor(clamped / perDay), axis.days - 1)
  return { day: axis.startDay + index, minute: axis.minMinute + (clamped - index * perDay) }
}

export interface TimelineSegment {
  key: string
  instance: EventInstance
  /** Fractions (0–1) of the axis. */
  left: number
  width: number
  lane: number
  isStart: boolean
  isEnd: boolean
}

export interface TimelineRowLayout {
  segments: TimelineSegment[]
  lanes: number
}

export function layoutTimelineRow(
  instances: readonly EventInstance[],
  axis: TimelineAxis,
  minWidth = 0.004,
): TimelineRowLayout {
  const total = axisLength(axis)
  const items: Array<Omit<TimelineSegment, 'lane'> & { a: number; b: number }> = []
  for (const inst of instances) {
    const a = axisPosition(axis, inst.startPoint)
    const b = axisPosition(axis, inst.endPoint)
    if (b <= a && !(a === b && a > 0 && a < total)) continue
    items.push({
      key: inst.key,
      instance: inst,
      a,
      b,
      left: a / total,
      width: Math.max((b - a) / total, minWidth),
      isStart: a === axisPosition(axis, inst.startPoint) && inst.startPoint.day >= axis.startDay,
      isEnd: inst.endPoint.day < axis.startDay + axis.days,
    })
  }
  items.sort(
    (x, y) => x.a - y.a || y.b - y.a - (x.b - x.a) || compareInstances(x.instance, y.instance),
  )
  const laneEnds: number[] = []
  const segments: TimelineSegment[] = []
  for (const { a, b, ...item } of items) {
    let lane = laneEnds.findIndex((end) => end <= a)
    const end = Math.max(b, a + minWidth * total)
    if (lane < 0) lane = laneEnds.push(end) - 1
    else laneEnds[lane] = end
    segments.push({ ...item, lane })
  }
  return { segments, lanes: Math.max(laneEnds.length, 1) }
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

export interface ListDayGroup {
  day: DayNumber
  instances: EventInstance[]
}

/** Group instances by each day they cover within [fromDay, toDay). Empty days are omitted. */
export function groupByDay(
  instances: readonly EventInstance[],
  fromDay: DayNumber,
  toDay: DayNumber,
): ListDayGroup[] {
  const map = new Map<DayNumber, EventInstance[]>()
  for (const inst of instances) {
    const first = Math.max(inst.startDay, fromDay)
    const last = Math.min(inst.endDay, toDay)
    for (let d = first; d < last; d++) {
      let list = map.get(d)
      if (!list) map.set(d, (list = []))
      list.push(inst)
    }
  }
  return [...map.keys()]
    .sort((a, b) => a - b)
    .map((day) => ({
      day,
      instances: map
        .get(day)!
        .sort((a, b) => Number(b.allDay) - Number(a.allDay) || compareInstances(a, b)),
    }))
}
