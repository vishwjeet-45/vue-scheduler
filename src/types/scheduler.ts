import type { Component } from 'vue'
import type {
  SchedulerAction,
  SchedulerDateInput,
  SchedulerDateRange,
  SchedulerDeleteScope,
  SchedulerEvent,
  SchedulerEventDisplay,
  SchedulerEventDraft,
  SchedulerEventsCreatePayload,
  SchedulerEventsDeletePayload,
  SchedulerPermissionMap,
} from './events'
import type { SchedulerBusinessHours, SchedulerResource } from './resources'
import type { SchedulerApiOptions, SchedulerLoadStatus, SchedulerValidationErrors } from './api'
import type { SchedulerFilterState } from './filters'
import type { SchedulerApiError } from '../api/errors'
import type { CalendarEngine } from './engine'

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

/** Views rendered by the built-in engine. */
export type SchedulerBuiltinView =
  | 'month'
  | 'week'
  | 'day'
  | 'dayGridWeek'
  | 'dayGridDay'
  | 'listDay'
  | 'listWeek'
  | 'listMonth'
  | 'listYear'
  | 'year'
  | 'customRange'
  | 'timelineDay'
  | 'timelineWeek'
  | 'timelineMonth'
  | 'timelineCustom'
  | 'resourceDay'
  | 'resourceWeek'

/**
 * Alternative names accepted for compatibility with common calendar
 * conventions (`dayGridMonth` → `month`, `timeGridWeek` → `week`, …).
 */
export type SchedulerViewAlias =
  | 'dayGridMonth'
  | 'timeGridWeek'
  | 'timeGridDay'
  | 'multiMonthYear'
  | 'resourceTimelineDay'
  | 'resourceTimelineWeek'
  | 'resourceTimelineMonth'
  | 'resourceTimelineCustom'
  | 'resourceTimeGridDay'
  | 'resourceTimeGridWeek'

export type SchedulerViewName = SchedulerBuiltinView | SchedulerViewAlias

/** Option rendered by the view switcher. */
export interface SchedulerViewOption {
  value: string
  label: string
}

// ---------------------------------------------------------------------------
// Configuration sections
// ---------------------------------------------------------------------------

/** Icon: plain text/emoji, or a Vue component (e.g. from an icon library). */
export type SchedulerIcon = string | Component

export type SchedulerBuiltinToolbarItem =
  | 'prev'
  | 'next'
  | 'today'
  | 'title'
  | 'datePicker'
  | 'search'
  | 'filters'
  | 'viewSwitcher'
  | 'create'
  | 'sidebarToggle'
  | 'refresh'
  | 'resourceSelect'
  | 'copyWeek'
  | 'import'
  | 'export'

/** Built-in item or the name of a custom item rendered via the `toolbar-item-<name>` slot. */
export type SchedulerToolbarItem = SchedulerBuiltinToolbarItem | (string & {})

export interface SchedulerToolbarLayout {
  start: SchedulerToolbarItem[]
  center: SchedulerToolbarItem[]
  end: SchedulerToolbarItem[]
}

export interface SchedulerToolbarTitleContext {
  view: string
  range: SchedulerDateRange | null
  defaultTitle: string
}

export interface SchedulerToolbarConfig {
  show: boolean
  layout: SchedulerToolbarLayout
  /** Per-item visibility switches. */
  buttons: Partial<Record<SchedulerBuiltinToolbarItem, boolean>>
  /** Static title or formatter. */
  title?: string | ((ctx: SchedulerToolbarTitleContext) => string)
  /** Button label overrides (take precedence over locale messages). */
  labels: Partial<Record<SchedulerBuiltinToolbarItem, string>>
  icons: Partial<
    Record<
      | 'prev'
      | 'next'
      | 'today'
      | 'search'
      | 'filters'
      | 'create'
      | 'sidebarToggle'
      | 'refresh'
      | 'copyWeek'
      | 'import'
      | 'export',
      SchedulerIcon
    >
  >
  /** View switcher style. `auto` = buttons on wide screens, select on mobile. */
  viewSwitcher: 'buttons' | 'select' | 'auto'
}

export type SchedulerSidebarSection =
  'miniCalendar' | 'filters' | 'resources' | 'legend' | (string & {})

export interface SchedulerSidebarConfig {
  show: boolean
  position: 'left' | 'right'
  width: string
  collapsible: boolean
  /** Initial collapsed state. */
  collapsed: boolean
  /** Ordered sections; custom names render the `sidebar-section-<name>` slot. */
  sections: SchedulerSidebarSection[]
}

