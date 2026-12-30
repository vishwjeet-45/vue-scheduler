import { describe, expect, it } from 'vitest'
import { movesIntoPast, planResourceDelete, startsInPast } from '../../src/engine/past'
import { createZone } from '../../src/engine/zone'
import type { SchedulerEvent } from '../../src/types/events'

const o = { zone: createZone('Australia/Sydney'), defaultTimedMinutes: 60 }
// Wednesday 30 December 2026, 18:30 in Sydney.
const now = Date.parse('2026-12-30T18:30:00+11:00')
const ev = (patch: Partial<SchedulerEvent>): SchedulerEvent => ({
  id: 'e',
  title: 'Shift',
  start: '2026-12-30T19:00:00',
  resourceId: 'w1',
  ...patch,
})
const series = (daysOfWeek: number[], startRecur: string, startTime = '17:00') =>
  ev({
    start: startRecur,
    recurrence: { daysOfWeek, startRecur, startTime, endTime: '19:00' },
  })

describe('startsInPast', () => {
  it('compares wall-clock times in the calendar timezone', () => {
    expect(startsInPast(ev({}), now, o)).toBe(false)
    // Still "ahead" in UTC, already over in Sydney.
    expect(startsInPast(ev({ start: '2026-12-30T09:00:00' }), now, o)).toBe(true)
    expect(startsInPast(ev({ start: '2026-12-29' }), now, o)).toBe(true)
    expect(startsInPast(ev({ start: '2026-12-30' }), now, o)).toBe(false)
  })
  it('uses the first occurrence of a series', () => {
    // Mondays from today: the first one is 4 January.
    expect(startsInPast(series([1], '2026-12-30'), now, o)).toBe(false)
    // Wednesdays 17:00 from today: today's is over.
    expect(startsInPast(series([3], '2026-12-30'), now, o)).toBe(true)
  })
})

describe('movesIntoPast', () => {
  const past = ev({ start: '2026-12-28T09:00:00', end: '2026-12-28T10:00:00' })
  it('lets past events be edited but not moved to another past time', () => {
    expect(movesIntoPast({ ...past, title: 'x', resourceId: 'w2' }, past, now, o)).toBe(false)
    expect(movesIntoPast({ ...past, start: '2026-12-29T09:00:00' }, past, now, o)).toBe(true)
    expect(movesIntoPast({ ...past, start: '2027-01-02T09:00:00' }, past, now, o)).toBe(false)
  })
  it('lets a running series be edited but not extended backwards', () => {
    const running = series([1], '2026-12-07')
    expect(movesIntoPast(series([1], '2026-12-07', '18:00'), running, now, o)).toBe(false)
    expect(movesIntoPast(series([1], '2026-11-30'), running, now, o)).toBe(true)
  })
})

describe('planResourceDelete', () => {
  const past = ev({ id: 'past', start: '2026-12-28T09:00:00' })
  const next = ev({ id: 'next' })
  const locked = ev({ id: 'locked' })
  const other = ev({ id: 'other', resourceId: 'w2' })
  const shared = ev({ id: 'shared', resourceId: undefined, resourceIds: ['w1', 'w2'] })
  const leave = ev({ id: 'leave', display: 'background' })
  const list = [past, next, locked, other, shared, leave]
  const can = (e: SchedulerEvent) => e.id !== 'locked'
  const ids = (l: SchedulerEvent[]) => l.map((e) => e.id)

  it('deletes upcoming events only, keeping locked, shared and background ones', () => {
    const plan = planResourceDelete(list, 'w1', 'upcoming', now, can, o)
    expect(ids(plan.remove)).toEqual(['next'])
    expect(ids(plan.skipped)).toEqual(['locked'])
    expect(plan.update).toHaveLength(1)
    expect(plan.update[0]!.next).toMatchObject({ id: 'shared', resourceIds: ['w2'] })
  })
  it('includes past events with scope "all"', () => {
    expect(ids(planResourceDelete(list, 'w1', 'all', now, can, o).remove)).toEqual(['past', 'next'])
  })
  it('ends a running series instead of deleting its past', () => {
    const plan = (e: SchedulerEvent) => planResourceDelete([e], 'w1', 'upcoming', now, can, o)
    expect(plan(series([1], '2026-12-07')).update[0]!.next.recurrence!.endRecur).toBe('2026-12-30')
    // Today's occurrence has started, so it is kept.
    expect(plan(series([3], '2026-12-02')).update[0]!.next.recurrence!.endRecur).toBe('2026-12-31')
    // Starts in the future: nothing to keep.
    expect(plan(series([1], '2027-02-01')).remove).toHaveLength(1)
    const over = series([1], '2026-12-07')
    over.recurrence!.endRecur = '2026-12-20'
    expect(plan(over)).toEqual({ remove: [], update: [], skipped: [] })
  })
})
