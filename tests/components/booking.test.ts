import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import Scheduler from '../../src/components/Scheduler.vue'
import SchedulerSelect from '../../src/components/SchedulerSelect.vue'
import { reassignResource } from '../../src/composables/useSchedulerInteractions'
import type { SchedulerExpose } from '../../src/types/scheduler'
import type { SchedulerEvent } from '../../src/types/events'

const workers = [
  { id: 'w1', title: 'Asha' },
  { id: 'w2', title: 'Ben' },
]
const shift = (id: string, start: string, patch: Partial<SchedulerEvent> = {}): SchedulerEvent => ({
  id,
  title: id,
  start: `${start}:00`,
  end: `${start.slice(0, 11)}23:00:00`,
  resourceId: 'w1',
  ...patch,
})

function mountScheduler(props: Record<string, unknown> = {}) {
  return mount(Scheduler, {
    props: {
      timezone: 'UTC',
      initialDate: '2026-12-30',
      resources: workers,
      views: ['week', 'timelineWeek', 'resourceDay'],
      ...props,
    },
    attachTo: document.body,
  })
}
const api = (w: ReturnType<typeof mountScheduler>) => w.vm as unknown as SchedulerExpose

// Wednesday, 18:30.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-30T18:30:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('preventPast', () => {
  const config = {
    interactions: { preventPast: true },
    eventForm: { fields: ['start', 'end'], required: ['start'] },
  }

  it('refuses to create in the past and accepts the future', async () => {
    const w = mountScheduler({ defaultEvents: [], config })
    api(w).openCreateDialog({ start: '2026-12-29T09:00', end: '2026-12-29T10:00' })
    await flushPromises()
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
    expect(api(w).getEvents()).toHaveLength(0)
    expect(w.find('.vsch-field__error').text()).toContain('already passed')

    const [start, end] = w.findAll('input[type="datetime-local"]')
    expect(start!.attributes('min')).toBe('2026-12-30T18:30')
    await start!.setValue('2026-12-31T09:00')
    await end!.setValue('2026-12-31T10:00')
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
    expect(api(w).getEvents()).toHaveLength(1)
    w.unmount()
  })

  it('is off by default', async () => {
    const w = mountScheduler({ defaultEvents: [], config: { eventForm: config.eventForm } })
    api(w).openCreateDialog({ start: '2026-12-29T09:00', end: '2026-12-29T10:00' })
    await flushPromises()
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
    expect(api(w).getEvents()).toHaveLength(1)
    w.unmount()
  })

  it('offers a future start when an old week is open', async () => {
    const w = mountScheduler({ defaultEvents: [], config, initialDate: '2026-12-01' })
    await w.find('[data-action="create"]').trigger('click')
    const start = w.find<HTMLInputElement>('input[type="datetime-local"]')
    expect(start.element.value).toBe('2026-12-30T19:00')
    w.unmount()
  })

  it('asks for a new time when a past event is duplicated', async () => {
    const w = mountScheduler({ defaultEvents: [shift('old', '2026-12-28T09:00')], config })
    await api(w).duplicateEvent('old')
    await flushPromises()
    expect(api(w).getEvents()).toHaveLength(1)
    expect(w.find('.vsch-form .vsch-field__error').text()).toContain('already passed')
    w.unmount()
  })
})

