import type { SchedulerEventDraft } from '../types/events'

/** A drag that started outside any scheduler (see `useExternalDraggable`). */
export interface ExternalDragSession {
  draft: SchedulerEventDraft
  /** Duration (minutes) for timed drops. */
  durationMinutes: number
  x: number
  y: number
}

export type ExternalDragPhase = 'move' | 'drop' | 'cancel'
export type ExternalDragListener = (phase: ExternalDragPhase, session: ExternalDragSession) => void

/**
 * Tiny page-wide bus, so an item can be dragged from anywhere onto any
 * scheduler instance. Schedulers subscribe while mounted.
 */
const listeners = new Set<ExternalDragListener>()

export function onExternalDrag(listener: ExternalDragListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function emitExternalDrag(phase: ExternalDragPhase, session: ExternalDragSession): void {
  listeners.forEach((listener) => listener(phase, session))
}
