import { onBeforeUnmount, onMounted, type Ref } from 'vue'
import { emitExternalDrag, type ExternalDragSession } from '../engine/externalDrag'
import type { SchedulerEventDraft } from '../types/events'

export interface ExternalDraggableOptions {
  /** Event created when the element is dropped on a scheduler. */
  draft: () => SchedulerEventDraft
  /** Duration in minutes for drops on time slots. Default `60`. */
  duration?: number
  /** Class added to the floating drag ghost. */
  ghostClass?: string
}

/**
 * Make any element draggable onto a <Scheduler> (with
 * `interactions.externalDrop` enabled). On drop the scheduler emits
 * `event-receive` and creates the event.
 */
export function useExternalDraggable(
  el: Ref<HTMLElement | null>,
  options: ExternalDraggableOptions,
) {
  let session: ExternalDragSession | null = null
  let startX = 0
  let startY = 0
  let pointerId = -1
  let ghost: HTMLElement | null = null

  function moveGhost(x: number, y: number) {
    if (ghost) ghost.style.transform = `translate(${x + 12}px, ${y + 12}px)`
  }

  function onDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    pointerId = e.pointerId
    startX = e.clientX
    startY = e.clientY
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
  }

  function onMove(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    if (!session) {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) < 4) return
      const draft = options.draft()
      session = { draft, durationMinutes: options.duration ?? 60, x: e.clientX, y: e.clientY }
      // A minimal floating label that follows the pointer (removed on drop).
      ghost = document.createElement('div')
      ghost.className = `vsch-drag-ghost ${options.ghostClass ?? ''}`.trim()
      ghost.textContent = draft.title ?? ''
      ghost.setAttribute('aria-hidden', 'true')
      document.body.appendChild(ghost)
    }
    e.preventDefault()
    session.x = e.clientX
    session.y = e.clientY
    moveGhost(e.clientX, e.clientY)
    emitExternalDrag('move', session)
  }

  function end(phase: 'drop' | 'cancel', e?: PointerEvent) {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    if (session) {
      if (e) {
        session.x = e.clientX
        session.y = e.clientY
      }
      emitExternalDrag(phase, session)
    }
    ghost?.remove()
    ghost = null
    session = null
  }

  const onUp = (e: PointerEvent) => e.pointerId === pointerId && end('drop', e)
  const onCancel = () => end('cancel')

  onMounted(() => {
    el.value?.addEventListener('pointerdown', onDown)
    if (el.value) el.value.style.touchAction = 'none'
  })
  onBeforeUnmount(() => {
    el.value?.removeEventListener('pointerdown', onDown)
    end('cancel')
  })
}