describe('weekly repeat form', () => {
  const config = {
    eventForm: { fields: ['title', 'start', 'end', 'recurrence'], required: ['title', 'start'] },
  }

  it('creates a fixed Monday shift from 5 to 7 and edits its time', async () => {
    const w = mountScheduler({ defaultEvents: [], config })
    api(w).openCreateDialog({ title: 'Mary', start: '2027-01-04T17:00', end: '2027-01-04T19:00' })
    await flushPromises()
    await w.find('[data-action="repeat"]').setValue(true)
    expect(w.find('[data-day-of-week="1"]').attributes('aria-pressed')).toBe('true')
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
    const [event] = api(w).getEvents()
    expect(event!.recurrence).toMatchObject({
      daysOfWeek: [1],
      startTime: '17:00',
      endTime: '19:00',
      startRecur: '2027-01-04',
    })
    for (const date of ['2027-01-04', '2027-01-11', '2027-03-01']) {
      api(w).gotoDate(date)
      await flushPromises()
      expect(w.findAll(`[data-vsch-event="${event!.id}@${date}"]`)).toHaveLength(1)
    }

    api(w).openEventDetails(event!.id)
    await flushPromises()
    expect(w.find('.vsch-details').text()).toMatch(/5:00\sPM – 7:00\sPM · Every Mon/)

    api(w).openEditDialog(event!.id)
    await flushPromises()
    const [, end] = w.findAll('input[type="datetime-local"]')
    expect((end!.element as HTMLInputElement).value).toBe('2027-01-04T19:00')
    await end!.setValue('2027-01-04T20:00')
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
    expect(api(w).getEvents()[0]!.recurrence!.endTime).toBe('20:00')
    w.unmount()
  })

  it('needs a weekday and rejects clashes of later repeats', async () => {
    const w = mountScheduler({
      defaultEvents: [shift('busy', '2027-01-18T18:00')],
      config: { ...config, interactions: { preventOverlap: true } },
    })
    api(w).openCreateDialog({
      title: 'Mary',
      start: '2027-01-04T17:00',
      end: '2027-01-04T19:00',
      resourceId: 'w1',
    })
    await flushPromises()
    await w.find('[data-action="repeat"]').setValue(true)
    await w.find('[data-day-of-week="1"]').trigger('click')
    await w.find('.vsch-form').trigger('submit')
    expect(w.find('.vsch-repeat .vsch-field__error').text()).toContain('required')
    await w.find('[data-day-of-week="1"]').trigger('click')
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
    expect(w.find('.vsch-alert').text()).toContain('overlaps')
    w.unmount()
  })
})

describe('deleting all events of a resource', () => {
  const list = () => [
    shift('past', '2026-12-28T09:00'),
    shift('a', '2026-12-31T09:00'),
    shift('b', '2027-01-05T09:00'),
    shift('ben', '2026-12-31T09:00', { resourceId: 'w2' }),
    shift('locked', '2026-12-31T12:00', { permissions: { delete: false } }),
  ]
  const config = { resources: { bulkDelete: true } }

  it('confirms, then deletes in one update', async () => {
    const w = mountScheduler({ events: list(), defaultView: 'timelineWeek', config })
    await w.find('[data-action="delete-all"]').trigger('click')
    const dialog = w.find('[role="alertdialog"]')
    expect(dialog.text()).toContain('Asha')
    expect(dialog.text()).toContain('Upcoming only (2)')
    expect(dialog.text()).toContain('All, including past (3)')
    expect(dialog.text()).toContain('1 locked')
    await w.find('[data-action="confirm-delete-all"]').trigger('click')
    await flushPromises()
    const updates = w.emitted('update:events')!
    expect(updates).toHaveLength(1)
    expect((updates[0]![0] as SchedulerEvent[]).map((e) => e.id)).toEqual(['past', 'ben', 'locked'])
    expect(w.emitted('event-delete')).toHaveLength(2)
    expect(w.emitted('events-delete')).toHaveLength(1)
    w.unmount()
  })

  it('puts back events the server refuses to delete', async () => {
    const w = mountScheduler({
      defaultEvents: list(),
      dataProvider: {
        deleteEvent: (id: string) =>
          id === 'a' ? Promise.reject(new Error('no')) : Promise.resolve(),
      },
    })
    const result = await api(w).removeResourceEvents('w1')
    expect(result!.events.map((e) => e.id)).toEqual(['b'])
    expect(result!.skipped.map((e) => e.id).sort()).toEqual(['a', 'locked'])
    expect(
      api(w)
        .getEvents()
        .map((e) => e.id),
    ).toEqual(['past', 'a', 'ben', 'locked'])
    expect(w.emitted('error')).toHaveLength(1)
    w.unmount()
  })

  it('shows no button unless enabled', () => {
    const w = mountScheduler({ defaultView: 'timelineWeek' })
    expect(w.find('[data-action="delete-all"]').exists()).toBe(false)
    w.unmount()
  })
})

