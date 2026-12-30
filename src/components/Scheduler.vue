<script setup lang="ts">
import {
  computed,
  inject,
  onBeforeUnmount,
  nextTick,
  onMounted,
  provide,
  reactive,
  ref,
  useSlots,
  watch,
} from 'vue'
import { createDefaultConfig } from '../core/defaults'
import {
  SCHEDULER_CONTEXT,
  type DragState,
  type SchedulerContext,
  type SelectionState,
} from '../core/context'
import { GLOBAL_OPTIONS } from '../core/global'
import { findOverlap } from '../engine/overlap'
import { formatHours, hoursByResource, withinBusinessHours } from '../engine/hours'
import { moveEvent } from '../engine/mutations'
import { firstInstance, movesIntoPast, planResourceDelete } from '../engine/past'
import {
  instancesToRows,
  rowsToDrafts,
  templateRows,
  type ImportProblem,
  type TransferLabels,
} from '../engine/transfer'
import { createCalendarEngine } from '../engine/engine'
import {
  instantOf,
  dayFromString,
  dayToString,
  parseTimeOfDay,
  startOfDayInstant,
  startOfWeek,
  wallPointOf,
  ymdFromDay,
} from '../engine/days'
import type { HitPoint } from '../engine/hitTest'
import type { EventInstance } from '../engine/normalize'
import { expandRecurrence, parseDay, parseInstant } from '../engine/normalize'
import { detectDateStyle, formatInstant } from '../engine/serialize'
import { isResourceView, resolveViewName, VIEW_ALIASES, VIEW_DEFINITIONS } from '../engine/views'
import { useSchedulerBreakpoint } from '../composables/useSchedulerBreakpoint'
import { useSchedulerEvents } from '../composables/useSchedulerEvents'
import { useSchedulerFilters } from '../composables/useSchedulerFilters'
import { useSchedulerI18n } from '../composables/useSchedulerI18n'
import { useSchedulerInteractions, type DragChange } from '../composables/useSchedulerInteractions'
import { createPermissionChecker } from '../composables/useSchedulerPermissions'
import { useSchedulerResources } from '../composables/useSchedulerResources'
import { useSchedulerTheme } from '../composables/useSchedulerTheme'
import type {
  SchedulerApiSuccessPayload,
  SchedulerDataProvider,
  SchedulerValidationErrors,
} from '../types/api'
import type {
  SchedulerDateClickPayload,
  SchedulerDateInput,
  SchedulerDateSelectPayload,
  SchedulerDatesChangePayload,
  SchedulerDeleteScope,
  SchedulerEvent,
  SchedulerEventChangePayload,
  SchedulerEventClickPayload,
  SchedulerEventCreatePayload,
  SchedulerEventDeletePayload,
  SchedulerEventDraft,
  SchedulerEventsCreatePayload,
  SchedulerEventsDeletePayload,
  SchedulerHoursExceededPayload,
  SchedulerPermissionMap,
  SchedulerViewChangePayload,
} from '../types/events'
import type { SchedulerFilterChangePayload, SchedulerFilterDefinition } from '../types/filters'
import type { SchedulerMessages } from '../types/i18n'
import type {
  SchedulerResource,
  SchedulerResourceChangePayload,
  SchedulerResourceNoteChangePayload,
} from '../types/resources'
import type {
  SchedulerBuiltinView,
  SchedulerCategoryDefinition,
  SchedulerConfig,
  SchedulerErrorPayload,
  SchedulerExpose,
  SchedulerPermissionResolver,
  SchedulerResolvedConfig,
  SchedulerStatusDefinition,
  SchedulerViewName,
} from '../types/scheduler'
import type { SchedulerTheme } from '../types/theme'
import type { SchedulerToolbarSlotProps } from '../types/slots'
import { addMinutesToInputValue, isDateOnly, toInputValue } from '../utils/date'
import {
  buildColorLookups,
  cloneEvent,
  duplicateEvent,
  findById,
  getEventCategories,
  getEventField,
  getEventResourceIds,
  mergeEvent,
  resolveEventColors,
} from '../utils/event'
import { toCsv, type SchedulerCell } from '../utils/csv'
import { debounce, deepMerge, generateId, toCssLength, warn } from '../utils/helpers'
import { downloadFile, printTable } from '../utils/output'
import { writeXlsx } from '../utils/xlsx'
import { validateConfig, type SchedulerConfigIssue } from '../utils/validation'
import DayGridView from '../views/DayGridView.vue'
import ListView from '../views/ListView.vue'
import TimeGridView from '../views/TimeGridView.vue'
import TimelineView from '../views/TimelineView.vue'
import YearView from '../views/YearView.vue'
import EventChip from '../views/EventChip.vue'
import SchedulerDialog from './SchedulerDialog.vue'
import SchedulerEmptyState from './SchedulerEmptyState.vue'
import SchedulerErrorState from './SchedulerErrorState.vue'
import SchedulerEventDetails from './SchedulerEventDetails.vue'
import SchedulerEventModal from './SchedulerEventModal.vue'
import SchedulerIcon from './SchedulerIcon.vue'
import SchedulerImportDialog from './SchedulerImportDialog.vue'
import SchedulerFilters from './SchedulerFilters.vue'
import SchedulerLegend from './SchedulerLegend.vue'
import SchedulerLoading from './SchedulerLoading.vue'
import SchedulerMiniCalendar from './SchedulerMiniCalendar.vue'
import SchedulerResourceList from './SchedulerResourceList.vue'
import SchedulerSidebar from './SchedulerSidebar.vue'
import SchedulerToolbar from './SchedulerToolbar.vue'

defineOptions({ name: 'Scheduler' })

const props = withDefaults(
  defineProps<{
    /** Controlled events. Use with `v-model:events` or update them in your handlers. */
    events?: SchedulerEvent[]
    /** Initial events for internal state mode (ignored when `events` is set). */
    defaultEvents?: SchedulerEvent[]
    /** Controlled resources. */
    resources?: SchedulerResource[]
    config?: SchedulerConfig
    views?: SchedulerViewName[]
    defaultView?: SchedulerViewName
    /** Controlled current view (`v-model:view`). */
    view?: SchedulerViewName
    initialDate?: SchedulerDateInput
    filters?: SchedulerFilterDefinition[]
    statuses?: SchedulerStatusDefinition[]
    categories?: SchedulerCategoryDefinition[]
    theme?: SchedulerTheme
    locale?: string
    /** `local` (default), `UTC` or an IANA name such as `Australia/Sydney`. */
    timezone?: string
    direction?: 'ltr' | 'rtl'
    editable?: boolean
    selectable?: boolean
    permissions?: Partial<SchedulerPermissionMap>
    permissionResolver?: SchedulerPermissionResolver
    /** Backend integration. All operations optional. */
    dataProvider?: SchedulerDataProvider
    messages?: Partial<SchedulerMessages>
    /** External loading flag (e.g. while your own store loads). */
    loading?: boolean
    height?: string | number
  }>(),
  { editable: undefined, selectable: undefined, loading: false },
)

const emit = defineEmits<{
  'update:events': [events: SchedulerEvent[]]
  'update:resources': [resources: SchedulerResource[]]
  'update:view': [view: SchedulerViewName]
  'date-click': [payload: SchedulerDateClickPayload]
  'date-select': [payload: SchedulerDateSelectPayload]
  'event-click': [payload: SchedulerEventClickPayload]
  'event-dblclick': [payload: SchedulerEventClickPayload]
  'event-create': [payload: SchedulerEventCreatePayload]
  'event-update': [payload: SchedulerEventChangePayload]
  'event-delete': [payload: SchedulerEventDeletePayload]
  /** All events of a resource were deleted (in addition to one `event-delete` each). */
  'events-delete': [payload: SchedulerEventsDeletePayload]
  /** A week was copied (in addition to one `event-create` each). */
  'week-copy': [payload: SchedulerEventsCreatePayload]
  /** A file was imported (in addition to one `event-create` each). */
  'events-import': [payload: SchedulerEventsCreatePayload]
  /** A change gave a resource more booked hours in a week than allowed. */
  'hours-exceeded': [payload: SchedulerHoursExceededPayload]
  'event-drop': [payload: SchedulerEventChangePayload]
  'event-resize': [payload: SchedulerEventChangePayload]
  'event-receive': [payload: SchedulerEventCreatePayload]
  'view-change': [payload: SchedulerViewChangePayload]
  'dates-change': [payload: SchedulerDatesChangePayload]
  'resource-change': [payload: SchedulerResourceChangePayload]
  'resource-note-change': [payload: SchedulerResourceNoteChangePayload]
  'filter-change': [payload: SchedulerFilterChangePayload]
  loading: [loading: boolean]
  error: [payload: SchedulerErrorPayload]
  'api-success': [payload: SchedulerApiSuccessPayload]
  'config-issues': [issues: SchedulerConfigIssue[]]
}>()

const slots = useSlots()
const global = inject(GLOBAL_OPTIONS, {})

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const i18n = useSchedulerI18n(
  () => props.locale ?? global.locale ?? 'en',
  () => props.messages,
)

const config = computed<SchedulerResolvedConfig>(() => {
  const shortcuts: SchedulerConfig = {
    views: props.views,
    defaultView: props.defaultView,
    statuses: props.statuses,
    categories: props.categories,
    permissions: props.permissions,
    calendar: props.height !== undefined ? { height: props.height } : undefined,
  }
  const merged = deepMerge(createDefaultConfig(), global.defaults, props.config, shortcuts)
  const views = [
    ...new Set(
      merged.views
        .map((v) => resolveViewName(v))
        .filter((v): v is SchedulerBuiltinView => v !== null),
    ),
  ]
  const def = resolveViewName(merged.defaultView)
  merged.views = views.length ? views : ['week']
  merged.defaultView = def && merged.views.includes(def) ? def : merged.views[0]!
  merged.calendar.hour12 ??= i18n.definition.value?.hour12
  merged.calendar.firstDay ??= i18n.definition.value?.firstDay ?? 0
  return merged
})

// Validation (warnings are logged once per message).
const ALL_VIEW_NAMES = new Set([...Object.keys(VIEW_DEFINITIONS), ...Object.keys(VIEW_ALIASES)])
const reported = new Set<string>()
const timezone = computed(() => props.timezone ?? global.timezone ?? 'local')
watch(
  () => [props.config, props.views, props.defaultView, props.timezone],
  () => {
    const requested = deepMerge(createDefaultConfig(), global.defaults, props.config, {
      views: props.views,
      defaultView: props.defaultView,
    })
    const issues = validateConfig(
      { ...config.value, views: requested.views, defaultView: requested.defaultView },
      { availableViews: ALL_VIEW_NAMES, timezone: timezone.value },
    )
    for (const issue of issues) {
      const key = `${issue.path}:${issue.message}`
      if (!reported.has(key)) {
        reported.add(key)
        warn(`${issue.path}: ${issue.message}`)
      }
    }
    if (issues.length) emit('config-issues', issues)
  },
  { immediate: true, deep: true },
)

const rtl = computed(() => (props.direction ?? i18n.direction.value) === 'rtl')

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------
const initialView =
  resolveViewName(props.view ?? config.value.defaultView) ?? config.value.defaultView
