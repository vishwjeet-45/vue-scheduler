/**
 * @vishwjeet/vue-scheduler — dependency-free Vue 3 scheduler.
 * Import styles once: `import '@vishwjeet/vue-scheduler/style.css'`.
 */
import { VueSchedulerPlugin } from './plugins/install'

// Components
export { default as Scheduler } from './components/Scheduler.vue'
export { default as SchedulerToolbar } from './components/SchedulerToolbar.vue'
export { default as SchedulerViewSwitcher } from './components/SchedulerViewSwitcher.vue'
export { default as SchedulerSelect } from './components/SchedulerSelect.vue'
export { default as SchedulerSearch } from './components/SchedulerSearch.vue'
export { default as SchedulerSidebar } from './components/SchedulerSidebar.vue'
export { default as SchedulerMiniCalendar } from './components/SchedulerMiniCalendar.vue'
export { default as SchedulerFilters } from './components/SchedulerFilters.vue'
export { default as SchedulerResourceList } from './components/SchedulerResourceList.vue'
export { default as SchedulerLegend } from './components/SchedulerLegend.vue'
export { default as SchedulerEventContent } from './components/SchedulerEventContent.vue'
export { default as SchedulerEventModal } from './components/SchedulerEventModal.vue'
export { default as SchedulerEventDetails } from './components/SchedulerEventDetails.vue'
export { default as SchedulerDialog } from './components/SchedulerDialog.vue'
export { default as SchedulerEmptyState } from './components/SchedulerEmptyState.vue'
export { default as SchedulerLoading } from './components/SchedulerLoading.vue'
export { default as SchedulerErrorState } from './components/SchedulerErrorState.vue'
export { default as SchedulerIcon } from './components/SchedulerIcon.vue'

// Composables
export { useScheduler } from './composables/useScheduler'
export {
  useSchedulerEvents,
  type EventStoreOptions,
  type MutationResult,
  type SchedulerEventStore,
} from './composables/useSchedulerEvents'
export {
  useSchedulerResources,
  type SchedulerResourceStore,
} from './composables/useSchedulerResources'
export {
  useSchedulerFilters,
  matchFilter,
  type SchedulerFilterStore,
} from './composables/useSchedulerFilters'
export {
  useSchedulerPermissions,
  createPermissionChecker,
  type SchedulerCan,
} from './composables/useSchedulerPermissions'
export { useSchedulerTheme, themeToStyle, themeVar } from './composables/useSchedulerTheme'
export { useSchedulerI18n } from './composables/useSchedulerI18n'
export {
  useExternalDraggable,
  type ExternalDraggableOptions,
} from './composables/useExternalDraggable'

// API integration
export { createFetchClient, type FetchClientOptions } from './api/fetchClient'
export { createAxiosClient, type AxiosLikeInstance } from './api/axiosClient'
export {
  createRestDataProvider,
  normalizeEventRecord,
  normalizeResourceRecord,
  parseListPayload,
  type RestDataProviderOptions,
  type RestEndpoints,
  type RestQueryParamNames,
  type RestTransforms,
  type SchedulerEndpoint,
} from './api/restProvider'
export {
  SchedulerApiError,
  isSchedulerApiError,
  normalizeError,
  extractValidationErrors,
  createHttpError,
} from './api/errors'
export { withRetry } from './api/retry'
export { buildQueryString, interpolatePath, joinUrl } from './api/query'

// Engine (advanced)
export { createCalendarEngine, type InternalCalendarEngine } from './engine/engine'
export { createZone, type Zone, type WallTime } from './engine/zone'
export { resolveViewName, VIEW_DEFINITIONS, VIEW_ALIASES } from './engine/views'

// Locales
export {
  registerLocale,
  getLocale,
  getRegisteredLocales,
  resolveMessages,
  en,
  enAu,
  hi,
} from './locales'

// Utilities
export {
  cloneEvent,
  mergeEvent,
  duplicateEvent,
  getEventField,
  getEventResourceIds,
  readableTextColor,
} from './utils/event'
export {
  validateConfig,
  validateEvent,
  validateEventDraft,
  findDuplicateIds,
  type SchedulerConfigIssue,
} from './utils/validation'
export { toInputValue, formatDateTime, isValidTimeZone, parseIso } from './utils/date'
export { parseCsv, toCsv, type SchedulerCell } from './utils/csv'
export { readXlsx, writeXlsx } from './utils/xlsx'
export { createDefaultConfig } from './core/defaults'

// Types
export type * from './types/events'
export type * from './types/resources'
export type * from './types/filters'
export type * from './types/theme'
export type * from './types/api'
export type * from './types/i18n'
export type * from './types/slots'
export type * from './types/engine'
export type * from './types/scheduler'

export { VueSchedulerPlugin }
export default VueSchedulerPlugin