describe('unassigned events', () => {
  const open = shift('open', '2026-12-30T20:00', { resourceId: undefined })

  it('shows them in resource columns and can keep the column', async () => {
    const w = mountScheduler({ defaultEvents: [open], defaultView: 'resourceDay' })
    await flushPromises()
    expect(w.findAll('.vsch-tg__col')).toHaveLength(3)
    expect(w.find('[data-vsch-event="open"]').exists()).toBe(true)
    await api(w).assignResource('open', 'w2')
    await flushPromises()
    expect(w.findAll('.vsch-tg__col')).toHaveLength(2)
    await api(w).assignResource('open', null)
    await flushPromises()
    expect(api(w).getEvents()[0]!.resourceId).toBeUndefined()
    expect(w.findAll('.vsch-tg__col')).toHaveLength(3)
    w.unmount()

    const always = mountScheduler({
      defaultView: 'timelineWeek',
      config: { resources: { unassigned: 'always' } },
    })
    expect(always.findAll('[data-vsch-hit="timeline"]')).toHaveLength(3)
    always.unmount()
  })

  it('assigns and unassigns when moved between rows', () => {
    expect(reassignResource(open, undefined, 'w1').resourceId).toBe('w1')
    expect(reassignResource(shift('x', '2026-12-30T20:00'), 'w1', undefined).resourceId).toBe(
      undefined,
    )
    const shared = { ...open, resourceIds: ['w1', 'w2'] }
    expect(reassignResource(shared, 'w1', undefined).resourceIds).toEqual(['w2'])
  })

  it('labels events without a title', () => {
    const w = mountScheduler({ defaultEvents: [{ ...open, title: '' }] })
    expect(w.find('[data-vsch-event="open"]').text()).toContain('No title')
    w.unmount()
  })
})

it('search matches the name of the assigned worker', async () => {
  const w = mountScheduler({
    defaultEvents: [
      shift('Mary', '2026-12-30T09:00'),
      shift('Tom', '2026-12-31T09:00', { resourceId: 'w2' }),
    ],
  })
  api(w).setSearch('ben')
  await flushPromises()
  expect(
    api(w)
      .getVisibleEvents()
      .map((e) => e.id),
  ).toEqual(['Tom'])
  w.unmount()
})

const monday: SchedulerEvent = shift('mon', '2027-01-04T17:00', {
  end: '2027-01-04T19:00:00',
  extendedProps: { phone: '1' },
  recurrence: { daysOfWeek: [1], startRecur: '2027-01-04', startTime: '17:00', endTime: '19:00' },
})
const keys = (w: ReturnType<typeof mountScheduler>) =>
  w.findAll('[data-vsch-event]').map((e) => e.attributes('data-vsch-event'))

describe('one date of a series', () => {
  const start = { initialDate: '2027-01-11', config: { interactions: { undo: true } } }

  it('cancels only that date and can undo it', async () => {
    const w = mountScheduler({ ...start, defaultEvents: [monday] })
    await w.find('[data-vsch-event="mon@2027-01-11"]').trigger('click')
    expect(w.find('.vsch-details').text()).toMatch(/January 11.*5:00.*Every Mon/)
    await w.find('[data-action="delete"]').trigger('click')
    expect(w.findAll('[role="alertdialog"] input[type="radio"]')).toHaveLength(3)
    await w.find('[data-action="confirm-delete"]').trigger('click')
    await flushPromises()
    expect(keys(w)).toEqual([])
    expect(api(w).getEvents()[0]!.recurrence!.exdates).toEqual(['2027-01-11'])
    api(w).gotoDate('2027-01-18')
    await flushPromises()
    expect(keys(w)).toEqual(['mon@2027-01-18'])

    await w.find('[data-action="undo"]').trigger('click')
    await flushPromises()
    expect(api(w).getEvents()[0]!.recurrence!.exdates).toBeUndefined()
    expect(w.emitted('event-update')!.at(-1)![0]).toMatchObject({ source: 'undo' })
    w.unmount()
  })

  it('cancels a date and all later ones, or the whole series from its first date', async () => {
    const w = mountScheduler({ ...start, defaultEvents: [monday] })
    expect(await api(w).cancelOccurrence('mon', '2027-01-12')).toBe(false)
    await api(w).cancelOccurrence('mon', '2027-01-11', 'following')
    expect(api(w).getEvents()[0]!.recurrence!.endRecur).toBe('2027-01-11')
    await api(w).cancelOccurrence('mon', '2027-01-04', 'following')
    expect(api(w).getEvents()).toEqual([])
    await api(w).undo()
    expect(api(w).getEvents()).toHaveLength(1)
    w.unmount()
  })

  it('changes only that date, in controlled mode and without clashing with itself', async () => {
    const w = mountScheduler({
      ...start,
      events: [monday],
      'onUpdate:events': (events: SchedulerEvent[]) => w.setProps({ events }),
      config: { interactions: { preventOverlap: true } },
    })
    await w.find('[data-vsch-event="mon@2027-01-11"]').trigger('click')
    await w.find('[data-action="edit"]').trigger('click')
    await w.find('[data-action="edit-one"]').trigger('click')
    const [from] = w.findAll('input[type="datetime-local"]')
    expect((from!.element as HTMLInputElement).value).toBe('2027-01-11T17:00')
    await from!.setValue('2027-01-11T18:00')
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
    const [series, single] = api(w).getEvents()
    expect(series!.recurrence!.exdates).toEqual(['2027-01-11'])
    expect(single).toMatchObject({
      start: '2027-01-11T18:00:00',
      end: '2027-01-11T19:00:00',
      extendedProps: { phone: '1' },
    })
    expect(single!.recurrence).toBeUndefined()
    expect(keys(w)).toEqual([single!.id])
    w.unmount()
  })

  it('keeps the series complete when the server refuses the changed date', async () => {
    const w = mountScheduler({
      ...start,
      defaultEvents: [monday],
      dataProvider: {
        createEvent: () => Promise.reject(new Error('no')),
        updateEvent: () => Promise.resolve(),
      },
    })
    await w.find('[data-vsch-event="mon@2027-01-11"]').trigger('click')
    await w.find('[data-action="edit"]').trigger('click')
    await w.find('[data-action="edit-one"]').trigger('click')
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
    expect(api(w).getEvents()).toHaveLength(1)
    expect(api(w).getEvents()[0]!.recurrence!.exdates).toBeUndefined()
    expect(w.find('.vsch-form').exists()).toBe(true)
    w.unmount()
  })
})