export interface SchedulerCustomRangeConfig {
  /** Base layout for the custom range view. */
  type: 'timeGrid' | 'dayGrid' | 'list'
  /** Number of days shown. */
  days: number
}

export interface SchedulerCalendarConfig {
  /** 0 = Sunday … 6 = Saturday. Defaults to the locale's value. */
  firstDay?: number
  weekends: boolean
  businessHours: boolean | SchedulerBusinessHours | SchedulerBusinessHours[]
  /** `HH:mm[:ss]` */
  slotDuration: string
  slotLabelInterval?: string
  snapDuration?: string
  slotMinTime: string
  slotMaxTime: string
  /** Initial scroll position in time-grid views. */
  scrollTime: string
  weekNumbers: boolean
  allDaySlot: boolean
  nowIndicator: boolean
  /** Max event rows per day cell before "+N more". `false` = unlimited. */
  dayMaxEvents: false | number
  /** What clicking "+N more" does. */
  moreLinkClick: 'popover' | 'day' | 'week' | (string & {})
  /** `true` → 12-hour clock, `false` → 24-hour clock, `undefined` → locale default. */
  hour12?: boolean
  /** Format of event / slot times. Overrides `hour12`. */
  timeFormat?: Intl.DateTimeFormatOptions
  /** Format of column headers. */
  dayHeaderFormat?: Intl.DateTimeFormatOptions
  /** Format of the toolbar title (single-month / single-day views). */
  titleFormat?: Intl.DateTimeFormatOptions
  /** Format of list-view day headings. */
  listDayFormat?: Intl.DateTimeFormatOptions
  /** `'auto'` (grow with content), number of px, or any CSS length. */
  height: string | number
  /** Minimum height of the calendar area (CSS length or px). */
  minHeight?: string | number
  /** Keep column headers visible while scrolling. */
  stickyHeaderDates: boolean
  /** Day numbers/headers navigate to the day view. */
  navLinks: boolean
  displayEventTime: boolean
  displayEventEnd: boolean
  /** Default display of events in day grids: `block` bars or `list-item` dots. */
  eventDisplay: SchedulerEventDisplay
  customRange: SchedulerCustomRangeConfig
  /** Days shown by `timelineCustom`. */
  timelineDays: number
  /** Slot size of the day timeline (`HH:mm`). */
  timelineSlotDuration: string
  /** Show 6 weeks in every month view (stable height). */
  fixedWeekCount: boolean
  /** Pixel height of one time slot in week/day views. */
  slotHeight: number
  /** Restrict navigation to this range. */
  validRange?: { start?: SchedulerDateInput; end?: SchedulerDateInput }
  /** Default duration (minutes) for new timed events. */
  defaultEventDuration: number
}

export interface SchedulerEventStyleConfig {
  borderRadius?: string
  padding?: string
  fontSize?: string
  fontWeight?: string | number
  minHeight?: string
  /** Which attribute determines the event's default colour. */
  colorBy: 'event' | 'status' | 'category' | 'resource'
  showStatusBadge: boolean
  showIcon: boolean
  showDescription: boolean
  showLocation: boolean
}

export interface SchedulerInteractionsConfig {
  dragAndDrop: boolean
  resize: boolean
  eventClick: boolean
  eventDoubleClick: boolean
  dateClick: boolean
  selectRange: boolean
  create: boolean
  edit: boolean
  delete: boolean
  duplicate: boolean
  /** Accept elements dragged from outside the calendar (see `useExternalDraggable`). */
  externalDrop: boolean
  /** Disallow events overlapping each other. */
  preventOverlap: boolean
  /**
   * Refuse new events that start in the past, and moving events into the past
   * (form, click, select, drag, resize, duplicate, external drop). Default `false`.
   */
  preventPast: boolean
  /**
   * Refuse events outside the working hours (`businessHours` of the resource, otherwise
   * `calendar.businessHours`). Default `false`.
   */
  enforceBusinessHours: boolean
  /** Offer **Undo** for a few seconds after deleting, copying a week or importing. Default `false`. */
  undo: boolean
  /** Adjust or skip (`null`) each event copied to another week, e.g. to reset its status. */
  copyEvent?: (copy: SchedulerEvent, original: SchedulerEvent) => SchedulerEvent | null
  /** Built-in gesture that opens the create dialog. */
  createOn: 'select' | 'dateClick' | 'both' | 'none'
  eventClickAction: 'details' | 'edit' | 'none'
  eventDoubleClickAction: 'edit' | 'details' | 'none'
  confirmDelete: boolean
  /** Render the built-in details / edit / confirm dialogs. Disable to build your own UI. */
  builtInDialogs: boolean
}

