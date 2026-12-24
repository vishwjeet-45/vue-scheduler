import { findOverlap } from '../../src/engine/overlap'
import { describe, expect, it } from 'vitest'
import {
  groupByDay,
  layoutDayRow,
  layoutTimeColumn,
  layoutTimelineRow,
} from '../../src/engine/layout'
import { normalizeSingle } from '../../src/engine/normalize'
import { createZone } from '../../src/engine/zone'
import { dayFromYmd } from '../../src/engine/days'
import type { SchedulerEvent } from '../../src/types/events'

const o = { zone: createZone('UTC'), defaultTimedMinutes: 60 }
const inst = (e: Partial<SchedulerEvent> & { id: string; start: string }) =>
  normalizeSingle({ title: e.id, ...e }, o)!
const D = dayFromYmd(2026, 11, 21) // Monday
const week = Array.from({ length: 7 }, (_, i) => D + i)

describe('layoutDayRow', () => {
  it('stacks overlapping multi-day segments into levels', () => {
    const r = layoutDayRow(
      [
        inst({ id: 'a', start: '2026-12-21', end: '2026-12-24' }),
        inst({ id: 'b', start: '2026-12-22' }),
        inst({ id: 'c', start: '2026-12-25' }),
      ],
      week,
      false,
    )
    const by = Object.fromEntries(r.segments.map((s) => [s.key, s]))
    expect(by.a).toMatchObject({ startCol: 0, endCol: 2, level: 0, isStart: true, isEnd: true })
    expect(by.b!.level).toBe(1)
    expect(by.c!.level).toBe(0)
  })

  it('clips segments at the row edges', () => {
    const r = layoutDayRow([inst({ id: 'a', start: '2026-12-18', end: '2026-12-23' })], week, false)
    expect(r.segments[0]).toMatchObject({ startCol: 0, endCol: 1, isStart: false, isEnd: true })
  })

  it('reports hidden counts above the level limit', () => {
    const many = Array.from({ length: 5 }, (_, i) =>
      inst({ id: `e${i}`, start: `2026-12-21T0${i + 1}:00:00` }),
    )
    const r = layoutDayRow(many, week, 2)
    expect(r.segments.filter((s) => s.startCol === 0)).toHaveLength(2)
    expect(r.hiddenCount[0]).toBe(3)
    expect(r.byColumn[0]).toHaveLength(5)
  })
})

describe('layoutTimeColumn', () => {
  it('packs overlaps side by side and expands into free columns', () => {
    const segs = layoutTimeColumn(
      [
        inst({ id: 'long', start: '2026-12-21T09:00:00', end: '2026-12-21T12:00:00' }),
        inst({ id: 'a', start: '2026-12-21T09:30:00', end: '2026-12-21T10:00:00' }),
        inst({ id: 'b', start: '2026-12-21T10:30:00', end: '2026-12-21T11:00:00' }),
        inst({ id: 'c', start: '2026-12-21T09:45:00', end: '2026-12-21T10:15:00' }),
        inst({ id: 'alone', start: '2026-12-21T14:00:00', end: '2026-12-21T15:00:00' }),
      ],
      D,
      0,
      1440,
    )
    const by = Object.fromEntries(segs.map((s) => [s.key, s]))
    expect(by.long).toMatchObject({ col: 0, cols: 3, span: 1 })
    expect(by.a).toMatchObject({ col: 1, cols: 3 })
    expect(by.c).toMatchObject({ col: 2, cols: 3 })
    // b reuses column 1 and can expand into column 2 (c has ended).
    expect(by.b).toMatchObject({ col: 1, span: 2 })
    expect(by.alone).toMatchObject({ col: 0, cols: 1, span: 1 })
  })

  it('splits overnight events across days and clips to the visible window', () => {
    const night = inst({ id: 'n', start: '2026-12-21T22:00:00', end: '2026-12-22T06:00:00' })
    const mon = layoutTimeColumn([night], D, 0, 1440)[0]!
    const tue = layoutTimeColumn([night], D + 1, 360, 1440)
    expect(mon).toMatchObject({ startMinute: 1320, endMinute: 1440, isStart: true, isEnd: false })
    expect(tue).toHaveLength(0) // ends exactly at the window start
    const tue2 = layoutTimeColumn([night], D + 1, 0, 1440)[0]!
    expect(tue2).toMatchObject({ startMinute: 0, endMinute: 360, isStart: false, isEnd: true })
  })

  it('ignores all-day events', () => {
    expect(layoutTimeColumn([inst({ id: 'x', start: '2026-12-21' })], D, 0, 1440)).toHaveLength(0)
  })
})

describe('layoutTimelineRow', () => {
  it('assigns lanes and fractional positions', () => {
    const axis = { startDay: D, days: 1, minMinute: 0, maxMinute: 1440 }
    const r = layoutTimelineRow(
      [
        inst({ id: 'a', start: '2026-12-21T06:00:00', end: '2026-12-21T12:00:00' }),
        inst({ id: 'b', start: '2026-12-21T09:00:00', end: '2026-12-21T10:00:00' }),
      ],
      axis,
    )
    expect(r.lanes).toBe(2)
    expect(r.segments[0]).toMatchObject({ key: 'a', lane: 0, left: 0.25, width: 0.25 })
    expect(r.segments[1]!.lane).toBe(1)
  })
})

describe('groupByDay', () => {
  it('lists multi-day events on every day they cover', () => {
    const g = groupByDay(
      [
        inst({ id: 'm', start: '2026-12-21', end: '2026-12-23' }),
        inst({ id: 't', start: '2026-12-22T09:00:00' }),
      ],
      D,
      D + 7,
    )
    expect(g.map((x) => x.instances.map((i) => i.key))).toEqual([['m'], ['m', 't']])
  })
})

describe('findOverlap', () => {
  const a = inst({
    id: 'a',
    start: '2026-12-21T09:00:00',
    end: '2026-12-21T10:00:00',
    resourceId: 'r1',
  })
  const b = inst({
    id: 'b',
    start: '2026-12-21T09:30:00',
    end: '2026-12-21T11:00:00',
    resourceId: 'r1',
  })
  const c = inst({
    id: 'c',
    start: '2026-12-21T09:30:00',
    end: '2026-12-21T11:00:00',
    resourceId: 'r2',
  })
  const touching = inst({
    id: 't',
    start: '2026-12-21T10:00:00',
    end: '2026-12-21T11:00:00',
    resourceId: 'r1',
  })

  it('only blocks when overlap is disallowed', () => {
    expect(findOverlap(a, [b], { preventAll: false })).toBeNull()
    expect(findOverlap(a, [b], { preventAll: true })?.key).toBe('b')
    expect(
      findOverlap({ ...a, event: { ...a.event, overlap: false } }, [b], { preventAll: false })?.key,
    ).toBe('b')
    expect(
      findOverlap(a, [{ ...b, event: { ...b.event, overlap: false } }], { preventAll: false })?.key,
    ).toBe('b')
  })
  it('ignores other resources, touching ranges and itself', () => {
    expect(findOverlap(a, [c, touching, a], { preventAll: true })).toBeNull()
  })
  it('background events block only with overlap:false', () => {
    const bg = { ...b, event: { ...b.event, display: 'background' as const } }
    expect(findOverlap(a, [bg], { preventAll: true })).toBeNull()
    expect(
      findOverlap(a, [{ ...bg, event: { ...bg.event, overlap: false } }], { preventAll: false }),
    ).not.toBeNull()
  })
})