const engine = createCalendarEngine({
  view: () => resolveViewName(props.view ?? '') ?? (initialView as SchedulerBuiltinView),
  timeZone: () => timezone.value,
  locale: () => i18n.intlLocale.value,
  firstDay: () => config.value.calendar.firstDay ?? 0,
  calendar: () => config.value.calendar,
  monthNames: () => i18n.messages.value.monthNames,
  dayNames: () => i18n.messages.value.dayNames,
  initialDate: props.initialDate ?? config.value.initialDate,
})
onBeforeUnmount(() => engine.dispose())
const currentView = computed(() => engine.state.view)

// ---------------------------------------------------------------------------
// State: filters, events, resources
// ---------------------------------------------------------------------------
const filterStore = useSchedulerFilters({
  definitions: () => props.filters ?? [],
  searchFields: () => config.value.searchFields,
  serverSearch: () => Boolean(config.value.api.serverSearch),
  resourceTitles: (event) =>
    getEventResourceIds(event).map((id) => resourceStore.byId.value.get(id)?.title ?? ''),
  eventDays: (event) => {
    const inst = engine.normalizer.one(event, {
      zone: engine.zone.value,
      defaultTimedMinutes: config.value.calendar.defaultEventDuration,
    })
    return inst ? { start: inst.startDay, end: inst.endDay } : null
  },
})

const externalLoading = ref(false)
const store = useSchedulerEvents({
  controlled: () => props.events,
  initial: () => props.defaultEvents,
  provider: () => props.dataProvider,
  api: () => config.value.api,
  serverQuery: () => ({
    filters: { ...filterStore.serverFilters.value },
    search: config.value.api.serverSearch
      ? filterStore.search.value.trim() || undefined
      : undefined,
  }),
  onCommit: (list) => emit('update:events', list),
  onError: (payload) => emit('error', payload),
  onSuccess: (payload) => emit('api-success', payload),
  onLoading: (value) => {
    externalLoading.value = value
    emit('loading', value)
  },
})

const resourceStore = useSchedulerResources({
  controlled: () => props.resources,
  provider: () => props.dataProvider,
  api: () => config.value.api,
  onCommit: (list) => emit('update:resources', list),
  onError: (payload) => emit('error', payload),
  onSuccess: (payload) => emit('api-success', payload),
})

const visibleResources = computed(() => {
  const ids = filterStore.selectedResourceIds.value
  const all = resourceStore.resources.value
  return ids.length ? all.filter((r) => ids.includes(r.id)) : all
})

const can = createPermissionChecker({
  permissions: () => config.value.permissions,
  interactions: () => config.value.interactions,
  resolver: () => props.permissionResolver,
  editable: () => props.editable,
  selectable: () => props.selectable,
})

// ---------------------------------------------------------------------------
// Rendering data
// ---------------------------------------------------------------------------
const drag = reactive<DragState>({ active: false, preview: null, selection: null })
const filteredEvents = computed(() => filterStore.apply(store.events.value))
const displayEvents = computed<readonly SchedulerEvent[]>(() => {
  const p = drag.preview
  if (!p) return filteredEvents.value
  if (p.mode === 'external') return [...filteredEvents.value, p.event]
  return filteredEvents.value.map((e) => (e.id === p.eventId ? p.event : e))
})
const instances = computed(() => engine.normalize(displayEvents.value))

const normalizeOptions = () => ({
  zone: engine.zone.value,
  defaultTimedMinutes: config.value.calendar.defaultEventDuration,
})

// Overlap prevention (interactions.preventOverlap or `overlap: false` on events).
const overlapRulesActive = computed(
  () =>
    config.value.interactions.preventOverlap || store.events.value.some((e) => e.overlap === false),
)
/** Cancelled events and the like do not take up time. */
function isInactive(event: SchedulerEvent | SchedulerEventDraft): boolean {
  const list = config.value.inactiveStatuses
  return list.length > 0 && list.includes(String(getEventField(event as SchedulerEvent, 'status')))
}
function overlapAllowed(
  candidate: SchedulerEvent | SchedulerEventDraft,
  events: readonly SchedulerEvent[] = store.events.value,
): boolean {
  if (isInactive(candidate)) return true
  if (!overlapRulesActive.value && candidate.overlap !== false) return true
  const o = normalizeOptions()
  const probe = { ...candidate, id: candidate.id ?? '__vsch_candidate__' } as SchedulerEvent
  const first = firstInstance(probe, o)
  if (!first) return true
  // A series is checked one year ahead.
  const own = probe.recurrence
    ? expandRecurrence(probe, first.startDay, first.startDay + 366, o)
    : [first]
  const others = engine.normalizer.normalize(
    config.value.inactiveStatuses.length ? events.filter((e) => !isInactive(e)) : events,
    first.startDay - 1,
    own[own.length - 1]!.endDay + 1,
    o,
  )
  const rules = { preventAll: config.value.interactions.preventOverlap }
  return !own.some((inst) => findOverlap(inst, others, rules))
}

// Past prevention (interactions.preventPast).
const preventPast = computed(() => config.value.interactions.preventPast)
const originalOf = (candidate: SchedulerEvent | SchedulerEventDraft) =>
  candidate.id ? findById(store.events.value, candidate.id) : undefined
function pastAllowed(
  candidate: SchedulerEvent | SchedulerEventDraft,
  original = originalOf(candidate),
): boolean {
  if (!preventPast.value) return true
  return !movesIntoPast(candidate as SchedulerEvent, original, Date.now(), normalizeOptions())
}

/** Start, end, repeat and resources, to tell whether an edit changes the booked time. */
function bookingKey(event: SchedulerEvent | SchedulerEventDraft): string {
  const first = firstInstance(event as SchedulerEvent, normalizeOptions())
  const { recurrence: r } = event
  return JSON.stringify([
    first?.start,
    first?.end,
    getEventResourceIds(event),
    r && [
      r.frequency ?? 'weekly',
      r.interval ?? 1,
      r.daysOfWeek,
      r.startTime,
      r.endTime,
      r.endRecur,
    ],
  ])
}

// Working hours (interactions.enforceBusinessHours).
function hoursAllowed(
  candidate: SchedulerEvent | SchedulerEventDraft,
  original = originalOf(candidate),
): boolean {
  if (!config.value.interactions.enforceBusinessHours || isInactive(candidate)) return true
  // An event that is already outside can still be edited.
  if (original && bookingKey(original) === bookingKey(candidate)) return true
  const o = normalizeOptions()
  const event = { ...candidate, id: candidate.id ?? '__vsch_candidate__' } as SchedulerEvent
  const first = firstInstance(event, o)
  if (!first) return true
  const own = event.recurrence
    ? expandRecurrence(event, first.startDay, first.startDay + 366, o)
    : [first]
  const ids = getEventResourceIds(event)
  const fallback = config.value.calendar.businessHours
  const sources = ids.length
    ? ids.map((id) => resourceStore.byId.value.get(id)?.businessHours ?? fallback)
    : [fallback]
  return sources.every((source) => own.every((inst) => withinBusinessHours(inst, source)))
}

interface PlacementOptions {
  original?: SchedulerEvent
  events?: readonly SchedulerEvent[]
}
/** Why an event may not be placed there, as form errors. */
function placementErrors(
  candidate: SchedulerEvent | SchedulerEventDraft,
  { original = originalOf(candidate), events }: PlacementOptions = {},
): SchedulerValidationErrors | null {
  if (!pastAllowed(candidate, original)) return { start: [i18n.t('pastNotAllowed')] }
  if (!hoursAllowed(candidate, original)) return { start: [i18n.t('outsideHours')] }
  if (!overlapAllowed(candidate, events)) return { _form: [i18n.t('overlapNotAllowed')] }
  return null
}
const placementAllowed = (candidate: SchedulerEvent | SchedulerEventDraft) =>
  !placementErrors(candidate)

// Booked hours per week (resources.showHours / maxWeeklyHours).
const weekStartOf = (day: number) => startOfWeek(day, config.value.calendar.firstDay ?? 0)
function weekHours(weekStart: number): Map<string, number> {
  const o = normalizeOptions()
  const active = store.events.value.filter((e) => !isInactive(e))
  return hoursByResource(
    engine.normalizer.normalize(active, weekStart, weekStart + 7, o),
    startOfDayInstant(weekStart, o.zone),
    startOfDayInstant(weekStart + 7, o.zone),
  )
}
const limitOf = (resource: SchedulerResource) =>
  resource.maxWeeklyHours ?? config.value.resources.maxWeeklyHours
const visibleWeeks = computed(() => {
  const { activeStart, activeEnd } = engine.range.value
  const out: Array<Map<string, number>> = []
  for (let w = weekStartOf(activeStart); w < activeEnd; w += 7) out.push(weekHours(w))
  return out
})
function hoursOf(resource: SchedulerResource) {
  const weeks = visibleWeeks.value.map((w) => w.get(resource.id) ?? 0)
  const limit = limitOf(resource)
  return {
    hours: weeks.reduce((a, b) => a + b, 0),
    limit: weeks.length === 1 ? limit : undefined,
    over: limit !== undefined && weeks.some((h) => h > limit),
  }
}
/** Report resources that now exceed their weekly limit. Returns the message to show. */
async function checkHours(events: readonly SchedulerEvent[]): Promise<string> {
  // In controlled mode the change arrives through the `events` prop.
  await nextTick()
  const o = normalizeOptions()
  const checked = new Set<string>()
  const cache = new Map<number, Map<string, number>>()
  let message = ''
  for (const event of events) {
    const day = isInactive(event) ? undefined : firstInstance(event, o)?.startDay
    if (day === undefined) continue
    const week = weekStartOf(day)
    for (const id of getEventResourceIds(event)) {
      const resource = resourceStore.byId.value.get(id)
      const limit = resource && limitOf(resource)
      const key = `${id}@${week}`
      if (!resource || limit === undefined || checked.has(key)) continue
      checked.add(key)
      if (!cache.has(week)) cache.set(week, weekHours(week))
      const hours = cache.get(week)!.get(id) ?? 0
      if (hours <= limit) continue
      emit('hours-exceeded', { resource, hours, limit, weekStart: dayToString(week) })
      message ||= i18n.t('hoursExceeded', {
        title: resource.title,
        hours: formatHours(hours),
        limit: formatHours(limit),
      })
    }
  }
  return message
}
async function warnHours(event: SchedulerEvent, before?: SchedulerEvent) {
  if (before && bookingKey(before) === bookingKey(event)) return
  const warning = await checkHours([event])
  if (warning) showNotice({ text: warning, warning: true })
}
const instanceByKey = computed(() => new Map(instances.value.map((i) => [i.key, i])))

const lookups = computed(() =>
  buildColorLookups(config.value.statuses, config.value.categories, resourceStore.resources.value),
)
const statusMap = computed(() => new Map(config.value.statuses.map((s) => [s.value, s])))

const root = ref<HTMLElement | null>(null)
const { breakpoint } = useSchedulerBreakpoint(root, () => config.value.responsive.breakpoints)
const theme = useSchedulerTheme(() => props.theme)

const viewComponent = computed(() => {
  switch (engine.definition.value.layout) {
    case 'dayGrid':
      return DayGridView
    case 'list':
      return ListView
    case 'year':
      return YearView
    case 'timeline':
      return TimelineView
    default:
      return TimeGridView
  }
})