export type SchedulerFormField =
  | 'title'
  | 'start'
  | 'end'
  | 'allDay'
  | 'description'
  | 'location'
  | 'status'
  | 'category'
  | 'resource'
  | 'color'
  /** Daily, weekly or monthly repeat with an optional last date. */
  | 'recurrence'

/** Extra import / export column, stored in `extendedProps[field]`. */
export interface SchedulerExtraColumn {
  field: string
  label: string
  /** Value shown in the example file. */
  example?: string
}

export interface SchedulerTransferConfig {
  /** File name without extension. */
  fileName: string
  extraColumns: SchedulerExtraColumn[]
}

/** Option of `SchedulerSelect`. */
export interface SchedulerSelectOption {
  value: string
  label: string
  /** Secondary text, also searched (e.g. `On leave`). */
  hint?: string
  color?: string
  disabled?: boolean
}

export interface SchedulerEventFormConfig {
  fields: SchedulerFormField[]
  required: SchedulerFormField[]
  /** Extra client-side validation. Return field errors to block saving. */
  validate?: (draft: SchedulerEventDraft) => SchedulerValidationErrors | void
}

export interface SchedulerStatusDefinition {
  value: string
  label: string
  color: string
  textColor?: string
  icon?: string
}

export interface SchedulerCategoryDefinition {
  value: string
  label: string
  color: string
  textColor?: string
}

export interface SchedulerResponsiveConfig {
  /** Container widths (px) below which the layout is `mobile` / `tablet`. */
  breakpoints: { mobile: number; tablet: number }
  /** View to switch to automatically on small containers. */
  mobileView?: SchedulerViewName
  tabletView?: SchedulerViewName
  /** Turn the sidebar into an overlay drawer at this size and below. */
  collapseSidebarOn: 'mobile' | 'tablet' | 'never'
}

export interface SchedulerResourceConfig {
  /** Resource field used for grouping. Default `group`. */
  groupBy?: string
  showAvatars: boolean
  searchable: boolean
  /** Header text of the resource column in timeline views. */
  areaHeaderText?: string
  /** Width of the resource column in timeline views. */
  areaWidth: string
  /**
   * Row / column for events without a resource. `auto` shows it when there are
   * such events, `always` keeps it as a place to create or drop unassigned events.
   */
  unassigned: 'auto' | 'always' | 'never'
  /** Show the booked hours of the week on each resource row / column. Default `false`. */
  showHours: boolean
  /** Warn when a resource has more booked hours in a week. Per resource: `maxWeeklyHours`. */
  maxWeeklyHours?: number
  /** Button on each resource row / column that deletes all its events. Default `false`. */
  bulkDelete: boolean
  /** Let users write a note on each resource row / column (shown on hover). Default `false`. */
  notes: boolean
}

export type SchedulerBreakpoint = 'mobile' | 'tablet' | 'desktop'

/** Complete configuration. Every key is optional on input and deep-merged with defaults. */
export interface SchedulerResolvedConfig {
  views: SchedulerViewName[]
  defaultView: SchedulerViewName
  initialDate?: SchedulerDateInput
  toolbar: SchedulerToolbarConfig
  sidebar: SchedulerSidebarConfig
  calendar: SchedulerCalendarConfig
  eventStyle: SchedulerEventStyleConfig
  interactions: SchedulerInteractionsConfig
  eventForm: SchedulerEventFormConfig
  statuses: SchedulerStatusDefinition[]
  categories: SchedulerCategoryDefinition[]
  permissions: Partial<SchedulerPermissionMap>
  responsive: SchedulerResponsiveConfig
  resources: SchedulerResourceConfig
  api: SchedulerApiOptions
  /** Import and export files. */
  transfer: SchedulerTransferConfig
  /**
   * Statuses of events that no longer take up time, e.g. `['cancelled']`. They do not block
   * other events, do not count as booked hours and are not copied to another week.
   */
  inactiveStatuses: string[]
  /**
   * Fields matched by the search box. Paths may point into `extendedProps`;
   * `resource` matches the titles of the assigned resources.
   */
  searchFields: string[]
  showEmptyState: boolean
}

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<unknown>
    ? T[K]
    : T[K] extends (...args: never[]) => unknown
      ? T[K]
      : T[K] extends object
        ? DeepPartial<T[K]>
        : T[K]
}

