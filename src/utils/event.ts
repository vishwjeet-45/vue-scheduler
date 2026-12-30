import type { SchedulerEvent, SchedulerEventDraft } from '../types/events'
import type { SchedulerResource } from '../types/resources'
import type {
  SchedulerCategoryDefinition,
  SchedulerEventStyleConfig,
  SchedulerStatusDefinition,
} from '../types/scheduler'
import { generateId, getPath } from './helpers'

/** Copy an event, including nested arrays/objects one level deep, so mutations never leak. */
export function cloneEvent<T extends SchedulerEvent | SchedulerEventDraft>(event: T): T {
  const copy = { ...event }
  if (event.extendedProps) copy.extendedProps = { ...event.extendedProps }
  if (event.categories) copy.categories = [...event.categories]
  if (event.resourceIds) copy.resourceIds = [...event.resourceIds]
  if (event.classNames) copy.classNames = [...event.classNames]
  if (event.permissions) copy.permissions = { ...event.permissions }
  if (event.recurrence)
    copy.recurrence = {
      ...event.recurrence,
      ...(event.recurrence.daysOfWeek && { daysOfWeek: [...event.recurrence.daysOfWeek] }),
      ...(event.recurrence.exdates && { exdates: [...event.recurrence.exdates] }),
    }
  return copy
}

/**
 * Merge a patch into an event. `extendedProps` are merged key-by-key so
 * metadata the patch does not mention is preserved.
 */
export function mergeEvent<T extends SchedulerEvent>(base: T, patch: Partial<SchedulerEvent>): T {
  const merged = { ...base, ...patch } as T
  if (base.extendedProps || patch.extendedProps) {
    merged.extendedProps = { ...base.extendedProps, ...patch.extendedProps } as T['extendedProps']
  }
  merged.id = patch.id ?? base.id
  return merged
}

/** Copy of an event with a fresh id. */
export function duplicateEvent(event: SchedulerEvent, id: string = generateId()): SchedulerEvent {
  return { ...cloneEvent(event), id }
}

/** Ensure a draft has an id. */
export function materializeDraft(draft: SchedulerEventDraft): SchedulerEvent {
  return { ...cloneEvent(draft), id: draft.id ?? generateId() } as SchedulerEvent
}

/** Read a field: top-level first, then `extendedProps`. Dotted paths are supported. */
export function getEventField(event: SchedulerEvent, path: string): unknown {
  const direct = getPath(event, path)
  if (direct !== undefined) return direct
  return getPath(event.extendedProps, path.startsWith('extendedProps.') ? path.slice(14) : path)
}

export function getEventResourceIds(
  event: Pick<SchedulerEvent, 'resourceId' | 'resourceIds'>,
): string[] {
  if (event.resourceIds?.length) return event.resourceIds
  return event.resourceId ? [event.resourceId] : []
}

export function getEventCategories(event: SchedulerEvent): string[] {
  const list = event.categories ? [...event.categories] : []
  if (event.category && !list.includes(event.category)) list.unshift(event.category)
  return list
}

export interface ColorLookups {
  statuses: Map<string, SchedulerStatusDefinition>
  categories: Map<string, SchedulerCategoryDefinition>
  resources: Map<string, SchedulerResource>
}

export function buildColorLookups(
  statuses: readonly SchedulerStatusDefinition[],
  categories: readonly SchedulerCategoryDefinition[],
  resources: readonly SchedulerResource[],
): ColorLookups {
  return {
    statuses: new Map(statuses.map((s) => [s.value, s])),
    categories: new Map(categories.map((c) => [c.value, c])),
    resources: new Map(resources.map((r) => [r.id, r])),
  }
}

export interface ResolvedEventColors {
  backgroundColor?: string
  borderColor?: string
  textColor?: string
}

/**
 * Colours for an event. Explicit colours on the event always win; otherwise
 * the `colorBy` source is used, then the other sources as fallbacks.
 */
export function resolveEventColors(
  event: SchedulerEvent,
  colorBy: SchedulerEventStyleConfig['colorBy'],
  lookups: ColorLookups,
): ResolvedEventColors {
  const status = event.status ? lookups.statuses.get(event.status) : undefined
  const category = getEventCategories(event)
    .map((c) => lookups.categories.get(c))
    .find(Boolean)
  const resourceId = getEventResourceIds(event)[0]
  const resource = resourceId ? lookups.resources.get(resourceId) : undefined
  const sources: Record<string, { color?: string; textColor?: string } | undefined> = {
    status,
    category,
    resource: resource ? { color: resource.color } : undefined,
  }
  const order =
    colorBy === 'event'
      ? ['status', 'category', 'resource']
      : [colorBy, 'status', 'category', 'resource']
  const source = order.map((key) => sources[key]).find((s) => s?.color)
  const background = event.backgroundColor ?? source?.color
  return {
    backgroundColor: background,
    borderColor: event.borderColor ?? event.backgroundColor ?? source?.color,
    textColor:
      event.textColor ??
      source?.textColor ??
      (background ? readableTextColor(background) : undefined),
  }
}

/** Black or white, whichever has better WCAG contrast on `hex`. Non-hex colours return undefined. */
export function readableTextColor(color: string): string | undefined {
  const m = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(color.trim())
  if (!m) return undefined
  let hex = m[1]!
  if (hex.length === 3)
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('')
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  // Contrast vs white = 1.05 / (L + .05); vs black = (L + .05) / .05
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.05 ? '#ffffff' : '#111827'
}

export function replaceById<T extends { id: string }>(list: readonly T[], item: T): T[] {
  let found = false
  const next = list.map((existing) => {
    if (existing.id !== item.id) return existing
    found = true
    return item
  })
  return found ? next : [...list, item]
}

export function removeById<T extends { id: string }>(list: readonly T[], id: string): T[] {
  return list.filter((item) => item.id !== id)
}

export function findById<T extends { id: string }>(list: readonly T[], id: string): T | undefined {
  return list.find((item) => item.id === id)
}
