import { onBeforeUnmount, onMounted, type Ref } from 'vue'
import type { DragState, SelectionState } from '../core/context'
import { onExternalDrag, type ExternalDragSession } from '../engine/externalDrag'
import { hitTest, type HitOptions, type HitPoint } from '../engine/hitTest'
import { moveEvent, resizeEvent, type DropTarget, type MutationOptions } from '../engine/mutations'
import type { EventInstance } from '../engine/normalize'
import { dayToString } from '../engine/days'
import { formatInstant } from '../engine/serialize'
import { instantOf } from '../engine/days'
import type { SchedulerDuration, SchedulerEvent, SchedulerEventDraft } from '../types/events'
import type { SchedulerCan } from './useSchedulerPermissions'

export interface DragChange {
  instance: EventInstance
  original: SchedulerEvent
  next: SchedulerEvent
  mode: 'move' | 'resize'
  delta: SchedulerDuration
  oldResourceId?: string
  newResourceId?: string
}

export interface InteractionOptions {
  root: Ref<HTMLElement | null>
  state: DragState
  getInstance(key: string): EventInstance | undefined
  can: SchedulerCan
  hitOptions(): HitOptions
  mutation(): MutationOptions & { minMinutes: number }
  enabled(): {
    drag: boolean
    resize: boolean
    select: boolean
    dateClick: boolean
    externalDrop: boolean
  }
  /** `false` when `candidate` may not be placed there (overlap, past). */
  placementAllowed(candidate: SchedulerEvent | SchedulerEventDraft): boolean
  onEventChange(change: DragChange): Promise<unknown> | void
  onSelect(selection: SelectionState, jsEvent: PointerEvent): void
  onDateClick(hit: HitPoint, jsEvent: PointerEvent): void
  onExternalDrop(draft: SchedulerEventDraft, hit: HitPoint): void
}

interface Pending {
  type: 'move' | 'resize' | 'select'
  pointerId: number
  pointerType: string
  x0: number
  y0: number
  hit0: HitPoint
  instance?: EventInstance
}

const MOUSE_THRESHOLD = 4
const TOUCH_CANCEL_DISTANCE = 10
const LONG_PRESS_MS = 300
const EXTERNAL_KEY = '__vsch_external__'

function sameDates(a: SchedulerEvent, b: SchedulerEvent): boolean {
  return (
    String(a.start) === String(b.start) &&
    String(a.end ?? '') === String(b.end ?? '') &&
    Boolean(a.allDay) === Boolean(b.allDay) &&
    a.resourceId === b.resourceId &&
    (a.resourceIds ?? []).join() === (b.resourceIds ?? []).join()
  )
}

/** Replace `from` with `to` in an event's resource assignment. Without `to` it is only removed. */
export function reassignResource(
  event: SchedulerEvent,
  from: string | undefined,
  to: string | undefined,
): SchedulerEvent {
  if (event.resourceIds?.length) {
    const ids = event.resourceIds.filter((id) => id !== from)
    if (to !== undefined && !ids.includes(to)) ids.push(to)
    return { ...event, resourceIds: ids.length ? ids : undefined }
  }
  return { ...event, resourceId: to }
}

/**
 * Pointer interactions for every view: moving and resizing events, selecting
 * ranges, clicking dates and receiving external drops. Mouse drags start after
 * a small movement; touch drags after a long press (so scrolling still works).
 */