export type SchedulerConfig = DeepPartial<SchedulerResolvedConfig>

/** Resolves an action for an event. Return `undefined` to fall back to default rules. */
export type SchedulerPermissionResolver = (
  action: SchedulerAction,
  event?: SchedulerEvent,
) => boolean | undefined

// ---------------------------------------------------------------------------
// Errors surfaced through `@error`
// ---------------------------------------------------------------------------

export interface SchedulerErrorPayload {
  error: SchedulerApiError
  operation: string
}

// ---------------------------------------------------------------------------
// Imperative API (component ref / useScheduler)
// ---------------------------------------------------------------------------

export interface SchedulerExpose {
  next(): void
  prev(): void
  today(): void
  gotoDate(date: SchedulerDateInput): void
  changeView(view: SchedulerViewName, date?: SchedulerDateInput): void
  getCurrentDate(): Date | null
  getCurrentView(): SchedulerViewName | null
  getCurrentRange(): SchedulerDateRange | null
  /** All events in state (not only filtered/visible ones). */
  getEvents(): SchedulerEvent[]
  getVisibleEvents(): SchedulerEvent[]
  addEvent(event: SchedulerEventDraft): Promise<SchedulerEvent | null>
  updateEvent(
    event: Partial<SchedulerEvent> & Pick<SchedulerEvent, 'id'>,
  ): Promise<SchedulerEvent | null>
  removeEvent(id: string): Promise<boolean>
  /** Cancel one date of a repeating event, or that date and all later ones. */
  cancelOccurrence(id: string, date: string, scope?: 'one' | 'following'): Promise<boolean>
  /** Undo the last deletion, week copy or import. */
  undo(): Promise<boolean>
  /** Copy the events of the displayed week to the week containing `date`. */
  copyWeek(date: string): Promise<SchedulerEventsCreatePayload | null>
  /** Download the visible events. */
  exportEvents(format: 'csv' | 'xlsx'): void
  /** Print the visible events as a list. */
  print(): void
  openImportDialog(): void
  duplicateEvent(id: string): Promise<SchedulerEvent | null>
  /** Assign or re-assign an event; `null` leaves it unassigned. */
  assignResource(eventId: string, resourceId: string | null): Promise<SchedulerEvent | null>
  /**
   * Delete every event of a resource without asking. Events the user may not delete are
   * skipped; events shared with other resources only lose this one.
   */
  removeResourceEvents(
    resourceId: string,
    options?: { scope?: SchedulerDeleteScope },
  ): Promise<SchedulerEventsDeletePayload | null>
  updateEventStatus(eventId: string, status: string): Promise<SchedulerEvent | null>
  refetchEvents(): Promise<void>
  refetchResources(): Promise<void>
  getResources(): SchedulerResource[]
  /** Add a resource (persisted through `dataProvider.createResource` when available). Resolves `true` on success. */
  addResource(resource: Omit<SchedulerResource, 'id'> & { id?: string }): Promise<boolean>
  /** Merge a patch into a resource (`dataProvider.updateResource`). */
  updateResource(
    resource: Partial<SchedulerResource> & Pick<SchedulerResource, 'id'>,
  ): Promise<boolean>
  /** Remove a resource (`dataProvider.deleteResource`). Its events keep their `resourceId`. */
  removeResource(id: string): Promise<boolean>
  setFilters(filters: SchedulerFilterState): void
  setSearch(term: string): void
  clearFilters(): void
  openCreateDialog(defaults?: Partial<SchedulerEventDraft>): void
  openEditDialog(id: string): void
  openEventDetails(id: string): void
  closeDialogs(): void
  getLoadStatus(): SchedulerLoadStatus
  /** Advanced escape hatch: the internal calendar engine (navigation state and date maths). */
  getEngine(): CalendarEngine
}

// ---------------------------------------------------------------------------
// Global plugin options (app.use)
// ---------------------------------------------------------------------------

export interface SchedulerGlobalOptions {
  /** Defaults merged into every <Scheduler>'s config. */
  defaults?: SchedulerConfig
  locale?: string
  timezone?: string
  /** Component name prefix. Default `Scheduler` → `<Scheduler>`, `<SchedulerToolbar>`. */
  prefix?: string
}
