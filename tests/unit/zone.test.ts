import { describe, expect, it } from 'vitest'
import { createZone, intlFromWall, intlOffsetAt } from '../../src/engine/zone'
import {
  dayFromYmd,
  dayToString,
  dowOf,
  instantOf,
  isoWeek,
  startOfWeek,
  wallPointOf,
  ymdFromDay,
  addMonths,
  dayFromString,
  parseTimeOfDay,
} from '../../src/engine/days'

const wall = (year: number, month: number, day: number, hour = 0, minute = 0) => ({
  year,
  month,
  day,
  hour,
  minute,
  second: 0,
  millisecond: 0,
})

describe('zone', () => {
  it('UTC round-trips', () => {
    const z = createZone('UTC')
    const ms = Date.UTC(2026, 5, 1, 12, 30)
    expect(z.toWall(ms)).toMatchObject({ year: 2026, month: 5, day: 1, hour: 12, minute: 30 })
    expect(z.fromWall(wall(2026, 5, 1, 12, 30))).toBe(ms)
    expect(z.offsetAt(ms)).toBe(0)
  })

  it('IANA zone converts wall time to instant (Sydney, AEST +10 in June)', () => {
    const ms = intlFromWall(wall(2026, 5, 1, 9, 0), 'Australia/Sydney')
    expect(ms).toBe(Date.UTC(2026, 4, 31, 23, 0))
    expect(intlOffsetAt(ms, 'Australia/Sydney')).toBe(600)
  })

  it('uses daylight time in summer (Sydney AEDT +11 in December)', () => {
    expect(intlOffsetAt(Date.UTC(2026, 11, 24, 0, 0), 'Australia/Sydney')).toBe(660)
  })

  it('half-hour offsets (Kolkata +5:30)', () => {
    expect(intlOffsetAt(Date.UTC(2026, 0, 1), 'Asia/Kolkata')).toBe(330)
  })

  it('spring-forward gap moves forward (New York 2026-03-08 02:30 does not exist)', () => {
    const ms = intlFromWall(wall(2026, 2, 8, 2, 30), 'America/New_York')
    const back = createZone('America/New_York').toWall(ms)
    expect(back.hour).toBe(3)
    expect(back.minute).toBe(30)
  })

  it('fall-back ambiguity resolves to the earlier instant (New York 2026-11-01 01:30)', () => {
    const ms = intlFromWall(wall(2026, 10, 1, 1, 30), 'America/New_York')
    // Earlier instant = EDT (-4h) → 05:30 UTC
    expect(ms).toBe(Date.UTC(2026, 10, 1, 5, 30))
  })

  it('unknown zones fall back to local with a warning', () => {
    const original = console.warn
    let warned = false
    console.warn = () => (warned = true)
    expect(createZone('Not/AZone').name).toBe('local')
    console.warn = original
    expect(warned).toBe(true)
  })
})

describe('day numbers', () => {
  it('round-trips dates and weekdays', () => {
    const d = dayFromYmd(2026, 11, 24)
    expect(dayToString(d)).toBe('2026-12-24')
    expect(ymdFromDay(d)).toMatchObject({ year: 2026, month: 11, day: 24 })
    expect(dowOf(d)).toBe(4) // Thursday
    expect(dayFromString('2026-12-24')).toBe(d)
    expect(dayFromString('nope')).toBeNull()
  })
  it('computes week starts for any first day', () => {
    const thu = dayFromYmd(2026, 11, 24)
    expect(dayToString(startOfWeek(thu, 0))).toBe('2026-12-20')
    expect(dayToString(startOfWeek(thu, 1))).toBe('2026-12-21')
    expect(dayToString(startOfWeek(thu, 6))).toBe('2026-12-19')
  })
  it('adds months clamping to month end', () => {
    expect(dayToString(addMonths(dayFromYmd(2026, 0, 31), 1))).toBe('2026-02-28')
  })
  it('ISO week numbers', () => {
    expect(isoWeek(dayFromYmd(2026, 11, 24))).toBe(52)
    expect(isoWeek(dayFromYmd(2027, 0, 1))).toBe(53)
    expect(isoWeek(dayFromYmd(2026, 0, 1))).toBe(1)
  })
  it('parses time of day', () => {
    expect(parseTimeOfDay('08:30')).toBe(510)
    expect(parseTimeOfDay('24:00:00')).toBe(1440)
    expect(parseTimeOfDay('x')).toBeNull()
  })
  it('wall points are zone-aware', () => {
    const z = createZone('Asia/Kolkata')
    const ms = Date.UTC(2026, 11, 24, 20, 0) // 01:30 next day in Kolkata
    expect(wallPointOf(ms, z)).toEqual({ day: dayFromYmd(2026, 11, 25), minute: 90 })
    expect(instantOf({ day: dayFromYmd(2026, 11, 25), minute: 90 }, z)).toBe(ms)
  })
})
