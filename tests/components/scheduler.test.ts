import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import Scheduler from '../../src/components/Scheduler.vue'
import { createHttpError } from '../../src/api/errors'
import type { SchedulerExpose } from '../../src/types/scheduler'
import type { SchedulerDataProvider } from '../../src/types/api'
import type { SchedulerEvent } from '../../src/types/events'

const events = (): SchedulerEvent[] => [
  {
    id: 'a',
    title: 'Stand-up',
    start: '2026-12-21T09:00:00',
    end: '2026-12-21T09:30:00',
    status: 'confirmed',
    extendedProps: { room: 'B1' },
  },
  { id: 'b', title: 'Audit', start: '2026-12-23', end: '2026-12-25', status: 'pending' },
  {
    id: 'c',
    title: 'Locked',
    start: '2026-12-22T13:00:00',
    end: '2026-12-22T14:00:00',
    extendedProps: { canEdit: false, canDelete: false },
  },
]
const base = {
  initialDate: '2026-12-21',
  timezone: 'UTC',
  views: ['month', 'week', 'day', 'listWeek'] as const,
}

function mountScheduler(props: Record<string, unknown> = {}, slots: Record<string, unknown> = {}) {
  return mount(Scheduler, {
    props: { ...base, views: [...base.views], ...props },
    slots: slots as never,
    attachTo: document.body,
  })
}
const chip = (w: ReturnType<typeof mountScheduler>, title: string) =>
  w.findAll('[data-vsch-event]').find((c) => c.text().includes(title))!

describe('Scheduler rendering', () => {
  it('renders the default week view with events and title', async () => {
    const w = mountScheduler({ defaultEvents: events(), config: { calendar: { firstDay: 1 } } })
    await flushPromises()
    expect(w.find('.vsch-toolbar__title').text()).toContain('Dec 21')
    expect(w.findAll('[data-vsch-event]').length).toBeGreaterThanOrEqual(3)
    expect(chip(w, 'Stand-up').attributes('aria-label')).toContain('Stand-up')
    w.unmount()
  })

  it('switches views from the toolbar and emits view-change', async () => {
    const w = mountScheduler({ defaultEvents: events() })
    await w.find('[data-view="month"]').trigger('click')
    await flushPromises()
    expect(w.find('.vsch').classes()).toContain('vsch--view-month')
    expect(w.find('.vsch-toolbar__title').text()).toBe('December 2026')
    expect(w.emitted('view-change')!.at(-1)![0]).toMatchObject({ view: { type: 'month' } })
    await w.find('[data-view="listWeek"]').trigger('click')
    expect(w.text()).toContain('Audit')
    w.unmount()
  })

  it('navigates with prev / next / today and emits dates-change', async () => {
    const w = mountScheduler({ defaultView: 'month', defaultEvents: [] })
    await w.find('[data-action="next"]').trigger('click')
    expect(w.find('.vsch-toolbar__title').text()).toBe('January 2027')
    await w.find('[data-action="prev"]').trigger('click')
    await w.find('[data-action="prev"]').trigger('click')
    expect(w.find('.vsch-toolbar__title').text()).toBe('November 2026')
    expect(w.emitted('dates-change')!.length).toBeGreaterThanOrEqual(3)
    w.unmount()
  })

  it('hides toolbar items and supports label overrides', async () => {
    const w = mountScheduler({
      config: {
        toolbar: { buttons: { today: false, search: false }, labels: { create: 'Book now' } },
      },
    })
    expect(w.find('[data-action="today"]').exists()).toBe(false)
    expect(w.find('[data-action="create"]').text()).toBe('Book now')
    w.unmount()
  })

  it('applies theme objects as CSS variables and dark mode attribute', () => {
    const w = mountScheduler({ theme: { mode: 'dark', primary: '#ff0000', eventRadius: '2px' } })
    const root = w.find('.vsch')
    expect(root.attributes('data-vsch-theme')).toBe('dark')
    expect(root.attributes('style')).toContain('--scheduler-primary: #ff0000')
    w.unmount()
  })
})

