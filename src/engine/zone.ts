/**
 * Timezone layer. Converts between instants (epoch ms) and wall-clock time in
 * the calendar's timezone. `local` and `UTC` use the Date API; IANA names
 * (`Australia/Sydney`) use the platform's `Intl` database — no dependencies.
 */

export interface WallTime {
  year: number
  /** 0-11 */
  month: number
  day: number
  hour: number
  minute: number
  second: number
  millisecond: number
}

export interface Zone {
  /** `local`, `UTC` or an IANA name. */
  readonly name: string
  toWall(ms: number): WallTime
  fromWall(wall: WallTime): number
  /** Offset in minutes east of UTC at instant `ms`. */
  offsetAt(ms: number): number
}

const formatterCache = new Map<string, Intl.DateTimeFormat>()

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    formatterCache.set(timeZone, formatter)
  }
  return formatter
}

const wallUtc = (w: Partial<WallTime> & Pick<WallTime, 'year' | 'month' | 'day'>): number =>
  Date.UTC(w.year, w.month, w.day, w.hour ?? 0, w.minute ?? 0, w.second ?? 0, w.millisecond ?? 0)

/** Wall-clock components of `ms` in an IANA timezone. */
export function intlToWall(ms: number, timeZone: string): WallTime {
  const parts: Record<string, number> = {}
  for (const part of getFormatter(timeZone).formatToParts(new Date(ms))) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  }
  return {
    year: parts.year!,
    month: parts.month! - 1,
    day: parts.day!,
    hour: parts.hour === 24 ? 0 : parts.hour!,
    minute: parts.minute!,
    second: parts.second!,
    millisecond: ((ms % 1000) + 1000) % 1000,
  }
}

export function intlOffsetAt(ms: number, timeZone: string): number {
  return Math.round((wallUtc(intlToWall(ms, timeZone)) - ms) / 60_000)
}

/**
 * Instant for a wall-clock time. Ambiguous times (DST fall-back) resolve to the
 * earlier instant; non-existent times (spring-forward gap) move forward
 * (02:30 → 03:30).
 */
export function intlFromWall(wall: WallTime, timeZone: string): number {
  const asUtc = wallUtc(wall)
  const before = intlOffsetAt(asUtc - 86_400_000, timeZone)
  const after = intlOffsetAt(asUtc + 86_400_000, timeZone)
  for (const offset of before === after ? [before] : [before, after]) {
    const instant = asUtc - offset * 60_000
    if (intlOffsetAt(instant, timeZone) === offset) return instant
  }
  return asUtc - before * 60_000
}

const localZone: Zone = {
  name: 'local',
  toWall(ms) {
    const d = new Date(ms)
    return {
      year: d.getFullYear(),
      month: d.getMonth(),
      day: d.getDate(),
      hour: d.getHours(),
      minute: d.getMinutes(),
      second: d.getSeconds(),
      millisecond: d.getMilliseconds(),
    }
  },
  fromWall(w) {
    const d = new Date(w.year, w.month, w.day, w.hour, w.minute, w.second, w.millisecond)
    // Years 0-99 are mapped to 1900+ by the Date constructor.
    if (w.year < 100) d.setFullYear(w.year)
    return d.getTime()
  },
  offsetAt(ms) {
    return -new Date(ms).getTimezoneOffset()
  },
}

const utcZone: Zone = {
  name: 'UTC',
  toWall(ms) {
    const d = new Date(ms)
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth(),
      day: d.getUTCDate(),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
      second: d.getUTCSeconds(),
      millisecond: d.getUTCMilliseconds(),
    }
  },
  fromWall: (w) => wallUtc(w),
  offsetAt: () => 0,
}

const zoneCache = new Map<string, Zone>()

/** Create (or reuse) a zone. Unknown IANA names fall back to `local` with a warning. */
export function createZone(name: string | undefined): Zone {
  if (!name || name === 'local') return localZone
  if (name.toUpperCase() === 'UTC' || name === 'Etc/UTC') return utcZone
  const cached = zoneCache.get(name)
  if (cached) return cached
  try {
    getFormatter(name)
  } catch {
    console.warn(`[vue-scheduler] Unsupported timezone "${name}"; using the local timezone.`)
    return localZone
  }
  const zone: Zone = {
    name,
    toWall: (ms) => intlToWall(ms, name),
    fromWall: (w) => intlFromWall(w, name),
    offsetAt: (ms) => intlOffsetAt(ms, name),
  }
  zoneCache.set(name, zone)
  return zone
}
