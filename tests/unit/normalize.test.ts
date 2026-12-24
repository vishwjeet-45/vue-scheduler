import { describe, expect, it } from 'vitest'
import {
  createNormalizer,
  expandRecurrence,
  isAllDayEvent,
  normalizeSingle,
  parseInstant,
} from '../../src/engine/normalize'
import { createZone } from '../../src/engine/zone'
import { dayFromYmd, dayToString } from '../../src/engine/days'

const o = { zone: createZone('UTC'), defaultTimedMinutes: 60 }

describe('normalize', () => {
  it('detects all-day events', () => {
    expect(isAllDayEvent({ id: '1', title: '', start: '2026-12-24' })).toBe(true)
    expect(isAllDayEvent({ id: '1', title: '', start: '2026-12-24T09:00:00' })).toBe(false)
    expect(isAllDayEvent({ id: '1', title: '', start: '2026-12-24T09:00:00', allDay: true })).toBe(
      true,
    )
  })

  it('parses floating, offset and UTC strings', () => {
    expect(parseInstant('2026-12-24T09:00:00', o.zone)).toBe(Date.UTC(2026, 11, 24, 9))
    expect(parseInstant('2026-12-24T09:00:00+05:30', o.zone)).toBe(Date.UTC(2026, 11, 24, 3, 30))
    expect(parseInstant('2026-12-24T09:00:00Z', createZone('Asia/Kolkata'))).toBe(
      Date.UTC(2026, 11, 24, 9),
    )
    expect(parseInstant('garbage', o.zone)).toBeNull()
  })

  it('interprets floating times in the calendar zone', () => {
    expect(parseInstant('2026-12-24T09:00:00', createZone('Australia/Sydney'))).toBe(
      Date.UTC(2026, 11, 23, 22),
    )
  })

  it('defaults missing ends and exclusive all-day ends', () => {
    const timed = normalizeSingle({ id: 't', title: '', start: '2026-12-24T09:00:00' }, o)!
    expect(timed.end - timed.start).toBe(3_600_000)
    const allDay = normalizeSingle({ id: 'a', title: '', start: '2026-12-24' }, o)!
    expect(allDay.endDay - allDay.startDay).toBe(1)
    const multi = normalizeSingle(
      { id: 'm', title: '', start: '2026-12-24', end: '2026-12-27' },
      o,
    )!
    expect(multi.endDay - multi.startDay).toBe(3)
  })

  it('expands weekly recurrences with stable keys and overnight ends', () => {
    const ev = {
      id: 'gym',
      title: 'Gym',
      start: '2026-12-01',
      recurrence: { daysOfWeek: [1, 3], startTime: '22:00', endTime: '01:00' },
    }
    const list = expandRecurrence(ev, dayFromYmd(2026, 11, 21), dayFromYmd(2026, 11, 28), o)
    expect(list.map((i) => i.key)).toEqual(['gym@2026-12-21', 'gym@2026-12-23'])
    expect(list[0]!.end - list[0]!.start).toBe(3 * 3_600_000)
    expect(list.every((i) => i.recurring)).toBe(true)
  })

  it('honours startRecur/endRecur', () => {
    const ev = {
      id: 'r',
      title: '',
      start: '2026-12-01',
      recurrence: {
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        startRecur: '2026-12-22',
        endRecur: '2026-12-24',
      },
    }
    const list = expandRecurrence(ev, dayFromYmd(2026, 11, 20), dayFromYmd(2026, 11, 27), o)
    expect(list.map((i) => dayToString(i.startDay))).toEqual(['2026-12-22', '2026-12-23'])
  })

  it('normalizer filters by range and memoises per event object', () => {
    const n = createNormalizer()
    const inRange = { id: 'a', title: '', start: '2026-12-24T09:00:00' }
    const outside = { id: 'b', title: '', start: '2027-01-24T09:00:00' }
    const hidden = { id: 'c', title: '', start: '2026-12-24T09:00:00', display: 'none' as const }
    const first = n.normalize(
      [inRange, outside, hidden],
      dayFromYmd(2026, 11, 20),
      dayFromYmd(2026, 11, 27),
      o,
    )
    expect(first.map((i) => i.key)).toEqual(['a'])
    const second = n.normalize([inRange], dayFromYmd(2026, 11, 20), dayFromYmd(2026, 11, 27), o)
    expect(second[0]).toBe(first[0])
  })
})