describe('CRUD through the built-in dialogs (internal state mode)', () => {
  it('opens details on click, edits, duplicates and deletes', async () => {
    const w = mountScheduler({ defaultEvents: events() })
    await chip(w, 'Stand-up').trigger('click')
    expect(w.emitted('event-click')![0]![0]).toMatchObject({ event: { id: 'a' } })
    expect(w.find('.vsch-dialog').text()).toContain('Stand-up')

    // edit
    await w.find('[data-action="edit"]').trigger('click')
    const title = w.find<HTMLInputElement>('.vsch-form input[type="text"]')
    await title.setValue('Daily stand-up')
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
    const upd = w.emitted('event-update')!.at(-1)![0] as {
      event: SchedulerEvent
      oldEvent: SchedulerEvent
    }
    expect(upd.event).toMatchObject({
      id: 'a',
      title: 'Daily stand-up',
      extendedProps: { room: 'B1' },
    })
    expect(upd.oldEvent.title).toBe('Stand-up')

    // duplicate
    await chip(w, 'Daily stand-up').trigger('click')
    await w.find('[data-action="duplicate"]').trigger('click')
    await flushPromises()
    expect(
      (w.vm as unknown as SchedulerExpose).getEvents().filter((e) => e.title === 'Daily stand-up'),
    ).toHaveLength(2)

    // delete with confirmation
    await chip(w, 'Audit').trigger('click')
    await w.find('[data-action="delete"]').trigger('click')
    await w.find('[data-action="confirm-delete"]').trigger('click')
    await flushPromises()
    expect(w.emitted('event-delete')![0]![0]).toMatchObject({ event: { id: 'b' } })
    expect((w.vm as unknown as SchedulerExpose).getEvents().some((e) => e.id === 'b')).toBe(false)
    w.unmount()
  })

  it('creates an event from the toolbar button and validates required fields', async () => {
    const w = mountScheduler({ defaultEvents: [] })
    await w.find('[data-action="create"]').trigger('click')
    await w.find('.vsch-form').trigger('submit')
    expect(w.find('.vsch-field__error').exists()).toBe(true)
    await w.find('.vsch-form input[type="text"]').setValue('Planning')
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
    expect(w.emitted('event-create')![0]![0]).toMatchObject({
      event: { title: 'Planning' },
      source: 'form',
    })
    expect(w.findAll('[data-vsch-event]').some((c) => c.text().includes('Planning'))).toBe(true)
    w.unmount()
  })

  it('respects per-event permissions in the details dialog', async () => {
    const w = mountScheduler({ defaultEvents: events() })
    await chip(w, 'Locked').trigger('click')
    expect(w.find('[data-action="edit"]').exists()).toBe(false)
    expect(w.find('[data-action="delete"]').exists()).toBe(false)
    w.unmount()
  })

  it('global permissions hide the create button', () => {
    const w = mountScheduler({ permissions: { create: false } })
    expect(w.find('[data-action="create"]').exists()).toBe(false)
    w.unmount()
  })
})

describe('controlled mode', () => {
  it('emits update:events and renders what the parent passes back', async () => {
    const Parent = defineComponent({
      setup() {
        const list = ref(events())
        const api = ref<SchedulerExpose>()
        return { list, api }
      },
      render() {
        return h(Scheduler, {
          ...base,
          views: [...base.views],
          ref: 'api',
          events: this.list,
          'onUpdate:events': (v: SchedulerEvent[]) => (this.list = v),
        })
      },
    })
    const w = mount(Parent, { attachTo: document.body })
    const api = (w.vm as unknown as { api: SchedulerExpose }).api
    await api.removeEvent('a')
    await nextTick()
    expect((w.vm as unknown as { list: SchedulerEvent[] }).list.map((e) => e.id)).toEqual([
      'b',
      'c',
    ])
    expect(w.findAll('[data-vsch-event]').some((c) => c.text().includes('Stand-up'))).toBe(false)
    w.unmount()
  })
})

describe('imperative API', () => {
  it('navigates, changes views and mutates events', async () => {
    const w = mountScheduler({ defaultEvents: events() })
    const api = w.vm as unknown as SchedulerExpose
    api.changeView('dayGridMonth')
    await nextTick()
    expect(api.getCurrentView()).toBe('month')
    api.gotoDate('2027-03-15')
    await nextTick()
    expect(w.find('.vsch-toolbar__title').text()).toBe('March 2027')
    const added = await api.addEvent({ title: 'Via API', start: '2027-03-16T10:00:00' })
    expect(added?.id).toBeTruthy()
    const updated = await api.updateEvent({ id: added!.id, title: 'Renamed' })
    expect(updated?.title).toBe('Renamed')
    expect(api.getVisibleEvents().map((e) => e.title)).toContain('Renamed')
    expect(await api.removeEvent(added!.id)).toBe(true)
    expect(api.getEvents()).toHaveLength(3)
    w.unmount()
  })
})

