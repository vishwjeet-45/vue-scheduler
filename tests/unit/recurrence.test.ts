import { describe, expect, it } from 'vitest'
import { withinBusinessHours } from '../../src/engine/hours'
import { expandRecurrence, normalizeSingle } from '../../src/engine/normalize'
import { firstInstance } from '../../src/engine/past'
import { dayFromString } from '../../src/engine/days'
import { createZone } from '../../src/engine/zone'
import type { SchedulerEvent, SchedulerRecurrence } from '../../src/types/events'

const o = { zone: createZone('Australia/Sydney'), defaultTimedMinutes: 60 }
const dates = (r: SchedulerRecurrence, from: string, to: string) =>
  expandRecurrence(
    { id: 'e', title: '', start: r.startRecur!, recurrence: { startTime: '09:00', ...r } },
    dayFromString(from)!,
    dayFromString(to)!,
    o,
  ).map((i) => i.key.slice(2))

describe('repeat rules', () => {
  it('repeats daily and every third day', () => {
    const r = { frequency: 'daily', startRecur: '2027-01-04' } as const
    expect(dates(r, '2027-01-01', '2027-01-07')).toEqual(['2027-01-04', '2027-01-05', '2027-01-06'])
    expect(dates({ ...r, interval: 3 }, '2027-01-09', '2027-01-15')).toEqual([
      '2027-01-10',
      '2027-01-13',
    ])
  })
  it('repeats every second week on several days', () => {
    const r = { interval: 2, daysOfWeek: [1, 5], startRecur: '2027-01-04' }
    expect(dates(r, '2027-01-01', '2027-02-01')).toEqual([
      '2027-01-04',
      '2027-01-08',
      '2027-01-18',
      '2027-01-22',
    ])
  })
  it('repeats monthly, on the last day of shorter months', () => {
    const r = { frequency: 'monthly', startRecur: '2027-01-31' } as const
    expect(dates(r, '2027-01-01', '2027-05-01')).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ])
    expect(dates({ ...r, interval: 3 }, '2027-02-02', '2027-08-01')).toEqual([
      '2027-04-30',
      '2027-07-31',
    ])
  })
  it('skips cancelled dates and keeps old weekly rules working', () => {
    const r = { daysOfWeek: [1], startRecur: '2027-01-04', exdates: ['2027-01-11'] }
    expect(dates(r, '2027-01-01', '2027-01-20')).toEqual(['2027-01-04', '2027-01-18'])
  })
  it('finds the first occurrence after many cancelled ones', () => {
    const exdates = ['2027-01-04', '2027-02-04', '2027-03-04', '2027-04-04']
    const event: SchedulerEvent = {
      id: 'e',
      title: '',
      start: '2027-01-04',
      recurrence: { frequency: 'monthly', startRecur: '2027-01-04', startTime: '09:00', exdates },
    }
    expect(firstInstance(event, o)!.key).toBe('e@2027-05-04')
  })
})

describe('withinBusinessHours', () => {
  const inst = (start: string, end?: string) =>
    normalizeSingle({ id: 'e', title: '', start, end }, o)!
  const hours = [
    { daysOfWeek: [1], startTime: '09:00', endTime: '12:00' },
    { daysOfWeek: [1], startTime: '12:00', endTime: '17:00' },
  ]
  it('accepts events inside, including across touching blocks', () => {
    expect(withinBusinessHours(inst('2027-01-04T09:00', '2027-01-04T17:00'), hours)).toBe(true)
    expect(withinBusinessHours(inst('2027-01-04T08:30', '2027-01-04T10:00'), hours)).toBe(false)
    expect(withinBusinessHours(inst('2027-01-04T16:00', '2027-01-04T17:30'), hours)).toBe(false)
    expect(withinBusinessHours(inst('2027-01-05T10:00', '2027-01-05T11:00'), hours)).toBe(false)
    expect(withinBusinessHours(inst('2027-01-04'), hours)).toBe(true)
    expect(withinBusinessHours(inst('2027-01-05'), hours)).toBe(false)
    expect(withinBusinessHours(inst('2027-01-05T03:00'), undefined)).toBe(true)
  })
  it('handles nights', () => {
    const always = { daysOfWeek: [1, 2], startTime: '00:00', endTime: '24:00' }
    expect(withinBusinessHours(inst('2027-01-04T22:00', '2027-01-05T06:00'), always)).toBe(true)
    expect(withinBusinessHours(inst('2027-01-05T22:00', '2027-01-06T06:00'), always)).toBe(false)
    expect(withinBusinessHours(inst('2027-01-05T22:00', '2027-01-06T00:00'), always)).toBe(true)
  })
})
