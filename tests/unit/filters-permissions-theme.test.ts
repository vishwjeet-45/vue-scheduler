import { describe, expect, it } from 'vitest'
import { matchFilter, useSchedulerFilters } from '../../src/composables/useSchedulerFilters'
import { createPermissionChecker } from '../../src/composables/useSchedulerPermissions'
import { themeToStyle, themeVar } from '../../src/composables/useSchedulerTheme'
import { createDefaultConfig } from '../../src/core/defaults'
import { getLocale, interpolate, registerLocale, resolveMessages } from '../../src/locales'
import type { SchedulerEvent } from '../../src/types/events'
import type { SchedulerFilterDefinition } from '../../src/types/filters'

const events: SchedulerEvent[] = [
  {
    id: '1',
    title: 'Client visit',
    start: '2026-12-21T09:00:00',
    status: 'pending',
    category: 'visit',
    resourceId: 'w1',
    location: 'Room A',
    extendedProps: { priority: 'high' },
  },
  {
    id: '2',
    title: 'Stand-up',
    start: '2026-12-22T09:00:00',
    status: 'confirmed',
    categories: ['meeting', 'team'],
    resourceIds: ['w2', 'w3'],
  },
  { id: '3', title: 'Audit', start: '2026-12-28', status: 'cancelled', description: 'quarterly' },
]

describe('matchFilter', () => {
  it('select/multiselect/checkbox on fields', () => {
    const def: SchedulerFilterDefinition = { key: 'status', label: 'Status', type: 'multiselect' }
    expect(
      events.filter((e) => matchFilter(e, def, ['pending', 'cancelled'])).map((e) => e.id),
    ).toEqual(['1', '3'])
  })
  it('categories and resources', () => {
    expect(matchFilter(events[1]!, { key: 'category', label: '', type: 'select' }, 'team')).toBe(
      true,
    )
    expect(matchFilter(events[1]!, { key: 'resourceId', label: '', type: 'select' }, 'w3')).toBe(
      true,
    )
    expect(matchFilter(events[0]!, { key: 'resourceId', label: '', type: 'select' }, 'w3')).toBe(
      false,
    )
  })
  it('text, toggle and custom metadata', () => {
    expect(matchFilter(events[0]!, { key: 'location', label: '', type: 'text' }, 'room')).toBe(true)
    expect(
      matchFilter(
        events[0]!,
        { key: 'priority', field: 'extendedProps.priority', label: '', type: 'select' },
        'high',
      ),
    ).toBe(true)
  })
})

describe('useSchedulerFilters', () => {
  const defs: SchedulerFilterDefinition[] = [
    { key: 'status', label: 'Status', type: 'select' },
    {
      key: 'high',
      label: 'High',
      type: 'toggle',
      match: (e, v) => !v || e.extendedProps?.priority === 'high',
    },
    { key: 'server', label: 'Server', type: 'select', serverSide: true },
  ]
  const make = (serverSearch = false) =>
    useSchedulerFilters({
      definitions: () => defs,
      searchFields: () => ['title', 'description'],
      serverSearch: () => serverSearch,
    })

  it('applies search, filters, custom predicates and resource selection', () => {
    const f = make()
    expect(f.apply(events)).toHaveLength(3)
    f.search.value = 'QUARTER'
    expect(f.apply(events).map((e) => e.id)).toEqual(['3'])
    f.search.value = ''
    f.setFilter('status', 'confirmed')
    expect(f.apply(events).map((e) => e.id)).toEqual(['2'])
    f.clear()
    f.setFilter('high', true)
    expect(f.apply(events).map((e) => e.id)).toEqual(['1'])
    f.clear()
    f.selectedResourceIds.value = ['w2']
    expect(f.apply(events).map((e) => e.id)).toEqual(['2'])
  })

  it('collects server-side filters instead of applying them', () => {
    const f = make(true)
    f.setFilter('server', 'x')
    f.search.value = 'zzz'
    expect(f.apply(events)).toHaveLength(3)
    expect(f.serverFilters.value).toEqual({ server: 'x' })
  })
})

describe('permissions', () => {
  const cfg = createDefaultConfig()
  const make = (
    perm = {},
    resolver?: Parameters<typeof createPermissionChecker>[0]['resolver'],
    interactions = cfg.interactions,
  ) =>
    createPermissionChecker({
      permissions: () => perm,
      interactions: () => interactions,
      resolver: resolver ?? (() => undefined),
      editable: () => undefined,
      selectable: () => undefined,
    })
  const locked: SchedulerEvent = {
    id: 'l',
    title: '',
    start: '2026-12-21',
    extendedProps: { canEdit: false, canDelete: false },
  }
  const free: SchedulerEvent = { id: 'f', title: '', start: '2026-12-21' }

  it('defaults to allowed', () => {
    const can = make()
    expect(can('create')).toBe(true)
    expect(can('drag', free)).toBe(true)
  })
  it('global denials win', () => {
    const can = make({ update: false, delete: false })
    expect(can('drag', free)).toBe(false)
    expect(can('resize', free)).toBe(false)
    expect(can('delete', free)).toBe(false)
    expect(can('view', free)).toBe(true)
  })
  it('per-event flags', () => {
    const can = make()
    expect(can('update', locked)).toBe(false)
    expect(can('drag', locked)).toBe(false)
    expect(can('delete', locked)).toBe(false)
    expect(can('view', locked)).toBe(true)
    expect(can('drag', { ...free, startEditable: false })).toBe(false)
    expect(can('resize', { ...free, durationEditable: false })).toBe(false)
    expect(can('delete', { ...free, permissions: { delete: false } })).toBe(false)
  })
  it('resolver overrides per-event flags but not global denials', () => {
    const can = make(
      { delete: false },
      () => (action) => (action === 'view' ? true : action === 'update' ? true : undefined),
    )
    expect(can('update', locked)).toBe(true)
    expect(can('delete', free)).toBe(false)
  })
  it('interaction switches gate actions', () => {
    const can = make({}, undefined, { ...cfg.interactions, dragAndDrop: false, resize: false })
    expect(can('drag', free)).toBe(false)
    expect(can('resize', free)).toBe(false)
  })
})

describe('theme & locales', () => {
  it('maps theme tokens to CSS variables', () => {
    expect(themeVar('eventRadius')).toBe('--scheduler-event-radius')
    expect(
      themeToStyle({
        mode: 'dark',
        primary: '#123456',
        toolbarHeight: '64px',
        cssVars: { 'my-var': '1', '--x': '2' },
      }),
    ).toEqual({
      '--scheduler-primary': '#123456',
      '--scheduler-toolbar-height': '64px',
      '--my-var': '1',
      '--x': '2',
    })
  })
  it('resolves built-in and custom locales with overrides', () => {
    expect(getLocale('en-au')?.firstDay).toBe(1)
    expect(resolveMessages('hi').today).not.toBe(resolveMessages('en').today)
    registerLocale({ code: 'xx', messages: { today: 'Hoy' }, direction: 'rtl' })
    const m = resolveMessages('xx', { next: 'Siguiente' })
    expect(m.today).toBe('Hoy')
    expect(m.next).toBe('Siguiente')
    expect(m.previous).toBe(resolveMessages('en').previous)
    expect(interpolate('+{count} more', { count: 3 })).toBe('+3 more')
  })
})