describe('API integration', () => {
  it('shows loading, then error with retry, then data', async () => {
    let fail = true
    let resolveFirst!: () => void
    const provider: SchedulerDataProvider = {
      fetchEvents: vi.fn(async () => {
        if (fail) {
          await new Promise<void>((r) => (resolveFirst = r))
          throw createHttpError(500, { message: 'Server down' })
        }
        return [{ id: 's1', title: 'From server', start: '2026-12-22T10:00:00' }]
      }),
    }
    const w = mountScheduler({ dataProvider: provider, config: { api: { retry: false } } })
    await nextTick()
    expect(w.find('.vsch__overlay--loading').exists()).toBe(true)
    expect(w.emitted('loading')![0]).toEqual([true])
    resolveFirst()
    await flushPromises()
    expect(w.find('.vsch__banner').text()).toContain('Server down')
    expect(w.emitted('error')![0]![0]).toMatchObject({ operation: 'fetchEvents' })
    fail = false
    await w.find('.vsch__banner button').trigger('click')
    await flushPromises()
    expect(w.find('.vsch__banner').exists()).toBe(false)
    expect(w.text()).toContain('From server')
    w.unmount()
  })

  it('rolls back an optimistic delete when the server rejects', async () => {
    const provider: SchedulerDataProvider = {
      fetchEvents: async () => events(),
      deleteEvent: async () => {
        throw createHttpError(403, { message: 'Forbidden' })
      },
    }
    const w = mountScheduler({
      dataProvider: provider,
      config: { api: { retry: false }, interactions: { confirmDelete: false } },
    })
    await flushPromises()
    const api = w.vm as unknown as SchedulerExpose
    expect(await api.removeEvent('a')).toBe(false)
    await flushPromises()
    expect(api.getEvents().some((e) => e.id === 'a')).toBe(true)
    expect(w.emitted('error')!.at(-1)![0]).toMatchObject({
      operation: 'deleteEvent',
      error: { status: 403 },
    })
    w.unmount()
  })
})

describe('slots', () => {
  it('renders custom event, toolbar and empty-state slots with typed props', async () => {
    const w = mountScheduler(
      { defaultEvents: events(), defaultView: 'listWeek' },
      {
        event: ({ event, variant }: { event: SchedulerEvent; variant: string }) =>
          h('span', { class: 'custom-ev' }, `${event.title}|${variant}`),
        toolbarStart: ({ title }: { title: string }) => h('b', { class: 'custom-start' }, title),
      },
    )
    await flushPromises()
    expect(w.findAll('.custom-ev').map((n) => n.text())).toContain('Stand-up|list')
    expect(w.find('.custom-start').text()).toContain('Dec')
    w.unmount()
    const empty = mountScheduler(
      { events: [], defaultView: 'listWeek' },
      { emptyState: () => h('p', { class: 'nothing' }, 'Nothing here') },
    )
    await flushPromises()
    expect(empty.find('.nothing').exists()).toBe(true)
    empty.unmount()
  })

  it('replaces the whole toolbar', () => {
    const w = mountScheduler(
      {},
      {
        toolbar: ({ next }: { next: () => void }) =>
          h('button', { class: 'my-next', onClick: next }, 'Next'),
      },
    )
    expect(w.find('.vsch-toolbar').exists()).toBe(false)
    expect(w.find('.my-next').exists()).toBe(true)
    w.unmount()
  })
})

describe('filters & search', () => {
  it('filters visible events and emits filter-change', async () => {
    const w = mountScheduler({ defaultEvents: events(), defaultView: 'listWeek' })
    await w.find('.vsch-search input').setValue('audit')
    await flushPromises()
    const titles = w.findAll('[data-vsch-event]').map((c) => c.text())
    expect(titles.every((t) => t.includes('Audit'))).toBe(true)
    expect(w.emitted('filter-change')!.at(-1)![0]).toMatchObject({ search: 'audit' })
    w.unmount()
  })
})

describe('overlap prevention', () => {
  it('blocks saving a form that overlaps another event', async () => {
    const w = mountScheduler({
      defaultEvents: events(),
      config: { interactions: { preventOverlap: true } },
    })
    const api = w.vm as unknown as SchedulerExpose
    api.openCreateDialog({ title: 'Clash', start: '2026-12-21T09:15', end: '2026-12-21T09:45' })
    await nextTick()
    await w.find('.vsch-form').trigger('submit')
    await flushPromises()
    expect(w.find('.vsch-dialog').text()).toContain('overlaps another event')
    expect(w.emitted('event-create')).toBeUndefined()
    w.unmount()
  })
})

describe('resource API', () => {
  it('adds, updates and removes resources through the data provider', async () => {
    const createResource = vi.fn(async (r: { title: string }) => ({ id: 'srv-r', title: r.title }))
    const updateResource = vi.fn(async () => undefined)
    const deleteResource = vi.fn(async () => undefined)
    const w = mountScheduler({
      dataProvider: { createResource, updateResource, deleteResource },
      config: { api: { optimistic: false } },
    })
    const api = w.vm as unknown as SchedulerExpose
    expect(await api.addResource({ title: 'Room 1' })).toBe(true)
    expect(api.getResources()).toEqual([expect.objectContaining({ id: 'srv-r', title: 'Room 1' })])
    expect(await api.updateResource({ id: 'srv-r', color: '#f00' })).toBe(true)
    expect(updateResource).toHaveBeenCalledWith(
      'srv-r',
      expect.objectContaining({ title: 'Room 1', color: '#f00' }),
      expect.anything(),
    )
    expect(await api.removeResource('srv-r')).toBe(true)
    expect(api.getResources()).toEqual([])
    expect(w.emitted('update:resources')!.length).toBe(3)
    w.unmount()
  })
})

