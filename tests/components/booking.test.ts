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
    expect(w.find('.vsch-details').text()).toMatch(/Every Mon · 5:00\sPM – 7:00\sPM/)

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