it('restores deleted events with undo, only when enabled', async () => {
  const w = mountScheduler({
    defaultEvents: [shift('a', '2026-12-31T09:00')],
    config: { interactions: { undo: true } },
  })
  await api(w).removeEvent('a')
  await flushPromises()
  await w.find('[data-action="undo"]').trigger('click')
  await flushPromises()
  expect(
    api(w)
      .getEvents()
      .map((e) => e.id),
  ).toEqual(['a'])
  expect(await api(w).undo()).toBe(false)
  w.unmount()

  const off = mountScheduler({ defaultEvents: [shift('a', '2026-12-31T09:00')] })
  await api(off).removeEvent('a')
  expect(await api(off).undo()).toBe(false)
  off.unmount()
})

it('refuses events outside the working hours of the worker', async () => {
  const w = mountScheduler({
    resources: [
      {
        id: 'w1',
        title: 'Asha',
        businessHours: { daysOfWeek: [4], startTime: '09:00', endTime: '17:00' },
      },
    ],
    defaultEvents: [],
    config: { interactions: { enforceBusinessHours: true } },
  })
  const save = async (start: string, end: string) => {
    api(w).openCreateDialog({ title: 'x', start, end, resourceId: 'w1' })
    await flushPromises()
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
  }
  await save('2026-12-31T16:00', '2026-12-31T18:00')
  expect(w.find('.vsch-field__error').text()).toContain('outside the working hours')
  api(w).closeDialogs()
  await save('2026-12-31T15:00', '2026-12-31T17:00')
  expect(api(w).getEvents()).toHaveLength(1)
  w.unmount()
})

it('shows booked hours and warns above the weekly limit', async () => {
  const w = mountScheduler({
    defaultView: 'timelineWeek',
    defaultEvents: [
      shift('a', '2026-12-30T15:00'),
      shift('off', '2026-12-29T09:00', { status: 'cancelled' }),
    ],
    config: { inactiveStatuses: ['cancelled'], resources: { showHours: true, maxWeeklyHours: 10 } },
  })
  expect(w.find('.vsch-hours').text()).toBe('8/10 h')
  api(w).openCreateDialog({
    title: 'x',
    start: '2026-12-31T09:00',
    end: '2026-12-31T12:00',
    resourceId: 'w1',
  })
  await flushPromises()
  await w.find('.vsch-form').trigger('submit')
  await flushPromises()
  expect(w.emitted('hours-exceeded')![0]![0]).toMatchObject({ hours: 11, limit: 10 })
  expect(w.find('.vsch-notice').text()).toContain('Asha')
  expect(w.find('.vsch-hours').classes()).toContain('is-over')
  w.unmount()
})