function timeText(inst: EventInstance, withEnd = false): string {
  if (inst.allDay) return ''
  const f = engine.formatters.value
  return withEnd || config.value.calendar.displayEventEnd
    ? `${f.time(inst.start)} – ${f.time(inst.end)}`
    : f.time(inst.start)
}

function ariaLabel(inst: EventInstance): string {
  const f = engine.formatters.value
  const time = inst.allDay
    ? `${i18n.t('allDay')}, ${f.fullDate(inst.startDay)}`
    : `${f.dateTime(inst.start)} – ${f.time(inst.end)}`
  const status = statusMap.value.get(inst.event.status ?? '')?.label
  return (
    i18n.t('eventAriaLabel', { title: inst.event.title || i18n.t('untitled'), time }) +
    (status ? `, ${status}` : '')
  )
}

// ---------------------------------------------------------------------------
// Dialog state
// ---------------------------------------------------------------------------
interface FormState {
  mode: 'create' | 'edit'
  draft: SchedulerEventDraft
  original?: SchedulerEvent
  /** Changing one date of a series: `original` is that date as a single event. */
  series?: { event: SchedulerEvent; date: string }
}
type SeriesScope = 'one' | 'following' | 'all'
const dialog = reactive({
  details: null as SchedulerEvent | null,
  /** Clicked date of a series shown in the details. */
  occurrence: undefined as string | undefined,
  editScope: null as { event: SchedulerEvent; date: string } | null,
  form: null as FormState | null,
  confirm: null as { event: SchedulerEvent; date?: string; scope: SeriesScope } | null,
  copyWeek: null as { date: string } | null,
  import: false,
  export: false,
  more: null as { day: number; instances: EventInstance[] } | null,
  filters: false,
  note: null as { resource: SchedulerResource; text: string } | null,
  bulk: null as { resource: SchedulerResource; scope: SchedulerDeleteScope } | null,
  saving: false,
  errors: null as SchedulerValidationErrors | null,
})
const liveMessage = ref('')
const builtIn = computed(() => config.value.interactions.builtInDialogs)

function viewInfo() {
  return engine.getViewInfo()
}
function storeEvent(event: SchedulerEvent): SchedulerEvent {
  return findById(store.events.value, event.id) ?? event
}

function openDetails(event: SchedulerEvent, occurrence?: string) {
  if (!can('view', event)) return
  dialog.occurrence = occurrence
  dialog.details = storeEvent(event)
}

function defaultDraft(): SchedulerEventDraft {
  const zone = engine.zone.value
  const now = wallPointOf(engine.now.value, zone)
  let day =
    engine.state.today >= engine.state.currentStart && engine.state.today < engine.state.currentEnd
      ? engine.state.today
      : engine.state.currentStart
  if (preventPast.value) {
    day = Math.max(day, now.day)
    if (day === now.day && now.minute >= 23 * 60) day++
  }
  const minute = day === now.day ? Math.ceil((now.minute + 1) / 30) * 30 : 9 * 60
  const start = engine.formatPoint(day, Math.min(minute, 23 * 60))
  return {
    title: '',
    start: start.slice(0, 16),
    end: addMinutesToInputValue(start.slice(0, 16), config.value.calendar.defaultEventDuration),
    allDay: false,
  }
}

function openCreate(defaults: Partial<SchedulerEventDraft> = {}) {
  if (!can('create')) return
  dialog.details = null
  dialog.errors = null
  dialog.form = { mode: 'create', draft: { ...defaultDraft(), ...defaults } as SchedulerEventDraft }
}

/** One date of a series as an event of its own. */
function occurrenceEvent(series: SchedulerEvent, date: string): SchedulerEvent | null {
  const o = normalizeOptions()
  const day = dayFromString(date)
  if (day === null) return null
  const inst = expandRecurrence(series, day, day + 1, o).find((i) => i.key.endsWith(`@${date}`))
  if (!inst) return null
  const style = detectDateStyle(series.start)
  return {
    ...cloneEvent(series),
    id: generateId(),
    recurrence: undefined,
    allDay: inst.allDay,
    start: inst.allDay ? date : formatInstant(inst.start, o.zone, style),
    end: inst.allDay ? dayToString(inst.endDay) : formatInstant(inst.end, o.zone, style),
  }
}
const withoutDate = (series: SchedulerEvent, date: string): SchedulerEvent => ({
  ...series,
  recurrence: {
    ...series.recurrence!,
    exdates: [...new Set([...(series.recurrence!.exdates ?? []), date])].sort(),
  },
})

function openEditOccurrence(series: SchedulerEvent, date: string) {
  const original = occurrenceEvent(series, date)
  dialog.editScope = null
  if (!original) return
  dialog.errors = null
  dialog.form = {
    mode: 'edit',
    draft: cloneEvent(original),
    original,
    series: { event: series, date },
  }
}

function openEdit(event: SchedulerEvent, occurrence?: string) {
  const original = storeEvent(event)
  if (!can('update', original)) return
  dialog.details = null
  if (original.recurrence && occurrence) {
    dialog.editScope = { event: original, date: occurrence }
    return
  }
  dialog.editScope = null
  dialog.errors = null
  dialog.form = { mode: 'edit', draft: cloneEvent(original), original }
}

function openResourceNote(resource: SchedulerResource) {
  dialog.note = { resource, text: resource.note ?? '' }
}
async function saveResourceNote() {
  const current = dialog.note
  if (!current) return
  const note = current.text.trim()
  const oldNote = current.resource.note ?? ''
  dialog.note = null
  if (note === oldNote.trim()) return
  const latest = resourceStore.byId.value.get(current.resource.id) ?? current.resource
  const resource = { ...latest, note }
  await resourceStore.update(resource)
  emit('resource-note-change', { resource, note, oldNote })
}

/** Toolbar `resourceSelect`: one resource, or '' for all. */
const selectedResource = computed(() =>
  filterStore.selectedResourceIds.value.length === 1
    ? filterStore.selectedResourceIds.value[0]!
    : '',
)
function selectResource(id: string) {
  filterStore.selectedResourceIds.value = id ? [id] : []
}

/** The date picker of a new event starts now when past bookings are refused. */
const minStart = computed(() => {
  if (!preventPast.value || dialog.form?.mode !== 'create') return undefined
  const now = wallPointOf(engine.now.value, engine.zone.value)
  return engine.formatPoint(now.day, now.minute).slice(0, 16)
})

function closeForm() {
  dialog.form = null
  dialog.errors = null
  drag.selection = null
}

/** Keep the application's date style: form values are wall-clock strings. */
function restoreDateStyle(
  value: SchedulerDateInput | null | undefined,
  reference: SchedulerDateInput | null | undefined,
) {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    typeof value !== 'string' ||
    isDateOnly(value)
  )
    return value
  const style =
    reference === undefined || reference === null ? 'floating' : detectDateStyle(reference)
  if (style === 'floating') return value.length === 16 ? `${value}:00` : value
  const instant = parseInstant(value, engine.zone.value)
  return instant === null ? value : formatInstant(instant, engine.zone.value, style)
}

async function saveForm(draft: SchedulerEventDraft) {
  const form = dialog.form
  if (!form) return
  const reference = form.original?.start ?? props.events?.[0]?.start ?? store.events.value[0]?.start
  const prepared: SchedulerEventDraft = {
    ...draft,
    start: restoreDateStyle(draft.start, reference) as SchedulerDateInput,
    end: restoreDateStyle(draft.end, form.original?.end ?? reference) ?? null,
  }
  const candidate = form.original ? mergeEvent(form.original, prepared as SchedulerEvent) : prepared
  const { series } = form
  const shortened = series && withoutDate(series.event, series.date)
  const refused = placementErrors(candidate, {
    original: form.original,
    // The changed date no longer clashes with its own series.
    events: shortened && store.events.value.map((e) => (e.id === shortened.id ? shortened : e)),
  })
  if (refused) {
    dialog.errors = refused
    return
  }
  dialog.saving = true
  dialog.errors = null
  try {
    if (form.mode === 'create') {
      const res = await store.create(prepared)
      if (res.ok && res.event) {
        emit('event-create', { event: res.event, source: 'form' })
        liveMessage.value = `${res.event.title} ✓`
        closeForm()
        void warnHours(res.event)
      } else
        dialog.errors = res.error?.validationErrors ?? {
          _form: [res.error?.message ?? i18n.t('errorGeneric')],
        }
    } else if (series && shortened) {
      const { failed, created } = await store.applyMany(
        [],
        [{ next: shortened, previous: series.event }],
        [candidate as SchedulerEvent],
      )
      if (failed.size) {
        // Never leave the date missing or booked twice: take back the half that worked.
        await nextTick()
        if (created[0]) await store.applyMany(created, [])
        else if (!failed.has(shortened.id))
          await store.applyMany([], [{ next: series.event, previous: shortened }])
        dialog.errors = { _form: [i18n.t('errorGeneric')] }
        return
      }
      emit('event-update', { event: shortened, oldEvent: series.event, source: 'occurrence' })
      emit('event-create', { event: created[0]!, source: 'occurrence' })
      liveMessage.value = `${created[0]!.title} ✓`
      closeForm()
      void warnHours(created[0]!, form.original)
    } else if (form.original) {
      const next = mergeEvent(form.original, prepared as SchedulerEvent)
      const res = await store.update(next, form.original)
      if (res.ok && res.event) {
        emit('event-update', { event: res.event, oldEvent: form.original, source: 'form' })
        liveMessage.value = `${res.event.title} ✓`
        closeForm()
        void warnHours(res.event, form.original)
      } else
        dialog.errors = res.error?.validationErrors ?? {
          _form: [res.error?.message ?? i18n.t('errorGeneric')],
        }
    }
  } finally {
    dialog.saving = false
  }
}

// ---- short message with undo ------------------------------------------------
interface Notice {
  text: string
  warning?: boolean
  undo?: boolean
}
const notice = ref<Notice | null>(null)
let noticeTimer: ReturnType<typeof setTimeout> | undefined
let undoAction: (() => Promise<boolean>) | null = null
function showNotice(next: Notice) {
  clearTimeout(noticeTimer)
  // A warning must not take away the chance to undo.
  notice.value = { ...next, undo: next.undo || (next.warning && Boolean(undoAction)) }
  noticeTimer = setTimeout(closeNotice, 8000)
}
function closeNotice() {
  clearTimeout(noticeTimer)
  notice.value = null
  undoAction = null
}
onBeforeUnmount(() => clearTimeout(noticeTimer))

interface UndoSteps {
  /** Deleted events to bring back. */
  restore?: readonly SchedulerEvent[]
  /** Changed events to set back. */
  revert?: ReadonlyArray<{ next: SchedulerEvent; previous: SchedulerEvent }>
  /** Added events to take away. */
  remove?: readonly SchedulerEvent[]
}
function offerUndo(text: string, steps: UndoSteps) {
  if (!config.value.interactions.undo) return false
  undoAction = async () => {
    const present = new Set(store.events.value.map((e) => e.id))
    const revert = (steps.revert ?? [])
      .filter((u) => present.has(u.next.id))
      .map((u) => ({ next: u.previous, previous: u.next }))
    const remove = (steps.remove ?? []).filter((e) => present.has(e.id))
    const restore = (steps.restore ?? []).filter((e) => !present.has(e.id))
    const { failed, created } = await store.applyMany(remove, revert, restore, true)
    for (const event of remove) if (!failed.has(event.id)) emit('event-delete', { event })
    for (const { next, previous } of revert)
      if (!failed.has(next.id))
        emit('event-update', { event: next, oldEvent: previous, source: 'undo' })
    for (const event of created) emit('event-create', { event, source: 'undo' })
    return failed.size === 0
  }
  showNotice({ text, undo: true })
  return true
}
async function undo(): Promise<boolean> {
  const action = undoAction
  if (!action) return false
  closeNotice()
  const ok = await action()
  if (ok) showNotice({ text: i18n.t('undone') })
  return ok
}

