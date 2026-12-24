import type { SchedulerValidationErrors } from '../types/api'
import type { SchedulerEvent, SchedulerEventDraft } from '../types/events'
import type { SchedulerMessages } from '../types/i18n'
import type { SchedulerEventFormConfig, SchedulerResolvedConfig } from '../types/scheduler'
import { isValidDateInput, isValidTimeZone, toComparable } from './date'

export interface SchedulerConfigIssue {
  level: 'error' | 'warning'
  path: string
  message: string
}

const DURATION_RE = /^\d{1,3}:\d{2}(:\d{2})?$/

export interface ConfigValidationContext {
  /** View names (and aliases) the engine supports. */
  availableViews: Set<string>
  timezone?: string
}

/** Validate a resolved configuration. Returns issues instead of throwing. */
export function validateConfig(
  config: SchedulerResolvedConfig,
  ctx: ConfigValidationContext,
): SchedulerConfigIssue[] {
  const issues: SchedulerConfigIssue[] = []
  const add = (level: SchedulerConfigIssue['level'], path: string, message: string) =>
    issues.push({ level, path, message })

  if (!config.views.length) add('error', 'views', 'At least one view must be enabled.')
  for (const view of config.views) {
    if (!ctx.availableViews.has(view))
      add('warning', 'views', `Unknown view "${view}". It has been disabled.`)
  }
  if (!config.views.includes(config.defaultView)) {
    add(
      'warning',
      'defaultView',
      `defaultView "${config.defaultView}" is not in \`views\`; the first enabled view is used.`,
    )
  }
  const cal = config.calendar
  for (const key of ['slotDuration', 'slotMinTime', 'slotMaxTime', 'scrollTime'] as const) {
    if (!DURATION_RE.test(cal[key]))
      add('error', `calendar.${key}`, `"${cal[key]}" is not a valid duration (HH:mm[:ss]).`)
  }
  for (const key of ['slotLabelInterval', 'snapDuration'] as const) {
    const value = cal[key]
    if (value !== undefined && !DURATION_RE.test(value))
      add('error', `calendar.${key}`, `"${value}" is not a valid duration (HH:mm[:ss]).`)
  }
  if (
    DURATION_RE.test(cal.slotMinTime) &&
    DURATION_RE.test(cal.slotMaxTime) &&
    toMinutes(cal.slotMinTime) >= toMinutes(cal.slotMaxTime)
  ) {
    add('error', 'calendar.slotMaxTime', 'slotMaxTime must be later than slotMinTime.')
  }
  if (
    cal.firstDay !== undefined &&
    (cal.firstDay < 0 || cal.firstDay > 6 || !Number.isInteger(cal.firstDay))
  ) {
    add(
      'error',
      'calendar.firstDay',
      'firstDay must be an integer between 0 (Sunday) and 6 (Saturday).',
    )
  }
  if (typeof cal.dayMaxEvents === 'number' && cal.dayMaxEvents < 1) {
    add('error', 'calendar.dayMaxEvents', 'dayMaxEvents must be at least 1.')
  }
  if (cal.customRange.days < 1)
    add('error', 'calendar.customRange.days', 'customRange.days must be at least 1.')
  if (ctx.timezone && !isValidTimeZone(ctx.timezone)) {
    add('error', 'timezone', `Timezone "${ctx.timezone}" is not supported by this runtime.`)
  }
  const { mobile, tablet } = config.responsive.breakpoints
  if (mobile >= tablet)
    add(
      'warning',
      'responsive.breakpoints',
      'The mobile breakpoint should be smaller than the tablet breakpoint.',
    )
  const statusValues = new Set<string>()
  for (const status of config.statuses) {
    if (statusValues.has(status.value))
      add('warning', 'statuses', `Duplicate status value "${status.value}".`)
    statusValues.add(status.value)
  }
  return issues
}

function toMinutes(duration: string): number {
  const [h = 0, m = 0] = duration.split(':').map(Number)
  return h * 60 + m
}

/** Structural validation of an event supplied by the application. */
export function validateEvent(event: unknown): string[] {
  const problems: string[] = []
  if (typeof event !== 'object' || event === null) return ['Event must be an object.']
  const e = event as Partial<SchedulerEvent>
  if (typeof e.id !== 'string' || !e.id) problems.push('`id` must be a non-empty string.')
  if (typeof e.title !== 'string') problems.push('`title` must be a string.')
  if (!e.recurrence && !isValidDateInput(e.start)) problems.push('`start` is missing or invalid.')
  if (e.end !== undefined && e.end !== null && !isValidDateInput(e.end))
    problems.push('`end` is invalid.')
  if (
    isValidDateInput(e.start) &&
    e.end &&
    isValidDateInput(e.end) &&
    toComparable(e.end) < toComparable(e.start)
  ) {
    problems.push('`end` is before `start`.')
  }
  return problems
}

/** Ids that occur more than once. */
export function findDuplicateIds(events: readonly { id: string }[]): string[] {
  const seen = new Set<string>()
  const dupes = new Set<string>()
  for (const { id } of events) {
    if (seen.has(id)) dupes.add(id)
    seen.add(id)
  }
  return [...dupes]
}

/** Validate a draft from the event form. Returns field → messages. */
export function validateEventDraft(
  draft: SchedulerEventDraft,
  form: SchedulerEventFormConfig,
  messages: Pick<SchedulerMessages, 'required' | 'endBeforeStart' | 'invalidDate'>,
): SchedulerValidationErrors {
  const errors: SchedulerValidationErrors = {}
  const push = (field: string, message: string) => (errors[field] ??= []).push(message)
  const valueOf: Record<string, unknown> = {
    title: draft.title?.trim(),
    start: draft.start,
    end: draft.end,
    description: draft.description,
    location: draft.location,
    status: draft.status,
    category: draft.category,
    resource: draft.resourceId ?? draft.resourceIds?.[0],
    color: draft.backgroundColor,
  }
  for (const field of form.required) {
    const value = valueOf[field]
    if (value === undefined || value === null || value === '') push(field, messages.required)
  }
  if (draft.start !== undefined && draft.start !== '' && !isValidDateInput(draft.start))
    push('start', messages.invalidDate)
  if (draft.end !== undefined && draft.end !== null && draft.end !== '') {
    if (!isValidDateInput(draft.end)) push('end', messages.invalidDate)
    else if (isValidDateInput(draft.start)) {
      const start = toComparable(draft.start)
      const end = toComparable(draft.end)
      if (draft.allDay ? end < start : end <= start) push('end', messages.endBeforeStart)
    }
  }
  const custom = form.validate?.(draft)
  if (custom)
    for (const [field, list] of Object.entries(custom)) list.forEach((m) => push(field, m))
  return errors
}
