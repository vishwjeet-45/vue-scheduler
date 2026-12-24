import { describe, expect, it } from 'vitest'
import { moveEvent, resizeEvent } from '../../src/engine/mutations'
import { normalizeSingle } from '../../src/engine/normalize'
import { createZone } from '../../src/engine/zone'
import { dayFromYmd } from '../../src/engine/days'
import type { SchedulerEvent } from '../../src/types/events'

const zone = createZone('UTC')
const o = { zone, defaultTimedMinutes: 60 }
const base: SchedulerEvent = {
  id: '1',
  title: 'Shift',
  start: '2026-12-21T09:00:00',
  end: '2026-12-21T10:30:00',
  status: 'pending',
  extendedProps: { clientId: 'c-1', nested: { a: 1 } },
}

describe('moveEvent', () => {
  it('shifts timed events preserving duration, date style and metadata', () => {
    const next = moveEvent(
      base,
      normalizeSingle(base, o)!,
      { days: 1, minutes: 30 },
      { kind: 'delta' },
      o,
    )
    expect(next.start).toBe('2026-12-22T09:30:00')
    expect(next.end).toBe('2026-12-22T11:00:00')
    expect(next.extendedProps).toEqual(base.extendedProps)
    expect(next.status).toBe('pending')
    expect(base.start).toBe('2026-12-21T09:00:00') // immutable
  })

  it('keeps offset and UTC styles', () => {
    const offset = { ...base, start: '2026-12-21T09:00:00+05:30', end: '2026-12-21T10:00:00+05:30' }
    const z = createZone('Asia/Kolkata')
    const moved = moveEvent(
      offset,
      normalizeSingle(offset, { zone: z, defaultTimedMinutes: 60 })!,
      { days: 0, minutes: 60 },
      { kind: 'delta' },
      { zone: z, defaultTimedMinutes: 60 },
    )
    expect(moved.start).toBe('2026-12-21T10:00:00+05:30')
    const utc = { ...base, start: '2026-12-21T09:00:00Z', end: '2026-12-21T10:00:00Z' }
    const movedUtc = moveEvent(
      utc,
      normalizeSingle(utc, o)!,
      { days: 0, minutes: 15 },
      { kind: 'delta' },
      o,
    )
    expect(movedUtc.start).toBe('2026-12-21T09:15:00Z')
  })

  it('keeps 09:00 wall time across DST in an IANA zone', () => {
    const z = createZone('America/New_York')
    const ev = { id: 'd', title: '', start: '2026-03-07T09:00:00', end: '2026-03-07T10:00:00' }
    const moved = moveEvent(
      ev,
      normalizeSingle(ev, { zone: z, defaultTimedMinutes: 60 })!,
      { days: 1, minutes: 0 },
      { kind: 'delta' },
      { zone: z, defaultTimedMinutes: 60 },
    )
    expect(moved.start).toBe('2026-03-08T09:00:00')
  })

  it('converts timed → all-day and all-day → timed', () => {
    const toAllDay = moveEvent(
      base,
      normalizeSingle(base, o)!,
      { days: 0, minutes: 0 },
      { kind: 'allDay', day: dayFromYmd(2026, 11, 23) },
      o,
    )
    expect(toAllDay).toMatchObject({ start: '2026-12-23', end: null, allDay: true })
    const allDay = { id: 'a', title: '', start: '2026-12-23', allDay: true }
    const toTimed = moveEvent(
      allDay,
      normalizeSingle(allDay, o)!,
      { days: 0, minutes: 0 },
      { kind: 'timed', point: { day: dayFromYmd(2026, 11, 23), minute: 600 } },
      o,
    )
    expect(toTimed).toMatchObject({
      start: '2026-12-23T10:00:00',
      end: '2026-12-23T11:00:00',
      allDay: false,
    })
  })

  it('moves multi-day all-day events keeping their span', () => {
    const ev = { id: 'm', title: '', start: '2026-12-21', end: '2026-12-24' }
    const moved = moveEvent(
      ev,
      normalizeSingle(ev, o)!,
      { days: 2, minutes: 0 },
      { kind: 'delta' },
      o,
    )
    expect(moved).toMatchObject({ start: '2026-12-23', end: '2026-12-26' })
  })
})

describe('resizeEvent', () => {
  it('extends the end and enforces a minimum duration', () => {
    const inst = normalizeSingle(base, o)!
    expect(resizeEvent(base, inst, { days: 0, minutes: 30 }, { ...o, minMinutes: 15 }).end).toBe(
      '2026-12-21T11:00:00',
    )
    expect(resizeEvent(base, inst, { days: 0, minutes: -600 }, { ...o, minMinutes: 15 }).end).toBe(
      '2026-12-21T09:15:00',
    )
    expect(
      resizeEvent(base, inst, { days: 0, minutes: 30 }, { ...o, minMinutes: 15 }).extendedProps,
    ).toEqual(base.extendedProps)
  })
  it('resizes all-day events by days, never below one day', () => {
    const ev = { id: 'a', title: '', start: '2026-12-21', end: '2026-12-23' }
    const inst = normalizeSingle(ev, o)!
    expect(resizeEvent(ev, inst, { days: 2, minutes: 0 }, { ...o, minMinutes: 15 }).end).toBe(
      '2026-12-25',
    )
    expect(resizeEvent(ev, inst, { days: -5, minutes: 0 }, { ...o, minMinutes: 15 }).end).toBe(
      '2026-12-22',
    )
  })
})
