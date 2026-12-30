/** Every user-visible label rendered by the package. Use `{name}` for interpolation. */
export interface SchedulerMessages {
  today: string
  previous: string
  next: string
  refresh: string
  datePicker: string
  search: string
  searchPlaceholder: string
  clearSearch: string
  filters: string
  clearFilters: string
  allOption: string
  dateFrom: string
  dateTo: string
  toggleSidebar: string
  closeSidebar: string
  views: string
  viewNames: Record<string, string>
  createEvent: string
  editEvent: string
  eventDetails: string
  save: string
  saving: string
  cancel: string
  close: string
  delete: string
  edit: string
  duplicate: string
  confirmDeleteTitle: string
  confirmDeleteMessage: string
  fieldTitle: string
  fieldStart: string
  fieldEnd: string
  fieldAllDay: string
  fieldDescription: string
  fieldLocation: string
  fieldStatus: string
  fieldCategory: string
  fieldResource: string
  fieldColor: string
  noneOption: string
  required: string
  endBeforeStart: string
  /** Shown when a change would overlap an event it may not overlap. */
  overlapNotAllowed: string
  invalidDate: string
  loading: string
  errorTitle: string
  errorGeneric: string
  retry: string
  noEvents: string
  noEventsHint: string
  legend: string
  status: string
  categories: string
  resources: string
  resourceSearchPlaceholder: string
  allResources: string
  resourceSelect: string
  note: string
  addNote: string
  editNote: string
  notePlaceholder: string
  unavailable: string
  miniCalendar: string
  previousMonth: string
  nextMonth: string
  allDay: string
  moreEvents: string
  eventAriaLabel: string
  week: string
  unassigned: string
  noResources: string
  moveEvent: string
  untitled: string
  selectSearchPlaceholder: string
  noMatches: string
  pastNotAllowed: string
  fieldRecurrence: string
  repeatOn: string
  repeatUntil: string
  repeatsEvery: string
  repeatTooLong: string
  confirmDeleteSeriesMessage: string
  deleteAllFor: string
  deleteUpcoming: string
  deleteEverything: string
  deleteSkipped: string
  repeatEvery: string
  repeatDays: string
  repeatWeeks: string
  repeatMonths: string
  repeatMonthlyHint: string
  everyDay: string
  everyNDays: string
  everyNWeeks: string
  everyMonth: string
  everyNMonths: string
  onlyThisDate: string
  thisAndFollowing: string
  wholeSeries: string
  editSeriesTitle: string
  undo: string
  deletedCount: string
  undone: string
  outsideHours: string
  hoursExceeded: string
  hoursBooked: string
  copyWeek: string
  copyWeekTo: string
  copyCount: string
  copySkipped: string
  createdCount: string
  import: string
  importHint: string
  importFile: string
  importResource: string
  exampleCsv: string
  exampleExcel: string
  importReady: string
  importProblems: string
  importRow: string
  importNoColumns: string
  importBadDate: string
  importBadTime: string
  importBadRepeat: string
  importUnknownResource: string
  importDuplicate: string
  importFailed: string
  importTooLarge: string
  export: string
  exportCsv: string
  exportExcel: string
  print: string
  columnDate: string
  columnHours: string
  columnRepeat: string
  columnRepeatUntil: string
  validationFailed: string
  /** Optional custom month names (12, January first). Overrides Intl names in titles. */
  monthNames?: string[]
  /** Optional custom day names (7, Sunday first). Overrides Intl names in column headers. */
  dayNames?: string[]
}

export interface SchedulerLocaleDefinition {
  /** BCP-47 code, e.g. `en-au`. */
  code: string
  /** Messages. Missing keys fall back to English. */
  messages: Partial<SchedulerMessages>
  /** Locale passed to `Intl` for dates. Defaults to `code`. */
  intlLocale?: string
  /** First day of week for this locale (0 = Sunday). */
  firstDay?: number
  /** Default clock for this locale. */
  hour12?: boolean
  direction?: 'ltr' | 'rtl'
}