// ---- delete -----------------------------------------------------------------
function requestDelete(event: SchedulerEvent, occurrence?: string) {
  const target = storeEvent(event)
  if (!can('delete', target)) return
  const date = target.recurrence ? occurrence : undefined
  // With a single date of a series there is always a choice to make.
  if (builtIn.value && (date || config.value.interactions.confirmDelete))
    dialog.confirm = { event: target, date, scope: date ? 'one' : 'all' }
  else void doDelete(target)
}
const seriesScopes = computed(() => {
  const date = dialog.confirm?.date
  if (!date) return []
  return [
    { value: 'one', label: i18n.t('onlyThisDate', { date: shortDate(date) }) },
    { value: 'following', label: i18n.t('thisAndFollowing', { date: shortDate(date) }) },
    { value: 'all', label: i18n.t('wholeSeries') },
  ]
})
function confirmDelete() {
  const c = dialog.confirm
  if (!c) return
  if (c.date && c.scope !== 'all') void cancelOccurrence(c.event, c.date, c.scope)
  else void doDelete(c.event)
}

async function cancelOccurrence(
  event: SchedulerEvent,
  date: string,
  scope: 'one' | 'following',
): Promise<boolean> {
  dialog.confirm = null
  dialog.details = null
  const series = storeEvent(event)
  if (!occurrenceEvent(series, date)) return false
  const next: SchedulerEvent =
    scope === 'one'
      ? withoutDate(series, date)
      : { ...series, recurrence: { ...series.recurrence!, endRecur: date } }
  // Nothing left of the series.
  if (!firstInstance(next, normalizeOptions())) return doDelete(series)
  const res = await store.update(next, series)
  if (res.ok && res.event) {
    emit('event-update', { event: res.event, oldEvent: series, source: 'occurrence' })
    liveMessage.value = `${series.title} ✕`
    offerUndo(i18n.t('deletedCount', { count: shortDate(date) }), {
      revert: [{ next: res.event, previous: series }],
    })
  }
  return res.ok
}
const shortDate = (date: string) =>
  engine.formatters.value.fullDate(dayFromString(date) ?? engine.state.today)

async function doDelete(event: SchedulerEvent): Promise<boolean> {
  dialog.confirm = null
  dialog.details = null
  const res = await store.remove(event.id)
  if (res.ok) {
    emit('event-delete', { event })
    liveMessage.value = `${event.title} ✕`
    offerUndo(i18n.t('deletedCount', { count: 1 }), { restore: [event] })
  }
  return res.ok
}

function deletePlan(resourceId: string, scope: SchedulerDeleteScope) {
  return planResourceDelete(
    store.events.value,
    resourceId,
    scope,
    Date.now(),
    (event) => can('delete', event),
    normalizeOptions(),
  )
}
const bulkPlans = computed(() => {
  const id = dialog.bulk?.resource.id
  return id === undefined
    ? null
    : { upcoming: deletePlan(id, 'upcoming'), all: deletePlan(id, 'all') }
})
const planSize = (plan: ReturnType<typeof deletePlan>) => plan.remove.length + plan.update.length

async function removeResourceEvents(
  resourceId: string,
  scope: SchedulerDeleteScope = 'upcoming',
): Promise<SchedulerEventsDeletePayload | null> {
  if (!can('delete')) return null
  const plan = deletePlan(resourceId, scope)
  const { failed } = await store.applyMany(plan.remove, plan.update)
  const events = plan.remove.filter((e) => !failed.has(e.id))
  const updates = plan.update.filter((u) => !failed.has(u.next.id))
  const payload: SchedulerEventsDeletePayload = {
    resourceId,
    scope,
    events,
    updated: updates.map((u) => u.next),
    skipped: [
      ...plan.skipped,
      ...[...plan.remove, ...plan.update.map((u) => u.previous)].filter((e) => failed.has(e.id)),
    ],
  }
  for (const event of events) emit('event-delete', { event })
  for (const { next, previous } of updates)
    emit('event-update', { event: next, oldEvent: previous, source: 'bulk' })
  emit('events-delete', payload)
  if (events.length + updates.length)
    offerUndo(i18n.t('deletedCount', { count: events.length + updates.length }), {
      restore: events,
      revert: updates,
    })
  liveMessage.value = `${events.length + updates.length} ✕`
  return payload
}

async function confirmBulkDelete() {
  const bulk = dialog.bulk
  if (!bulk || dialog.saving) return
  dialog.saving = true
  try {
    await removeResourceEvents(bulk.resource.id, bulk.scope)
  } finally {
    dialog.saving = false
    dialog.bulk = null
  }
}

// ---- copy a week ------------------------------------------------------------
const sourceWeek = computed(() => weekStartOf(engine.state.anchor))
/** With a data provider only the visible range is loaded, so the whole week must be visible. */
const weekLoaded = computed(
  () =>
    !props.dataProvider?.fetchEvents ||
    (engine.range.value.activeStart <= sourceWeek.value &&
      engine.range.value.activeEnd >= sourceWeek.value + 7),
)
const sameBooking = (inst: EventInstance) =>
  JSON.stringify([inst.event.title, inst.start, inst.end, getEventResourceIds(inst.event)])

function planWeekCopy(date: string): { events: SchedulerEvent[]; skipped: number } {
  const day = dayFromString(date)
  const events: SchedulerEvent[] = []
  if (day === null) return { events, skipped: 0 }
  const from = sourceWeek.value
  const delta = { days: weekStartOf(day) - from, minutes: 0 }
  const o = normalizeOptions()
  const existing = new Set(
    engine.normalizer
      .normalize(store.events.value, from + delta.days, from + delta.days + 7, o)
      .map(sameBooking),
  )
  const adjust = config.value.interactions.copyEvent
  let skipped = 0
  if (!delta.days) return { events, skipped }
  for (const inst of engine.normalizer.normalize(filteredEvents.value, from, from + 7, o)) {
    const { event } = inst
    // Repeating events are in the other week anyway; background blocks are not bookings.
    if (inst.recurring || inst.startDay < from || isInactive(event)) continue
    if (event.display === 'background' || event.display === 'inverse-background') continue
    const moved = { ...moveEvent(event, inst, delta, { kind: 'delta' }, o), id: generateId() }
    const copy = adjust ? adjust(cloneEvent(moved), event) : moved
    if (!copy) continue
    const target = engine.normalizer.one(copy, o)
    if (!target || existing.has(sameBooking(target)) || !placementAllowed(copy)) skipped++
    else events.push(copy)
  }
  return { events, skipped }
}
const copyPlan = computed(() => (dialog.copyWeek ? planWeekCopy(dialog.copyWeek.date) : null))

function openCopyWeek() {
  dialog.copyWeek = { date: dayToString(sourceWeek.value + 7) }
}

async function addMany(events: SchedulerEvent[], skipped: number, source: 'copy' | 'import') {
  const { created } = await store.applyMany([], [], events)
  const payload: SchedulerEventsCreatePayload = {
    events: created,
    skipped: skipped + events.length - created.length,
  }
  for (const event of created) emit('event-create', { event, source })
  if (source === 'copy') emit('week-copy', payload)
  else emit('events-import', payload)
  const text = i18n.t('createdCount', { count: created.length })
  liveMessage.value = text
  const warning = await checkHours(created)
  const message = warning ? `${text}. ${warning}` : text
  if (!created.length || !offerUndo(message, { remove: created })) showNotice({ text: message })
  return payload
}

async function copyWeek(date: string): Promise<SchedulerEventsCreatePayload | null> {
  if (!can('create') || !weekLoaded.value || dialog.saving) return null
  const plan = planWeekCopy(date)
  dialog.saving = true
  try {
    return await addMany(plan.events, plan.skipped, 'copy')
  } finally {
    dialog.saving = false
    dialog.copyWeek = null
  }
}

// ---- import, export, print --------------------------------------------------
const transferLabels = computed<TransferLabels>(() => ({
  title: i18n.t('fieldTitle'),
  resource: i18n.t('fieldResource'),
  date: i18n.t('columnDate'),
  start: i18n.t('fieldStart'),
  end: i18n.t('fieldEnd'),
  status: i18n.t('fieldStatus'),
  category: i18n.t('fieldCategory'),
  location: i18n.t('fieldLocation'),
  description: i18n.t('fieldDescription'),
  repeat: i18n.t('columnRepeat'),
  repeatUntil: i18n.t('columnRepeatUntil'),
  hours: i18n.t('columnHours'),
}))
const importResources = computed(() => [
  { value: '', label: i18n.t('unassigned') },
  ...resourceStore.resources.value.map((r) => ({
    value: r.id,
    label: r.title,
    color: r.color,
    disabled: r.available === false,
  })),
])

function checkImport(rows: SchedulerCell[][], resourceId: string) {
  const { drafts, problems } = rowsToDrafts(rows, {
    resources: resourceStore.resources.value,
    labels: transferLabels.value,
    extraColumns: config.value.transfer.extraColumns,
    statuses: config.value.statuses,
    categories: config.value.categories,
    fallbackResourceId: resourceId || undefined,
    required: config.value.eventForm.required,
    text: {
      noColumns: i18n.t('importNoColumns'),
      badDate: i18n.t('importBadDate'),
      badTime: i18n.t('importBadTime'),
      badRepeat: i18n.t('importBadRepeat'),
      required: (field) => `${field}: ${i18n.t('required')}`,
      unknownResource: (name) => i18n.t('importUnknownResource', { name }),
      unavailable: (name) => `${name}: ${i18n.t('unavailable')}`,
    },
  })
  const o = normalizeOptions()
  const reference = store.events.value[0]?.start
  // Rows are also checked against each other.
  const events = [...store.events.value]
  const keyOf = (event: SchedulerEvent) => {
    const inst = firstInstance(event, o)
    return inst && `${sameBooking(inst)}${event.recurrence?.frequency ?? ''}`
  }
  const known = new Set(events.map(keyOf))
  const ready: SchedulerEventDraft[] = []
  const refused: ImportProblem[] = [...problems]
  for (const { row, draft } of drafts) {
    const event = {
      ...draft,
      id: generateId(),
      start: restoreDateStyle(draft.start, reference),
      end: restoreDateStyle(draft.end, reference),
    } as SchedulerEvent
    const key = keyOf(event)
    const errors = known.has(key) ? null : placementErrors(event, { events })
    if (known.has(key)) refused.push({ row, message: i18n.t('importDuplicate') })
    else if (errors) refused.push({ row, message: Object.values(errors).flat().join(' ') })
    else {
      known.add(key)
      events.push(event)
      ready.push(event)
    }
  }
  return { drafts: ready, problems: refused.sort((a, b) => a.row - b.row) }
}