describe('copying a week', () => {
  it('copies bookings, not repeats, cancelled ones or clashes', async () => {
    const w = mountScheduler({
      defaultEvents: [
        shift('a', '2026-12-30T09:00', { extendedProps: { phone: '1' } }),
        shift('b', '2026-12-31T09:00'),
        shift('busy', '2027-01-07T10:00'),
        shift('off', '2026-12-29T09:00', { status: 'cancelled' }),
        { ...monday, recurrence: { ...monday.recurrence, startRecur: '2026-12-07' } },
      ],
      config: {
        inactiveStatuses: ['cancelled'],
        interactions: { preventOverlap: true, undo: true },
        toolbar: { layout: { start: [], center: [], end: ['copyWeek'] } },
      },
    })
    await w.find('[data-action="copyWeek"]').trigger('click')
    expect(w.find('.vsch-bulk').text()).toContain('Will be copied: 1')
    await w.find('[data-action="confirm-copy-week"]').trigger('click')
    await flushPromises()
    const payload = w.emitted('week-copy')![0]![0] as { events: SchedulerEvent[]; skipped: number }
    expect(payload.skipped).toBe(1)
    expect(payload.events).toHaveLength(1)
    expect(payload.events[0]).toMatchObject({
      title: 'a',
      start: '2027-01-06T09:00:00',
      end: '2027-01-06T23:00:00',
      extendedProps: { phone: '1' },
    })
    // Copying again adds nothing.
    expect((await api(w).copyWeek('2027-01-06'))!.events).toHaveLength(0)
    w.unmount()
  })
})

describe('import', () => {
  async function importFile(w: ReturnType<typeof mountScheduler>, content: string) {
    api(w).openImportDialog()
    await flushPromises()
    const input = w.find<HTMLInputElement>('input[type="file"]')
    const data = new TextEncoder().encode(content)
    const file = { name: 'x.csv', size: data.length, arrayBuffer: async () => data.buffer }
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()
  }

  it('checks rows against the schedule and each other, then adds the valid ones', async () => {
    const w = mountScheduler({
      defaultEvents: [shift('Mary', '2026-12-31T09:00')],
      config: { interactions: { preventPast: true, preventOverlap: true, undo: true } },
    })
    await importFile(
      w,
      [
        'Title,Worker,Date,Start,End',
        'Mary,Asha,2026-12-31,09:00,23:00',
        'Old,Asha,2026-12-01,09:00,10:00',
        'New,Ben,31/12/2026,9:00 am,10:00 am',
        'Clash,Ben,2026-12-31,09:30,10:30',
      ].join('\n'),
    )
    const text = w.find('.vsch-import').text()
    expect(text).toContain('Ready to import: 1')
    expect(text).toMatch(/Row 2:\s*Already in the schedule/)
    expect(text).toMatch(/Row 3:\s*This time has already passed/)
    expect(text).toMatch(/Row 5:\s*This time overlaps/)
    await w.find('[data-action="confirm-import"]').trigger('click')
    await flushPromises()
    expect(
      api(w)
        .getEvents()
        .map((e) => e.title),
    ).toEqual(['Mary', 'New'])
    expect(w.emitted('events-import')![0]![0]).toMatchObject({ skipped: 3 })
    await api(w).undo()
    expect(
      api(w)
        .getEvents()
        .map((e) => e.title),
    ).toEqual(['Mary'])
    w.unmount()
  })

  it('reports files it cannot read', async () => {
    const w = mountScheduler({ defaultEvents: [] })
    await importFile(w, 'hello')
    expect(w.find('.vsch-import').text()).toContain('No “Date” column')
    await importFile(w, 'PK broken')
    expect(w.find('.vsch-import [role="alert"]').text()).toContain('could not be read')
    w.unmount()
  })
})

describe('SchedulerSelect', () => {
  const options = [
    { value: '', label: 'None' },
    { value: '1', label: 'Amanda Morris' },
    { value: '2', label: 'Robert Chen', hint: 'On leave', disabled: true },
    { value: '3', label: 'Margaret Lee' },
  ]
  it('filters while typing and picks with the keyboard', async () => {
    const w = mount(SchedulerSelect, {
      props: { modelValue: '', options },
      attachTo: document.body,
    })
    await w.find('button').trigger('click')
    const input = w.find('input')
    expect(document.activeElement).toBe(input.element)
    await input.setValue('mar')
    expect(w.findAll('[role="option"]').map((o) => o.text())).toEqual(['Margaret Lee'])
    await input.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('update:modelValue')).toEqual([['3']])
    expect(w.find('.vsch-combo__popup').exists()).toBe(false)

    await w.find('button').trigger('click')
    await w.find('input').setValue('leave')
    await w.find('[data-value="2"]').trigger('click')
    expect(w.emitted('update:modelValue')).toHaveLength(1)
    await w.find('input').setValue('zzz')
    expect(w.text()).toContain('No matches')
    w.unmount()
  })
})