describe('1.1 additions', () => {
  const workers = [
    { id: 'w1', title: 'Asha', note: 'Prefers mornings' },
    { id: 'w2', title: 'Ben' },
  ]
  const shift: SchedulerEvent[] = [
    {
      id: 's1',
      title: 'Shift',
      start: '2026-12-21T09:00:00',
      end: '2026-12-21T11:00:00',
      resourceId: 'w1',
    },
    {
      id: 's2',
      title: 'Other',
      start: '2026-12-22T09:00:00',
      end: '2026-12-22T11:00:00',
      resourceId: 'w2',
    },
  ]

  it('renders a custom eventForm slot inside a modal dialog', async () => {
    const w = mountScheduler(
      { defaultEvents: events() },
      { eventForm: '<form data-testid="custom-form">mine</form>' },
    )
    expect(document.querySelector('[data-testid="custom-form"]')).toBeNull()
    await w.find('[data-action="create"]').trigger('click')
    const form = document.querySelector('[data-testid="custom-form"]')!
    expect(form).not.toBeNull()
    expect(form.closest('[role="dialog"]')).not.toBeNull()
    expect(form.closest('.vsch-dialog__panel')!.textContent).toContain('New event')
    w.unmount()
  })

  it('filters rows with the resourceSelect toolbar item', async () => {
    const w = mountScheduler({
      defaultEvents: shift,
      resources: workers,
      views: ['timelineWeek'],
      defaultView: 'timelineWeek',
      config: { toolbar: { layout: { start: ['title'], center: [], end: ['resourceSelect'] } } },
    })
    await flushPromises()
    const select = w.find('[data-action="resource-select"]')
    await select.find('button').trigger('click')
    expect(select.findAll('[role="option"]').map((o) => o.text())).toEqual([
      'All resources',
      'Asha',
      'Ben',
    ])
    expect(w.findAll('.vsch-tl__row').length).toBe(2)
    await select.find('[data-value="w2"]').trigger('click')
    expect(w.findAll('.vsch-tl__row').length).toBe(1)
    expect(w.emitted('resource-change')!.at(-1)![0]).toMatchObject({ selectedIds: ['w2'] })
    await select.find('button').trigger('click')
    await select.find('li[data-value=""]').trigger('click')
    expect(w.findAll('.vsch-tl__row').length).toBe(2)
    w.unmount()
  })

  it('hides resourceSelect when there are no resources', () => {
    const w = mountScheduler({
      config: { toolbar: { layout: { start: ['title'], center: [], end: ['resourceSelect'] } } },
    })
    expect(w.find('[data-action="resource-select"]').exists()).toBe(false)
    w.unmount()
  })

  it('shows row notes on hover and edits them through the note dialog', async () => {
    const w = mountScheduler({
      defaultEvents: shift,
      resources: workers,
      views: ['timelineWeek'],
      defaultView: 'timelineWeek',
      config: { resources: { notes: true } },
    })
    await flushPromises()
    const rows = w.findAll('.vsch-tl__row')
    expect(rows[0]!.find('.vsch-note__tip').text()).toBe('Prefers mornings')
    expect(rows[0]!.find('.vsch-resource-label__note').text()).toBe('Prefers mornings')
    expect(rows[1]!.find('.vsch-note__tip').exists()).toBe(false)

    await rows[1]!.find('.vsch-note__btn').trigger('click')
    const textarea = document.querySelector<HTMLTextAreaElement>('#vsch-note-text')!
    textarea.value = 'Off Fridays'
    textarea.dispatchEvent(new Event('input'))
    await nextTick()
    document.querySelector<HTMLButtonElement>('[data-action="save-note"]')!.click()
    await flushPromises()

    expect(w.emitted('resource-note-change')![0]![0]).toMatchObject({
      note: 'Off Fridays',
      oldNote: '',
      resource: { id: 'w2', note: 'Off Fridays' },
    })
    const updated = w.emitted('update:resources')!.at(-1)![0] as Array<{
      id: string
      note?: string
    }>
    expect(updated.find((r) => r.id === 'w2')!.note).toBe('Off Fridays')
    w.unmount()
  })

  it('renders no note buttons unless resources.notes is on', async () => {
    const w = mountScheduler({
      resources: workers,
      views: ['timelineWeek'],
      defaultView: 'timelineWeek',
    })
    await flushPromises()
    expect(w.find('.vsch-note').exists()).toBe(false)
    w.unmount()
  })
})
