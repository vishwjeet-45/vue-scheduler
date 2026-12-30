import { inject, type ComputedRef, type InjectionKey, type Slots } from 'vue'
import type { InternalCalendarEngine } from '../engine/engine'
import type { EventInstance } from '../engine/normalize'
import type { SchedulerEvent } from '../types/events'
import type { SchedulerResource } from '../types/resources'
import type { SchedulerBreakpoint, SchedulerResolvedConfig } from '../types/scheduler'
import type { SchedulerCan } from '../composables/useSchedulerPermissions'
import type { SchedulerI18n } from '../composables/useSchedulerI18n'
import type { ResolvedEventColors } from '../utils/event'

export interface DragPreview {
  key: string
  eventId: string
  event: SchedulerEvent
  mode: 'move' | 'resize' | 'external'
  /** Dropping here is not allowed (e.g. unavailable resource). */
  invalid: boolean
}

export interface SelectionState {
  startDay: number
  /** Exclusive. */
  endDay: number
  startMinute: number | null
  endMinute: number | null
  allDay: boolean
  resourceId?: string
}

export interface DragState {
  active: boolean
  preview: DragPreview | null
  selection: SelectionState | null
}

/** Shared state provided by <Scheduler> to its internal views and sub-components. */
export interface SchedulerContext {
  engine: InternalCalendarEngine
  config: ComputedRef<SchedulerResolvedConfig>
  i18n: SchedulerI18n
  can: SchedulerCan
  slots: Slots
  /** Resources shown as rows/columns in resource views (after filtering). */
  visibleResources: ComputedRef<readonly SchedulerResource[]>
  resourceById: ComputedRef<Map<string, SchedulerResource>>
  drag: DragState
  breakpoint: ComputedRef<SchedulerBreakpoint>
  rtl: ComputedRef<boolean>
  colorsOf(event: SchedulerEvent): ResolvedEventColors
  /** Formatted time; `withEnd` adds the end time. */
  timeText(instance: EventInstance, withEnd?: boolean): string
  ariaLabel(instance: EventInstance): string
  statusLabel(value: string | undefined): string | undefined
  /** Instances currently rendered, by key. */
  instanceByKey: ComputedRef<Map<string, EventInstance>>
  onEventClick(instance: EventInstance, jsEvent: MouseEvent | KeyboardEvent): void
  onEventDoubleClick(instance: EventInstance, jsEvent: MouseEvent): void
  onEventKeydown(instance: EventInstance, jsEvent: KeyboardEvent): void
  onMoreClick(day: number, instances: EventInstance[], anchor: HTMLElement): void
  navigateToDay(day: number): void
  /** Booked hours of the displayed week(s), and the weekly limit when one week is shown. */
  hoursOf(resource: SchedulerResource): { hours: number; limit?: number; over: boolean }
  /** Whether the start of new events must lie in the future (`interactions.preventPast`). */
  preventPast: ComputedRef<boolean>
  /** Open the "delete all" dialog of a resource row / column (`resources.bulkDelete`). */
  openResourceDelete(resource: SchedulerResource): void
  /** Open the note dialog of a resource row / column (`resources.notes`). */
  openResourceNote(resource: SchedulerResource): void
}

export const SCHEDULER_CONTEXT: InjectionKey<SchedulerContext> = Symbol('vue-scheduler')

/** Access the scheduler context. Throws when used outside <Scheduler>. */
export function useSchedulerContext(): SchedulerContext {
  const ctx = inject(SCHEDULER_CONTEXT, null)
  if (!ctx) throw new Error('[vue-scheduler] This component must be rendered inside <Scheduler>.')
  return ctx
}

/** Like `useSchedulerContext` but returns `null` outside a scheduler (for standalone components). */
export function useOptionalSchedulerContext(): SchedulerContext | null {
  return inject(SCHEDULER_CONTEXT, null)
}