export function useSchedulerInteractions(o: InteractionOptions) {
  let pending: Pending | null = null
  let lastHit: HitPoint | null = null
  let lastX = 0
  let lastY = 0
  let frame = 0
  let longPress: ReturnType<typeof setTimeout> | undefined
  let lastChange: DragChange | null = null

  const opts = () => o.hitOptions()

  function cleanup() {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('keydown', onKeydown, true)
    window.removeEventListener('touchmove', preventTouchScroll)
    if (longPress) clearTimeout(longPress)
    if (frame) cancelAnimationFrame(frame)
    longPress = undefined
    frame = 0
    pending = null
    lastHit = null
    lastChange = null
    o.state.active = false
  }

  function preventTouchScroll(e: TouchEvent) {
    if (o.state.active) e.preventDefault()
  }

  function suppressNextClick() {
    const stop = (e: MouseEvent) => {
      e.stopPropagation()
      e.preventDefault()
    }
    window.addEventListener('click', stop, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0)
  }

  function onPointerDown(e: PointerEvent) {
    if (pending) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (!target || target.closest('[data-vsch-no-drag]')) return
    // Native controls never start drags (event chips are role="button" divs, not <button>s).
    if (
      !target.closest('[data-vsch-event]') &&
      target.closest('button,input,select,textarea,a[href],label')
    )
      return
    const hit0 = hitTest(e.clientX, e.clientY, opts(), o.root.value)
    if (!hit0) return
    const enabled = o.enabled()
    const eventEl = target.closest<HTMLElement>('[data-vsch-event]')
    let next: Pending | null = null
    if (eventEl) {
      const instance = o.getInstance(eventEl.dataset.vschEvent ?? '')
      if (!instance || instance.recurring) return
      const resize = Boolean(target.closest('[data-vsch-resize]'))
      const allowed = resize
        ? enabled.resize && o.can('resize', instance.event)
        : enabled.drag && o.can('drag', instance.event)
      if (!allowed) return
      next = {
        type: resize ? 'resize' : 'move',
        instance,
        hit0,
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        x0: e.clientX,
        y0: e.clientY,
      }
    } else if (enabled.select || enabled.dateClick) {
      next = {
        type: 'select',
        hit0,
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        x0: e.clientX,
        y0: e.clientY,
      }
    }
    if (!next) return
    pending = next
    lastX = e.clientX
    lastY = e.clientY
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKeydown, true)
    if (e.pointerType === 'touch') {
      window.addEventListener('touchmove', preventTouchScroll, { passive: false })
      longPress = setTimeout(() => {
        longPress = undefined
        if (pending) activate()
      }, LONG_PRESS_MS)
    }
  }

  function activate() {
    if (!pending) return
    if (pending.type === 'select' && !o.enabled().select) return
    o.state.active = true
    update()
  }

  function onMove(e: PointerEvent) {
    if (!pending || e.pointerId !== pending.pointerId) return
    lastX = e.clientX
    lastY = e.clientY
    if (!o.state.active) {
      const distance = Math.hypot(e.clientX - pending.x0, e.clientY - pending.y0)
      if (pending.pointerType === 'touch') {
        // Moving before the long-press fires means the user is scrolling.
        if (longPress && distance > TOUCH_CANCEL_DISTANCE) cleanup()
        return
      }
      if (distance < MOUSE_THRESHOLD) return
      activate()
      return
    }
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        update()
      })
  }

  function autoScroll() {
    const scroller = o.root.value?.querySelector<HTMLElement>('[data-vsch-scroll]')
    if (!scroller) return
    const rect = scroller.getBoundingClientRect()
    const edge = 36
    if (lastY < rect.top + edge) scroller.scrollTop -= 14
    else if (lastY > rect.bottom - edge) scroller.scrollTop += 14
    if (lastX < rect.left + edge) scroller.scrollLeft -= 14
    else if (lastX > rect.right - edge) scroller.scrollLeft += 14
  }

  function update() {
    if (!pending || !o.state.active) return
    autoScroll()
    const hit = hitTest(lastX, lastY, opts(), o.root.value)
    if (!hit) return
    lastHit = hit
    if (pending.type === 'select') updateSelection(pending.hit0, hit)
    else updateEventDrag(pending, hit)
  }

  function updateSelection(a: HitPoint, b: HitPoint) {
    if (a.kind !== b.kind || a.resourceId !== b.resourceId) return
    const o2 = opts()
    if (a.kind === 'day') {
      o.state.selection = {
        startDay: Math.min(a.day, b.day),
        endDay: Math.max(a.day, b.day) + 1,
        startMinute: null,
        endMinute: null,
        allDay: true,
        resourceId: a.resourceId,
      }
      return
    }
    const snap = a.kind === 'timeline' ? o2.timelineSnapMinutes : o2.snapMinutes
    const p0 = a.day * 1440 + (a.minute ?? 0)
    const p1 = b.day * 1440 + (b.minute ?? 0)
    const lo = Math.min(p0, p1)
    const hi = Math.max(p0, p1) + snap
    const allDay = snap >= 1440
    o.state.selection = {
      startDay: Math.floor(lo / 1440),
      endDay: allDay ? Math.ceil(hi / 1440) : Math.floor(hi / 1440),
      startMinute: allDay ? null : lo % 1440,
      endMinute: allDay ? null : hi % 1440,
      allDay,
      resourceId: a.resourceId,
    }
  }

  function updateEventDrag(p: Pending, hit: HitPoint) {
    const instance = p.instance!
    const original = instance.event
    const a = p.hit0
    const delta: SchedulerDuration = {
      days: hit.day - a.day,
      minutes:
        a.minute !== null && hit.minute !== null && a.kind === hit.kind ? hit.minute - a.minute : 0,
    }
    let next: SchedulerEvent
    let newResourceId: string | undefined
    if (p.type === 'resize') {
      if (hit.kind !== a.kind) return
      next = resizeEvent(original, instance, delta, o.mutation())
    } else {
      let target: DropTarget = { kind: 'delta' }
      if (hit.kind === 'day' && hit.allDayRow && !instance.allDay)
        target = { kind: 'allDay', day: hit.day }
      else if (
        (hit.kind === 'time' || hit.kind === 'timeline') &&
        instance.allDay &&
        hit.minute !== null &&
        a.kind !== hit.kind
      )
        target = { kind: 'timed', point: { day: hit.day, minute: hit.minute } }
      next = moveEvent(original, instance, delta, target, o.mutation())
      if (hit.resourceId !== a.resourceId) {
        newResourceId = hit.resourceId
        next = reassignResource(next, a.resourceId, hit.resourceId)
      }
    }
    lastChange = {
      instance,
      original,
      next,
      mode: p.type as 'move' | 'resize',
      delta,
      oldResourceId:
        p.type === 'move' && hit.resourceId !== a.resourceId ? a.resourceId : undefined,
      newResourceId,
    }
    o.state.preview = {
      key: instance.key,
      eventId: original.id,
      event: next,
      mode: p.type as 'move' | 'resize',
      invalid: hit.disabled || !o.placementAllowed(next),
    }
  }

  async function onUp(e: PointerEvent) {
    if (!pending || e.pointerId !== pending.pointerId) return
    const p = pending
    const wasActive = o.state.active
    const change = lastChange
    const invalid = o.state.preview?.invalid ?? false
    const selection = o.state.selection
    cleanup()
    if (!wasActive) {
      if (p.type === 'select' && o.enabled().dateClick) o.onDateClick(p.hit0, e)
      return
    }
    suppressNextClick()
    if (p.type === 'select') {
      if (selection) o.onSelect(selection, e)
      return
    }
    try {
      if (change && !invalid && !sameDates(change.original, change.next))
        await o.onEventChange(change)
    } finally {
      o.state.preview = null
    }
  }

  function onCancel() {
    if (!pending) return
    cleanup()
    o.state.preview = null
    o.state.selection = null
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && pending) {
      e.stopPropagation()
      onCancel()
    }
  }

  // ---- external drops -------------------------------------------------------

  function externalPlacement(session: ExternalDragSession, hit: HitPoint): SchedulerEventDraft {
    const m = o.mutation()
    const base: SchedulerEventDraft = {
      ...session.draft,
      extendedProps: { ...session.draft.extendedProps },
    }
    if (hit.resourceId) {
      base.resourceId = hit.resourceId
      delete base.resourceIds
    }
    if (hit.minute === null || hit.allDayRow) {
      return { ...base, start: dayToString(hit.day), end: undefined, allDay: true }
    }
    const start = instantOf({ day: hit.day, minute: hit.minute }, m.zone)
    const end = start + session.durationMinutes * 60_000
    return {
      ...base,
      start: formatInstant(start, m.zone, 'floating'),
      end: formatInstant(end, m.zone, 'floating'),
      allDay: false,
    }
  }

  function onExternal(phase: 'move' | 'drop' | 'cancel', session: ExternalDragSession) {
    const allowed = o.enabled().externalDrop && o.can('create')
    if (!allowed) return
    if (phase === 'cancel') {
      o.state.preview = null
      return
    }
    const hit = hitTest(session.x, session.y, opts(), o.root.value)
    if (!hit || hit.disabled) {
      if (o.state.preview?.mode === 'external') o.state.preview = null
      return
    }
    const draft = externalPlacement(session, hit)
    const fits = o.placementAllowed(draft)
    if (phase === 'move') {
      o.state.preview = {
        key: EXTERNAL_KEY,
        eventId: EXTERNAL_KEY,
        event: { ...draft, id: EXTERNAL_KEY, title: draft.title ?? '' } as SchedulerEvent,
        mode: 'external',
        invalid: !fits,
      }
    } else {
      o.state.preview = null
      if (fits) o.onExternalDrop(draft, hit)
    }
  }

  let unsubscribe: (() => void) | undefined
  onMounted(() => {
    o.root.value?.addEventListener('pointerdown', onPointerDown)
    unsubscribe = onExternalDrag(onExternal)
  })
  onBeforeUnmount(() => {
    o.root.value?.removeEventListener('pointerdown', onPointerDown)
    unsubscribe?.()
    cleanup()
  })

  return { cancel: onCancel, isDragging: () => o.state.active, lastHit: () => lastHit }
}

export const EXTERNAL_PREVIEW_KEY = EXTERNAL_KEY