async function runImport(drafts: SchedulerEventDraft[], skipped: number) {
  if (!can('create') || dialog.saving) return
  dialog.saving = true
  try {
    await addMany(drafts as SchedulerEvent[], skipped, 'import')
  } finally {
    dialog.saving = false
    dialog.import = false
  }
}

function saveTable(name: string, rows: SchedulerCell[][], format: 'csv' | 'xlsx') {
  if (format === 'csv') downloadFile(`${name}.csv`, toCsv(rows), 'text/csv;charset=utf-8')
  else
    downloadFile(
      `${name}.xlsx`,
      writeXlsx(rows),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
}
function downloadExample(format: 'csv' | 'xlsx') {
  const rows = templateRows(engine.state.today, {
    labels: transferLabels.value,
    extraColumns: config.value.transfer.extraColumns,
    resourceTitles: resourceStore.resources.value
      .filter((r) => r.available !== false)
      .map((r) => r.title),
    status: config.value.statuses[0]?.label,
    category: config.value.categories[0]?.label,
  })
  saveTable(`${config.value.transfer.fileName}-example`, rows, format)
}
const visibleRows = () =>
  instancesToRows(engine.normalize(filteredEvents.value), {
    zone: engine.zone.value,
    labels: transferLabels.value,
    extraColumns: config.value.transfer.extraColumns,
    resourceTitle: (id) => resourceStore.byId.value.get(id)?.title ?? id,
    statusLabel: (value) => statusMap.value.get(value)?.label ?? value,
    categoryLabel: (value) =>
      config.value.categories.find((c) => c.value === value)?.label ?? value,
  })
function exportEvents(format: 'csv' | 'xlsx') {
  dialog.export = false
  const name = `${config.value.transfer.fileName}-${dayToString(engine.state.currentStart)}`
  saveTable(name, visibleRows(), format)
}
function printEvents() {
  dialog.export = false
  printTable(toolbarTitle.value, visibleRows())
}

async function doDuplicate(event: SchedulerEvent): Promise<SchedulerEvent | null> {
  const source = storeEvent(event)
  if (!can('duplicate', source)) return null
  dialog.details = null
  const copy = duplicateEvent(source)
  const { id: _omit, ...draft } = copy
  if (!pastAllowed(draft)) {
    // Let the user pick a new time for the copy.
    if (builtIn.value) {
      openCreate(draft)
      dialog.errors = { start: [i18n.t('pastNotAllowed')] }
    }
    return null
  }
  const res = await store.create(draft)
  if (res.ok && res.event) {
    emit('event-create', { event: res.event, source: 'duplicate' })
    void warnHours(res.event)
  }
  return res.event
}

async function changeStatus(event: SchedulerEvent, status: string): Promise<SchedulerEvent | null> {
  const old = storeEvent(event)
  const res = await store.updateStatus(old.id, status)
  if (res.ok && res.event) {
    emit('event-update', { event: res.event, oldEvent: old, source: 'status' })
    if (dialog.details?.id === old.id) dialog.details = res.event
  }
  return res.event
}

// ---------------------------------------------------------------------------
// Interactions
// ---------------------------------------------------------------------------
const snapMinutes = computed(
  () =>
    parseTimeOfDay(config.value.calendar.snapDuration ?? config.value.calendar.slotDuration) || 30,
)
const timelineSnap = computed(() => {
  const days = engine.range.value.activeEnd - engine.range.value.activeStart
  if (days === 1)
    return (
      parseTimeOfDay(
        config.value.calendar.snapDuration ?? config.value.calendar.timelineSlotDuration,
      ) || 60
    )
  return days <= 7 ? 60 : 1440
})

function selectionPayload(sel: SelectionState): SchedulerDateSelectPayload {
  const zone = engine.zone.value
  const start = sel.allDay
    ? dayToString(sel.startDay)
    : engine.formatPoint(sel.startDay, sel.startMinute ?? 0)
  const end = sel.allDay
    ? dayToString(sel.endDay)
    : engine.formatPoint(sel.endDay, sel.endMinute ?? 0)
  return {
    start: new Date(instantOf({ day: sel.startDay, minute: sel.startMinute ?? 0 }, zone)),
    end: new Date(instantOf({ day: sel.endDay, minute: sel.endMinute ?? 0 }, zone)),
    startStr: start,
    endStr: end,
    allDay: sel.allDay,
    resource: sel.resourceId ? resourceStore.byId.value.get(sel.resourceId) : undefined,
    view: viewInfo(),
  }
}

const createOn = computed(() => config.value.interactions.createOn)

async function onEventChange(change: DragChange) {
  const original = storeEvent(change.original)
  const payload: SchedulerEventChangePayload = {
    event: change.next,
    oldEvent: original,
    source: change.mode === 'resize' ? 'resize' : 'drag',
    delta: change.delta,
    oldResourceId: change.oldResourceId,
    newResourceId: change.newResourceId,
  }
  if (change.mode === 'resize') emit('event-resize', payload)
  else emit('event-drop', payload)
  const res = await store.update(change.next, original)
  if (res.ok && res.event) {
    emit('event-update', { ...payload, event: res.event })
    void warnHours(res.event, original)
  }
}

useSchedulerInteractions({
  root,
  state: drag,
  getInstance: (key) => instanceByKey.value.get(key),
  can,
  hitOptions: () => ({
    snapMinutes: snapMinutes.value,
    timelineSnapMinutes: timelineSnap.value,
    rtl: rtl.value,
  }),
  mutation: () => ({
    zone: engine.zone.value,
    defaultTimedMinutes: config.value.calendar.defaultEventDuration,
    minMinutes: snapMinutes.value,
  }),
  enabled: () => {
    const i = config.value.interactions
    return {
      drag: i.dragAndDrop && props.editable !== false,
      resize: i.resize && props.editable !== false,
      select: i.selectRange && props.selectable !== false && can('select'),
      dateClick: i.dateClick,
      externalDrop: i.externalDrop,
    }
  },
  onEventChange,
  placementAllowed,
  onSelect(sel) {
    const payload = selectionPayload(sel)
    if (
      !placementAllowed({
        title: '',
        start: payload.startStr,
        end: payload.endStr,
        allDay: sel.allDay,
        resourceId: sel.resourceId,
      })
    ) {
      drag.selection = null
      if (preventPast.value) liveMessage.value = i18n.t('pastNotAllowed')
      return
    }
    emit('date-select', payload)
    if (
      (createOn.value === 'select' || createOn.value === 'both') &&
      builtIn.value &&
      can('create')
    ) {
      openCreate({
        start: payload.startStr.slice(0, sel.allDay ? 10 : 16),
        end: payload.endStr.slice(0, sel.allDay ? 10 : 16),
        allDay: sel.allDay,
        resourceId: sel.resourceId,
      })
    } else drag.selection = null
  },
  onDateClick(hit: HitPoint, jsEvent) {
    const zone = engine.zone.value
    const allDay = hit.minute === null || hit.allDayRow
    const dateStr = allDay ? dayToString(hit.day) : engine.formatPoint(hit.day, hit.minute ?? 0)
    emit('date-click', {
      date: new Date(instantOf({ day: hit.day, minute: hit.minute ?? 0 }, zone)),
      dateStr,
      allDay,
      resource: hit.resourceId ? resourceStore.byId.value.get(hit.resourceId) : undefined,
      view: viewInfo(),
      jsEvent,
    })
    if (
      (createOn.value === 'dateClick' || createOn.value === 'both') &&
      builtIn.value &&
      can('create') &&
      !hit.disabled
    ) {
      const start = allDay ? dateStr : dateStr.slice(0, 16)
      if (!pastAllowed({ title: '', start, allDay })) {
        liveMessage.value = i18n.t('pastNotAllowed')
        return
      }
      const shortest = allDay ? undefined : addMinutesToInputValue(start, snapMinutes.value)
      if (!hoursAllowed({ title: '', start, end: shortest, allDay, resourceId: hit.resourceId })) {
        liveMessage.value = i18n.t('outsideHours')
        return
      }
      openCreate({
        start,
        end: allDay
          ? undefined
          : addMinutesToInputValue(start, config.value.calendar.defaultEventDuration),
        allDay,
        resourceId: hit.resourceId,
      })
    }
  },
  async onExternalDrop(draft) {
    const res = await store.create(draft)
    if (res.ok && res.event) {
      emit('event-receive', { event: res.event, source: 'external' })
      emit('event-create', { event: res.event, source: 'external' })
      void warnHours(res.event)
    }
  },
})

// ---------------------------------------------------------------------------
// Context for internal views
// ---------------------------------------------------------------------------
/** Date of an occurrence; its key is `id@YYYY-MM-DD`. */
const occurrenceOf = (inst: EventInstance) =>
  inst.recurring ? inst.key.slice(inst.event.id.length + 1) : undefined

const ctx: SchedulerContext = {
  engine,
  config,
  i18n,
  can,
  slots,
  visibleResources,
  resourceById: resourceStore.byId,
  drag,
  breakpoint,
  rtl,
  colorsOf: (event) => resolveEventColors(event, config.value.eventStyle.colorBy, lookups.value),
  timeText,
  ariaLabel,
  statusLabel: (value) => (value ? (statusMap.value.get(value)?.label ?? value) : undefined),
  instanceByKey,
  onEventClick(inst, jsEvent) {
    if (!config.value.interactions.eventClick || inst.key === '__vsch_external__') return
    const event = storeEvent(inst.event)
    const occurrence = occurrenceOf(inst)
    emit('event-click', { event, occurrence, jsEvent, view: viewInfo() })
    if (!builtIn.value) return
    const action = config.value.interactions.eventClickAction
    if (action === 'details') openDetails(event, occurrence)
    else if (action === 'edit') openEdit(event, occurrence)
  },
  onEventDoubleClick(inst, jsEvent) {
    if (!config.value.interactions.eventDoubleClick) return
    const event = storeEvent(inst.event)
    const occurrence = occurrenceOf(inst)
    emit('event-dblclick', { event, occurrence, jsEvent, view: viewInfo() })
    if (!builtIn.value) return
    const action = config.value.interactions.eventDoubleClickAction
    if (action === 'edit') openEdit(event, occurrence)
    else if (action === 'details') openDetails(event, occurrence)
  },
  onEventKeydown(inst, e) {
    if ((e.key === 'Delete' || e.key === 'Backspace') && builtIn.value) {
      e.preventDefault()
      requestDelete(inst.event, occurrenceOf(inst))
    }
  },
  onMoreClick(day, list) {
    const mode = config.value.calendar.moreLinkClick
    if (mode === 'popover' || !resolveViewName(mode)) dialog.more = { day, instances: list }
    else {
      engine.setAnchor(day)
      changeView(mode as SchedulerViewName)
    }
  },
  preventPast,
  hoursOf,
  openResourceDelete: (resource) => (dialog.bulk = { resource, scope: 'upcoming' }),
  openResourceNote,
  navigateToDay(day) {
    engine.setAnchor(day)
    const target = (['day', 'dayGridDay', 'listDay', 'timelineDay', 'resourceDay'] as const).find(
      (v) => config.value.views.includes(v),
    )
    if (target && engine.definition.value.unit !== 'day') changeView(target)
  },
}
provide(SCHEDULER_CONTEXT, ctx)

// ---------------------------------------------------------------------------
// Navigation, loading and change notifications
// ---------------------------------------------------------------------------
function changeView(view: SchedulerViewName, date?: SchedulerDateInput) {
  const name = resolveViewName(view)
  if (!name) {
    warn(`Unknown view "${view}".`)
    return
  }
  engine.changeView(name, date)
}

watch(
  () => props.view,
  (v) => {
    const name = v ? resolveViewName(v) : null
    if (name && name !== engine.state.view) engine.changeView(name)
  },
)
watch(currentView, (view, previous) => {
  emit('update:view', view)
  emit('view-change', { view: viewInfo(), previousView: previous })
  liveMessage.value = `${i18n.viewName(view)}: ${engine.state.title}`
})

const rangeKey = computed(
  () =>
    `${engine.state.view}|${engine.range.value.activeStart}|${engine.range.value.activeEnd}|${timezone.value}`,
)
watch(
  rangeKey,
  () => {
    const range = engine.getDateRange()
    emit('dates-change', { range, view: viewInfo() })
    void store.load(range)
    if (config.value.api.resourcesPerRange) void resourceStore.load(range)
    liveMessage.value = engine.state.title
  },
  { immediate: true },
)

onMounted(() => {
  const provider = props.dataProvider
  if (
    provider?.fetchResources &&
    config.value.api.loadResources !== false &&
    !config.value.api.resourcesPerRange &&
    props.resources === undefined
  ) {
    void resourceStore.load()
  }
})

// Server-side filters/search: debounced refetch.
const debouncedReload = debounce(
  () => void store.load(engine.getDateRange()),
  config.value.api.filterDebounce ?? 300,
)
onBeforeUnmount(() => debouncedReload.cancel())
watch(
  () =>
    JSON.stringify([
      filterStore.serverFilters.value,
      config.value.api.serverSearch ? filterStore.search.value : '',
    ]),
  () => debouncedReload(),
)
watch(
  () => [
    JSON.stringify(filterStore.values),
    filterStore.search.value,
    filterStore.selectedResourceIds.value.join(),
  ],
  () =>
    emit('filter-change', {
      filters: { ...filterStore.values },
      search: filterStore.search.value,
      resourceIds: [...filterStore.selectedResourceIds.value],
    }),
)
watch(
  () => filterStore.selectedResourceIds.value.join(),
  () =>
    emit('resource-change', {
      selectedIds: [...filterStore.selectedResourceIds.value],
      resources: [...visibleResources.value],
    }),
)

// ---------------------------------------------------------------------------
// Responsive behaviour
// ---------------------------------------------------------------------------
const sidebarOverlay = computed(() => {
  const on = config.value.responsive.collapseSidebarOn
  return on === 'tablet'
    ? breakpoint.value !== 'desktop'
    : on === 'mobile'
      ? breakpoint.value === 'mobile'
      : false
})
const sidebarOpen = ref(!config.value.sidebar.collapsed)
watch(
  sidebarOverlay,
  (overlay) => (sidebarOpen.value = overlay ? false : !config.value.sidebar.collapsed),
  { immediate: true },
)

let viewBeforeResponsive: SchedulerBuiltinView | null = null
watch(breakpoint, (bp) => {
  const r = config.value.responsive
  const target = bp === 'mobile' ? r.mobileView : bp === 'tablet' ? r.tabletView : undefined
  const name = target ? resolveViewName(target) : null
  if (name && name !== engine.state.view) {
    viewBeforeResponsive ??= engine.state.view
    engine.changeView(name)
  } else if (!name && viewBeforeResponsive) {
    engine.changeView(viewBeforeResponsive)
    viewBeforeResponsive = null
  }
})

// ---------------------------------------------------------------------------
// Toolbar / sidebar bindings
// ---------------------------------------------------------------------------
const toolbarViews = computed(() =>
  config.value.views.map((v) => ({ value: v, label: i18n.viewName(v) })),
)
const toolbarTitle = computed(() => {
  const t = config.value.toolbar.title
  if (typeof t === 'string') return t
  if (typeof t === 'function')
    return t({
      view: engine.state.view,
      range: engine.getDateRange(),
      defaultTitle: engine.state.title,
    })
  return engine.state.title
})
const showSidebar = computed(() => config.value.sidebar.show)
const hiddenItems = computed(() => {
  const hidden: string[] = []
  if (!can('create')) hidden.push('create')
  if (!showSidebar.value) hidden.push('sidebarToggle')
  if (!props.filters?.length && !resourceStore.resources.value.length) hidden.push('filters')
  if (!props.dataProvider?.fetchEvents) hidden.push('refresh')
  if (config.value.views.length < 2) hidden.push('viewSwitcher')
  if (!resourceStore.resources.value.length) hidden.push('resourceSelect')
  if (!can('create')) hidden.push('import')
  if (!can('create') || !weekLoaded.value) hidden.push('copyWeek')
  return hidden
})
const switcherMode = computed(() => {
  const mode = config.value.toolbar.viewSwitcher
  return mode === 'auto' ? (breakpoint.value === 'mobile' ? 'select' : 'buttons') : mode
})
const customToolbarItems = computed(() => {
  const builtin = new Set([
    'prev',
    'next',
    'today',
    'title',
    'datePicker',
    'search',
    'filters',
    'viewSwitcher',
    'create',
    'sidebarToggle',
    'refresh',
    'resourceSelect',
    'copyWeek',
    'import',
    'export',
  ])
  const { start, center, end } = config.value.toolbar.layout
  return [...start, ...center, ...end].filter((i) => !builtin.has(i))
})
const anchorDate = computed(() => dayToString(engine.state.anchor))
const isLoading = computed(() => props.loading || externalLoading.value || store.loading.value)

function toggleSidebar() {
  sidebarOpen.value = !sidebarOpen.value
}
function gotoDateString(date: string) {
  engine.gotoDate(date)
}

const toolbarSlotProps = computed<SchedulerToolbarSlotProps>(() => ({
  title: toolbarTitle.value,
  view: engine.state.view,
  views: config.value.views,
  range: engine.getDateRange(),
  next: engine.next,
  prev: engine.prev,
  today: engine.today,
  changeView: (v: SchedulerViewName) => changeView(v),
  gotoDate: gotoDateString,
  openCreate: () => openCreate(),
  search: filterStore.search.value,
  setSearch: (v: string) => (filterStore.search.value = v),
  toggleSidebar,
  loading: isLoading.value,
}))

const markedDates = computed(() => {
  const set = new Set<string>()
  const { activeStart, activeEnd } = engine.range.value
  for (const inst of instances.value) {
    for (
      let d = Math.max(inst.startDay, activeStart - 42);
      d < Math.min(inst.endDay, activeEnd + 42);
      d++
    )
      set.add(dayToString(d))
  }
  return set
})
const resourceCounts = computed(() => {
  const counts: Record<string, number> = {}
  for (const inst of instances.value)
    for (const id of getEventResourceIds(inst.event)) counts[id] = (counts[id] ?? 0) + 1
  return counts
})
const sidebarSections = computed(() =>
  config.value.sidebar.sections.filter((s) => {
    if (s === 'filters') return Boolean(props.filters?.length)
    if (s === 'resources') return resourceStore.resources.value.length > 0
    if (s === 'legend') return config.value.statuses.length + config.value.categories.length > 0
    return true
  }),
)
const sectionTitles = computed(() => ({
  filters: i18n.t('filters'),
  resources: i18n.t('resources'),
  legend: i18n.t('legend'),
}))

const isResource = computed(() => isResourceView(engine.definition.value))
const showEmpty = computed(
  () =>
    config.value.showEmptyState &&
    !isLoading.value &&
    store.status.value !== 'error' &&
    instances.value.length === 0 &&
    !isResource.value &&
    engine.definition.value.layout === 'list',
)
const showEmptyHint = computed(
  () =>
    config.value.showEmptyState &&
    !isLoading.value &&
    store.status.value !== 'error' &&
    instances.value.length === 0 &&
    !showEmpty.value,
)

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------
const rootStyle = computed(() => {
  const es = config.value.eventStyle
  const style: Record<string, string> = { ...theme.style.value }
  if (es.borderRadius) style['--scheduler-event-radius'] = es.borderRadius
  if (es.padding) style['--scheduler-event-padding'] = es.padding
  if (es.fontSize) style['--scheduler-event-font-size'] = es.fontSize
  if (es.fontWeight !== undefined) style['--scheduler-event-font-weight'] = String(es.fontWeight)
  if (es.minHeight) style['--scheduler-event-min-height'] = es.minHeight
  style['--scheduler-sidebar-width'] = config.value.sidebar.width
  return style
})
const mainStyle = computed(() => {
  const { height, minHeight } = config.value.calendar
  return {
    height: height === 'auto' ? undefined : toCssLength(height),
    minHeight: toCssLength(minHeight),
  }
})

// ---------------------------------------------------------------------------
// Details helpers
// ---------------------------------------------------------------------------
function repeatText(event: SchedulerEvent): string {
  const r = event.recurrence!
  const count = Math.max(1, Math.floor(r.interval ?? 1))
  if (r.frequency === 'daily')
    return count === 1 ? i18n.t('everyDay') : i18n.t('everyNDays', { count })
  if (r.frequency === 'monthly') {
    const start = parseDay(r.startRecur ?? event.start, engine.zone.value)
    const day = start === null ? '' : ymdFromDay(start).day
    return count === 1 ? i18n.t('everyMonth', { day }) : i18n.t('everyNMonths', { count, day })
  }
  const weekday = new Intl.DateTimeFormat(i18n.intlLocale.value, {
    weekday: 'short',
    timeZone: 'UTC',
  })
  const days = [...(r.daysOfWeek ?? [])]
    .sort()
    // 1 January 2023 was a Sunday.
    .map((d) => i18n.messages.value.dayNames?.[d] ?? weekday.format(Date.UTC(2023, 0, 1 + d)))
    .join(', ')
  return count === 1 ? i18n.t('repeatsEvery', { days }) : i18n.t('everyNWeeks', { count, days })
}
const detailsWhen = computed(() => {
  const e = dialog.details
  if (!e) return ''
  const inst = engine.normalizer.one(e, {
    zone: engine.zone.value,
    defaultTimedMinutes: config.value.calendar.defaultEventDuration,
  })
  const f = engine.formatters.value
  if (e.recurrence) {
    const single = dialog.occurrence ? occurrenceEvent(e, dialog.occurrence) : null
    const shown = firstInstance(single ?? e, normalizeOptions())
    const parts = [repeatText(e)]
    if (shown && !shown.allDay) parts.unshift(`${f.time(shown.start)} – ${f.time(shown.end)}`)
    if (shown && single) parts.unshift(f.fullDate(shown.startDay))
    return parts.join(' · ')
  }
  if (!inst) return toInputValue(e.start, Boolean(e.allDay))
  if (inst.allDay) {
    const last = inst.endDay - 1
    return last > inst.startDay
      ? f.rangeTitle(inst.startDay, inst.endDay)
      : f.fullDate(inst.startDay)
  }
  const sameDay =
    inst.startPoint.day === inst.endPoint.day ||
    (inst.endPoint.minute === 0 && inst.endPoint.day === inst.startPoint.day + 1)
  return sameDay
    ? `${f.fullDate(inst.startPoint.day)} · ${f.time(inst.start)} – ${f.time(inst.end)}`
    : `${f.dateTime(inst.start)} – ${f.dateTime(inst.end)}`
})
const detailsResources = computed(() =>
  dialog.details
    ? getEventResourceIds(dialog.details).map((id) => resourceStore.byId.value.get(id)?.title ?? id)
    : [],
)
const detailsCategory = computed(() => {
  const e = dialog.details
  if (!e) return ''
  return getEventCategories(e)
    .map((c) => config.value.categories.find((d) => d.value === c)?.label ?? c)
    .join(', ')
})
const moreTitle = computed(() =>
  dialog.more ? engine.formatters.value.fullDate(dialog.more.day) : '',
)

// ---------------------------------------------------------------------------
// Imperative API
// ---------------------------------------------------------------------------
const exposed: SchedulerExpose = {
  next: () => engine.next(),
  prev: () => engine.prev(),
  today: () => engine.today(),
  gotoDate: (date) => engine.gotoDate(date),
  changeView,
  getCurrentDate: () => engine.dayToDate(engine.state.anchor),
  getCurrentView: () => engine.state.view,
  getCurrentRange: () => engine.getDateRange(),
  getEvents: () => [...store.events.value],
  getVisibleEvents: () => [
    ...new Map(
      instances.value
        .filter((i) => i.key !== '__vsch_external__')
        .map((i) => [i.event.id, i.event]),
    ).values(),
  ],
  async addEvent(event) {
    const res = await store.create(event)
    if (res.ok && res.event) emit('event-create', { event: res.event, source: 'api' })
    return res.event
  },
  async updateEvent(event) {
    const old = findById(store.events.value, event.id)
    if (!old) return null
    const next = mergeEvent(old, event)
    const res = await store.update(next, old)
    if (res.ok && res.event)
      emit('event-update', { event: res.event, oldEvent: old, source: 'api' })
    return res.event
  },
  async removeEvent(id) {
    const event = findById(store.events.value, id)
    return event ? doDelete(event) : false
  },
  removeResourceEvents: (resourceId, options) => removeResourceEvents(resourceId, options?.scope),
  cancelOccurrence: async (id, date, scope = 'one') => {
    const event = findById(store.events.value, id)
    return event?.recurrence ? cancelOccurrence(event, date, scope) : false
  },
  undo,
  copyWeek,
  exportEvents,
  print: printEvents,
  openImportDialog: () => {
    if (can('create')) dialog.import = true
  },
  duplicateEvent: async (id) => {
    const event = findById(store.events.value, id)
    return event ? doDuplicate(event) : null
  },
  async assignResource(eventId, resourceId) {
    const old = findById(store.events.value, eventId)
    if (!old) return null
    const res = await store.assignResource(eventId, resourceId)
    if (res.ok && res.event)
      emit('event-update', {
        event: res.event,
        oldEvent: old,
        source: 'assign',
        newResourceId: resourceId ?? undefined,
        oldResourceId: getEventResourceIds(old)[0],
      })
    return res.event
  },
  updateEventStatus: async (eventId, status) => {
    const event = findById(store.events.value, eventId)
    return event ? changeStatus(event, status) : null
  },
  refetchEvents: () => store.refetch(),
  refetchResources: () => resourceStore.refetch(),
  getResources: () => [...resourceStore.resources.value],
  addResource: (resource) => resourceStore.create(resource),
  updateResource: (patch) => {
    const current = resourceStore.byId.value.get(patch.id)
    return current ? resourceStore.update({ ...current, ...patch }) : Promise.resolve(false)
  },
  removeResource: (id) => resourceStore.remove(id),
  setFilters: (f) => filterStore.setFilters(f),
  setSearch: (term) => (filterStore.search.value = term),
  clearFilters: () => filterStore.clear(),
  openCreateDialog: (defaults) => openCreate(defaults),
  openEditDialog: (id) => {
    const e = findById(store.events.value, id)
    if (e) openEdit(e)
  },
  openEventDetails: (id) => {
    const e = findById(store.events.value, id)
    if (e) openDetails(e)
  },
  closeDialogs: () => {
    dialog.details = null
    dialog.confirm = null
    dialog.more = null
    dialog.bulk = null
    dialog.filters = false
    dialog.editScope = null
    dialog.copyWeek = null
    dialog.import = false
    dialog.export = false
    closeForm()
  },
  getLoadStatus: () => store.status.value,
  getEngine: () => engine,
}
defineExpose(exposed)
</script>

<template>
  <div
    ref="root"
    class="vsch"
    :class="[
      `vsch--${theme.mode.value}`,
      `vsch--bp-${breakpoint}`,
      `vsch--view-${currentView}`,
      {
        'vsch--dragging': drag.active,
        'vsch--rtl': rtl,
        'vsch--static-headers': !config.calendar.stickyHeaderDates,
      },
    ]"
    :data-vsch-theme="theme.mode.value"
    :dir="rtl ? 'rtl' : 'ltr'"
    :style="rootStyle"
    :aria-busy="isLoading"
  >
    <slot name="header" v-bind="toolbarSlotProps" />

    <slot name="toolbar" v-bind="toolbarSlotProps">
      <SchedulerToolbar
        v-if="config.toolbar.show"
        :title="toolbarTitle"
        :view="currentView"
        :views="toolbarViews"
        :date="anchorDate"
        :search="filterStore.search.value"
        :layout="config.toolbar.layout"
        :buttons="config.toolbar.buttons"
        :labels="config.toolbar.labels"
        :icons="config.toolbar.icons"
        :view-switcher="switcherMode"
        :hidden-items="hiddenItems"
        :loading="isLoading"
        :active-filters="filterStore.activeCount.value"
        :sidebar-open="sidebarOpen"
        :compact="breakpoint === 'mobile'"
        :resources="resourceStore.resources.value"
        :selected-resource="selectedResource"
        @select-resource="selectResource"
        @prev="engine.prev()"
        @next="engine.next()"
        @today="engine.today()"
        @change-view="changeView($event as SchedulerViewName)"
        @goto-date="gotoDateString"
        @update:search="filterStore.search.value = $event"
        @create="openCreate()"
        @toggle-sidebar="toggleSidebar"
        @toggle-filters="dialog.filters = !dialog.filters"
        @refresh="store.refetch()"
        @copy-week="openCopyWeek"
        @import="dialog.import = true"
        @export="dialog.export = true"
      >
        <template v-if="$slots.toolbarStart" #start
          ><slot name="toolbarStart" v-bind="toolbarSlotProps"
        /></template>
        <template v-if="$slots.toolbarCenter" #center
          ><slot name="toolbarCenter" v-bind="toolbarSlotProps"
        /></template>
        <template v-if="$slots.toolbarEnd" #end
          ><slot name="toolbarEnd" v-bind="toolbarSlotProps"
        /></template>
        <template v-for="name in customToolbarItems" :key="name" #[`item-${name}`]>
          <slot :name="`toolbar-item-${name}`" v-bind="toolbarSlotProps" />
        </template>
      </SchedulerToolbar>
    </slot>

    <div class="vsch__body" :class="`vsch__body--sidebar-${config.sidebar.position}`">
      <SchedulerSidebar
        v-if="showSidebar"
        :sections="sidebarSections"
        :section-titles="sectionTitles"
        :position="config.sidebar.position"
        :open="sidebarOpen"
        :overlay="sidebarOverlay"
        @close="sidebarOpen = false"
      >
        <template v-if="$slots.sidebar" #top
          ><slot name="sidebar" v-bind="toolbarSlotProps"
        /></template>
        <template #section-miniCalendar>
          <SchedulerMiniCalendar
            :model-value="anchorDate"
            :first-day="config.calendar.firstDay"
            :locale="i18n.intlLocale.value"
            :timezone="timezone"
            :marked-dates="markedDates"
            :range-start="dayToString(engine.state.currentStart)"
            :range-end="dayToString(engine.state.currentEnd)"
            @update:model-value="gotoDateString"
          />
        </template>
        <template v-if="filters?.length" #section-filters>
          <SchedulerFilters
            :definitions="filters"
            :model-value="filterStore.values"
            @update:model-value="filterStore.setFilters($event)"
            @clear="filterStore.setFilters({})"
          />
        </template>
        <template v-if="resourceStore.resources.value.length" #section-resources>
          <SchedulerResourceList
            v-model="filterStore.selectedResourceIds.value"
            :resources="resourceStore.resources.value"
            :searchable="config.resources.searchable"
            :show-avatars="config.resources.showAvatars"
            :group-by="config.resources.groupBy"
            :counts="resourceCounts"
          />
        </template>
        <template #section-legend>
          <SchedulerLegend :statuses="config.statuses" :categories="config.categories" />
        </template>
        <template
          v-for="section in config.sidebar.sections.filter(
            (s) => !['miniCalendar', 'filters', 'resources', 'legend'].includes(s),
          )"
          :key="section"
          #[`section-${section}`]
        >
          <slot :name="`sidebar-section-${section}`" v-bind="toolbarSlotProps" />
        </template>
      </SchedulerSidebar>

      <main class="vsch__main" :style="mainStyle">
        <div v-if="store.status.value === 'error' && store.error.value" class="vsch__banner">
          <slot name="error" :error="store.error.value" :retry="store.refetch">
            <SchedulerErrorState :message="store.error.value.message" @retry="store.refetch()" />
          </slot>
        </div>
        <component
          :is="viewComponent"
          :key="currentView"
          :instances="instances"
          class="vsch__view"
        />
        <div v-if="isLoading" class="vsch__overlay vsch__overlay--loading">
          <slot name="loading"><SchedulerLoading /></slot>
        </div>
        <div v-else-if="showEmpty" class="vsch__overlay vsch__overlay--empty">
          <slot name="emptyState" :view="currentView" :range="engine.getDateRange()"
            ><SchedulerEmptyState
          /></slot>
        </div>
        <div
          v-else-if="showEmptyHint && $slots.emptyState"
          class="vsch__overlay vsch__overlay--empty"
        >
          <slot name="emptyState" :view="currentView" :range="engine.getDateRange()" />
        </div>
      </main>
    </div>

    <template v-if="builtIn">
      <SchedulerEventDetails
        :open="!!dialog.details"
        :event="dialog.details"
        :when="detailsWhen"
        :statuses="config.statuses"
        :resource-names="detailsResources"
        :category-label="detailsCategory"
        :color="dialog.details ? ctx.colorsOf(dialog.details).backgroundColor : undefined"
        :can-edit="!!dialog.details && can('update', dialog.details)"
        :can-delete="!!dialog.details && can('delete', dialog.details)"
        :can-duplicate="!!dialog.details && can('duplicate', dialog.details) && can('create')"
        :can-change-status="
          !!dialog.details && can('update', dialog.details) && config.statuses.length > 0
        "
        @close="dialog.details = null"
        @edit="dialog.details && openEdit(dialog.details, dialog.occurrence)"
        @delete="dialog.details && requestDelete(dialog.details, dialog.occurrence)"
        @duplicate="dialog.details && doDuplicate(dialog.details)"
        @status="dialog.details && changeStatus(dialog.details, $event)"
      >
        <template v-if="$slots.eventDetails" #default="detailProps"
          ><slot name="eventDetails" v-bind="detailProps"
        /></template>
        <template v-if="$slots.eventActions" #actions="actionProps"
          ><slot name="eventActions" v-bind="actionProps"
        /></template>
      </SchedulerEventDetails>

      <SchedulerDialog
        v-if="$slots.eventForm"
        :open="!!dialog.form"
        :title="dialog.form?.mode === 'edit' ? i18n.t('editEvent') : i18n.t('createEvent')"
        :close-label="i18n.t('close')"
        :dismissible="false"
        @close="closeForm"
      >
        <slot
          v-if="dialog.form"
          name="eventForm"
          :mode="dialog.form.mode"
          :draft="dialog.form.draft"
          :errors="dialog.errors ?? {}"
          :saving="dialog.saving"
          :save="saveForm"
          :cancel="closeForm"
        />
      </SchedulerDialog>
      <SchedulerEventModal
        v-else
        :open="!!dialog.form"
        :mode="dialog.form?.mode ?? 'create'"
        :draft="dialog.form?.draft ?? null"
        :form="config.eventForm"
        :statuses="config.statuses"
        :categories="config.categories"
        :resources="resourceStore.resources.value"
        :errors="dialog.errors"
        :saving="dialog.saving"
        :default-duration="config.calendar.defaultEventDuration"
        :min-start="minStart"
        :locale="i18n.intlLocale.value"
        :first-day="config.calendar.firstDay"
        @save="saveForm"
        @cancel="closeForm"
      />

      <SchedulerDialog
        :open="!!dialog.confirm"
        role="alertdialog"
        size="sm"
        :title="i18n.t('confirmDeleteTitle')"
        :close-label="i18n.t('close')"
        @close="dialog.confirm = null"
      >
        <div v-if="dialog.confirm?.date" class="vsch-bulk">
          <label v-for="scope in seriesScopes" :key="scope.value" class="vsch-check">
            <input v-model="dialog.confirm.scope" type="radio" :value="scope.value" />
            <span>{{ scope.label }}</span>
          </label>
        </div>
        <p v-else>
          {{
            i18n.t(
              dialog.confirm?.event.recurrence
                ? 'confirmDeleteSeriesMessage'
                : 'confirmDeleteMessage',
              { title: dialog.confirm?.event.title || i18n.t('untitled') },
            )
          }}
        </p>
        <template #footer>
          <span class="vsch-spacer" />
          <button type="button" class="vsch-btn" autofocus @click="dialog.confirm = null">
            {{ i18n.t('cancel') }}
          </button>
          <button
            type="button"
            class="vsch-btn vsch-btn--danger"
            data-action="confirm-delete"
            @click="confirmDelete"
          >
            {{ i18n.t('delete') }}
          </button>
        </template>
      </SchedulerDialog>
    </template>

    <SchedulerDialog
      :open="!!dialog.editScope"
      size="sm"
      :title="i18n.t('editSeriesTitle')"
      :close-label="i18n.t('close')"
      @close="dialog.editScope = null"
    >
      <div v-if="dialog.editScope" class="vsch-choices">
        <button
          type="button"
          class="vsch-btn"
          data-action="edit-one"
          autofocus
          @click="openEditOccurrence(dialog.editScope.event, dialog.editScope.date)"
        >
          {{ i18n.t('onlyThisDate', { date: shortDate(dialog.editScope.date) }) }}
        </button>
        <button
          type="button"
          class="vsch-btn"
          data-action="edit-series"
          @click="openEdit(dialog.editScope.event)"
        >
          {{ i18n.t('wholeSeries') }}
        </button>
      </div>
    </SchedulerDialog>

    <SchedulerDialog
      :open="!!dialog.copyWeek"
      size="sm"
      :title="i18n.t('copyWeek')"
      :close-label="i18n.t('close')"
      :dismissible="!dialog.saving"
      @close="!dialog.saving && (dialog.copyWeek = null)"
    >
      <div v-if="dialog.copyWeek && copyPlan" class="vsch-bulk">
        <label class="vsch-label" for="vsch-copy-week">{{
          i18n.t('copyWeekTo', {
            week: engine.formatters.value.rangeTitle(sourceWeek, sourceWeek + 7),
          })
        }}</label>
        <input
          id="vsch-copy-week"
          v-model="dialog.copyWeek.date"
          class="vsch-input"
          type="date"
          autofocus
        />
        <div role="status">
          <p>{{ i18n.t('copyCount', { count: copyPlan.events.length }) }}</p>
          <p v-if="copyPlan.skipped" class="vsch-bulk__skipped">
            {{ i18n.t('copySkipped', { count: copyPlan.skipped }) }}
          </p>
        </div>
      </div>
      <template #footer>
        <span class="vsch-spacer" />
        <button
          type="button"
          class="vsch-btn"
          :disabled="dialog.saving"
          @click="dialog.copyWeek = null"
        >
          {{ i18n.t('cancel') }}
        </button>
        <button
          type="button"
          class="vsch-btn vsch-btn--primary"
          data-action="confirm-copy-week"
          :disabled="dialog.saving || !copyPlan?.events.length"
          @click="dialog.copyWeek && copyWeek(dialog.copyWeek.date)"
        >
          {{ i18n.t('copyWeek') }}
        </button>
      </template>
    </SchedulerDialog>

    <SchedulerImportDialog
      :open="dialog.import"
      :resources="importResources"
      :resource-id="selectedResource"
      :saving="dialog.saving"
      :check="checkImport"
      @close="dialog.import = false"
      @example="downloadExample"
      @import="runImport"
    />

    <SchedulerDialog
      :open="dialog.export"
      size="sm"
      :title="i18n.t('export')"
      :close-label="i18n.t('close')"
      @close="dialog.export = false"
    >
      <div class="vsch-choices">
        <button
          type="button"
          class="vsch-btn"
          data-action="export-xlsx"
          autofocus
          @click="exportEvents('xlsx')"
        >
          {{ i18n.t('exportExcel') }}
        </button>
        <button
          type="button"
          class="vsch-btn"
          data-action="export-csv"
          @click="exportEvents('csv')"
        >
          {{ i18n.t('exportCsv') }}
        </button>
        <button type="button" class="vsch-btn" data-action="print" @click="printEvents">
          {{ i18n.t('print') }}
        </button>
      </div>
    </SchedulerDialog>

    <div
      v-if="notice"
      class="vsch-notice"
      :class="{ 'vsch-notice--warning': notice.warning }"
      role="status"
    >
      <span>{{ notice.text }}</span>
      <button
        v-if="notice.undo"
        type="button"
        class="vsch-notice__action"
        data-action="undo"
        @click="undo"
      >
        {{ i18n.t('undo') }}
      </button>
      <button
        type="button"
        class="vsch-notice__close"
        :aria-label="i18n.t('close')"
        @click="closeNotice"
      >
        <SchedulerIcon name="close" :size="14" />
      </button>
    </div>

    <SchedulerDialog
      :open="!!dialog.bulk"
      role="alertdialog"
      size="sm"
      :title="dialog.bulk ? i18n.t('deleteAllFor', { title: dialog.bulk.resource.title }) : ''"
      :close-label="i18n.t('close')"
      :dismissible="!dialog.saving"
      @close="!dialog.saving && (dialog.bulk = null)"
    >
      <div v-if="dialog.bulk && bulkPlans" class="vsch-bulk">
        <label class="vsch-check">
          <input v-model="dialog.bulk.scope" type="radio" value="upcoming" autofocus />
          <span>{{ i18n.t('deleteUpcoming', { count: planSize(bulkPlans.upcoming) }) }}</span>
        </label>
        <label class="vsch-check">
          <input v-model="dialog.bulk.scope" type="radio" value="all" />
          <span>{{ i18n.t('deleteEverything', { count: planSize(bulkPlans.all) }) }}</span>
        </label>
        <p v-if="bulkPlans[dialog.bulk.scope].skipped.length" class="vsch-bulk__skipped">
          {{ i18n.t('deleteSkipped', { count: bulkPlans[dialog.bulk.scope].skipped.length }) }}
        </p>
      </div>
      <template #footer>
        <span class="vsch-spacer" />
        <button
          type="button"
          class="vsch-btn"
          :disabled="dialog.saving"
          @click="dialog.bulk = null"
        >
          {{ i18n.t('cancel') }}
        </button>
        <button
          type="button"
          class="vsch-btn vsch-btn--danger"
          data-action="confirm-delete-all"
          :disabled="
            dialog.saving || !dialog.bulk || !bulkPlans || !planSize(bulkPlans[dialog.bulk.scope])
          "
          @click="confirmBulkDelete"
        >
          {{ i18n.t('delete') }}
        </button>
      </template>
    </SchedulerDialog>

    <SchedulerDialog
      :open="!!dialog.note"
      size="sm"
      :title="dialog.note ? i18n.t('editNote', { title: dialog.note.resource.title }) : ''"
      :close-label="i18n.t('close')"
      @close="dialog.note = null"
    >
      <form v-if="dialog.note" class="vsch-note-form" @submit.prevent="saveResourceNote">
        <label class="vsch-sr-only" for="vsch-note-text">{{ i18n.t('note') }}</label>
        <textarea
          id="vsch-note-text"
          v-model="dialog.note.text"
          class="vsch-input"
          maxlength="1000"
          autofocus
          :placeholder="i18n.t('notePlaceholder')"
          @keydown.ctrl.enter.prevent="saveResourceNote"
          @keydown.meta.enter.prevent="saveResourceNote"
        />
        <div class="vsch-note-form__count">{{ dialog.note.text.length }}/1000</div>
      </form>
      <template #footer>
        <span class="vsch-spacer" />
        <button type="button" class="vsch-btn" @click="dialog.note = null">
          {{ i18n.t('cancel') }}
        </button>
        <button
          type="button"
          class="vsch-btn vsch-btn--primary"
          data-action="save-note"
          @click="saveResourceNote"
        >
          {{ i18n.t('save') }}
        </button>
      </template>
    </SchedulerDialog>

    <SchedulerDialog
      :open="!!dialog.more"
      size="sm"
      :title="moreTitle"
      :close-label="i18n.t('close')"
      @close="dialog.more = null"
    >
      <div class="vsch-more-list">
        <EventChip
          v-for="inst in dialog.more?.instances ?? []"
          :key="inst.key"
          :instance="inst"
          variant="block"
          layout="list"
        />
      </div>
    </SchedulerDialog>

    <SchedulerDialog
      :open="dialog.filters"
      size="sm"
      :title="i18n.t('filters')"
      :close-label="i18n.t('close')"
      @close="dialog.filters = false"
    >
      <SchedulerFilters
        v-if="filters?.length"
        :definitions="filters"
        :model-value="filterStore.values"
        @update:model-value="filterStore.setFilters($event)"
        @clear="filterStore.setFilters({})"
      />
      <SchedulerResourceList
        v-if="resourceStore.resources.value.length"
        v-model="filterStore.selectedResourceIds.value"
        :resources="resourceStore.resources.value"
        :searchable="config.resources.searchable"
        :show-avatars="config.resources.showAvatars"
        :group-by="config.resources.groupBy"
        :counts="resourceCounts"
      />
    </SchedulerDialog>

    <div class="vsch-sr-only" aria-live="polite" aria-atomic="true">{{ liveMessage }}</div>
  </div>
</template>
