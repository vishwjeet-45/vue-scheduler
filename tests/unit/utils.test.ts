import { describe, expect, it } from 'vitest'
import {
  cloneEvent,
  duplicateEvent,
  getEventField,
  getEventResourceIds,
  mergeEvent,
  readableTextColor,
  removeById,
  replaceById,
} from '../../src/utils/event'
import {
  findDuplicateIds,
  validateConfig,
  validateEvent,
  validateEventDraft,
} from '../../src/utils/validation'
import { deepMerge, debounce, toCssLength } from '../../src/utils/helpers'
import { addMinutesToInputValue, isDateOnly, parseIso, toInputValue } from '../../src/utils/date'
import { createDefaultConfig } from '../../src/core/defaults'
import type { SchedulerEvent, SchedulerViewName } from '../../src/index'
import { VIEW_DEFINITIONS, resolveViewName } from '../../src/engine/views'

const ev: SchedulerEvent = {
  id: '1',
  title: 'A',
  start: '2026-12-21T09:00:00',
  extendedProps: { deep: { x: 1 }, tags: ['a'] },
}

describe('event utils', () => {
  it('clones deeply and merges without losing extendedProps', () => {
    const c = cloneEvent(ev)
    c.extendedProps!.added = 1
    expect(ev.extendedProps).not.toHaveProperty('added')
    expect(c.extendedProps).not.toBe(ev.extendedProps)
    const m = mergeEvent(ev, { title: 'B', extendedProps: { added: true } })
    expect(m.title).toBe('B')
    expect(m.extendedProps).toEqual({ deep: { x: 1 }, tags: ['a'], added: true })
  })
  it('duplicates with a new id', () => {
    const d = duplicateEvent(ev, 'copy')
    expect(d.id).toBe('copy')
    expect(d.extendedProps).toEqual(ev.extendedProps)
  })
  it('reads dotted fields and resource ids', () => {
    expect(getEventField(ev, 'extendedProps.deep.x')).toBe(1)
    expect(getEventField(ev, 'deep.x')).toBe(1)
    expect(getEventResourceIds({ resourceId: 'a', resourceIds: ['b', 'a'] }).sort()).toEqual([
      'a',
      'b',
    ])
  })
  it('list helpers are immutable', () => {
    const list = [ev]
    expect(replaceById(list, { ...ev, title: 'Z' })[0]!.title).toBe('Z')
    expect(removeById(list, '1')).toEqual([])
    expect(list).toHaveLength(1)
  })
  it('picks readable text colours', () => {
    expect(readableTextColor('#ffffff')).toBe('#111827')
    expect(readableTextColor('#1e3a8a')).toBe('#ffffff')
  })
})

describe('validation', () => {
  it('validates events', () => {
    expect(validateEvent({ id: '1', title: 'x', start: '2026-01-01' })).toEqual([])
    expect(validateEvent({ title: 'x' }).length).toBeGreaterThan(0)
    expect(
      validateEvent({ id: '1', title: 'x', start: '2026-01-02', end: '2026-01-01' }).length,
    ).toBeGreaterThan(0)
    expect(findDuplicateIds([{ id: 'a' }, { id: 'b' }, { id: 'a' }])).toEqual(['a'])
  })
  it('validates drafts with labels', () => {
    const cfg = createDefaultConfig()
    const errors = validateEventDraft(
      { title: '', start: '2026-01-01T10:00', end: '2026-01-01T09:00' },
      cfg.eventForm,
      {
        required: 'Required',
        endBeforeStart: 'End before start',
        invalidDate: 'Invalid',
      },
    )
    expect(Object.keys(errors)).toEqual(expect.arrayContaining(['title', 'end']))
  })
  it('validates config views and timezone', () => {
    const cfg = createDefaultConfig()
    const all = new Set(Object.keys(VIEW_DEFINITIONS))
    expect(validateConfig(cfg, { availableViews: all, timezone: 'UTC' })).toEqual([])
    const bad = validateConfig(
      {
        ...cfg,
        views: ['month', 'bogus' as SchedulerViewName],
        defaultView: 'nope' as SchedulerViewName,
      },
      { availableViews: all, timezone: 'Mars/Base' },
    )
    expect(bad.map((i) => i.path)).toEqual(
      expect.arrayContaining(['views', 'defaultView', 'timezone']),
    )
  })
  it('resolves view aliases', () => {
    expect(resolveViewName('dayGridMonth')).toBe('month')
    expect(resolveViewName('timeGridWeek')).toBe('week')
    expect(resolveViewName('resourceTimelineDay')).toBe('timelineDay')
    expect(resolveViewName('bogus')).toBeNull()
  })
})

describe('helpers', () => {
  it('deepMerge merges plain objects and replaces arrays', () => {
    const r = deepMerge({ a: { b: 1, c: [1, 2] }, d: 1 }, { a: { c: [3] } }, undefined, { d: 2 })
    expect(r).toEqual({ a: { b: 1, c: [3] }, d: 2 })
  })
  it('toCssLength', () => {
    expect(toCssLength(10)).toBe('10px')
    expect(toCssLength('2rem')).toBe('2rem')
    expect(toCssLength(undefined)).toBeUndefined()
  })
  it('debounce coalesces calls', async () => {
    let n = 0
    const d = debounce(() => n++, 10)
    d()
    d()
    d()
    await new Promise((r) => setTimeout(r, 30))
    expect(n).toBe(1)
  })
  it('date helpers', () => {
    expect(isDateOnly('2026-12-24')).toBe(true)
    expect(isDateOnly('2026-12-24T00:00')).toBe(false)
    expect(parseIso('2026-12-24T09:15:00+05:30')).toMatchObject({
      year: 2026,
      hour: 9,
      minute: 15,
      offset: 330,
    })
    expect(toInputValue('2026-12-24T09:15:00', false)).toBe('2026-12-24T09:15')
    expect(toInputValue('2026-12-24T09:15:00', true)).toBe('2026-12-24')
    expect(addMinutesToInputValue('2026-12-24T23:30', 60)).toBe('2026-12-25T00:30')
  })
})
