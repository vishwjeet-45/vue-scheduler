import type { App, Plugin } from 'vue'
import Scheduler from '../components/Scheduler.vue'
import SchedulerDialog from '../components/SchedulerDialog.vue'
import SchedulerEmptyState from '../components/SchedulerEmptyState.vue'
import SchedulerErrorState from '../components/SchedulerErrorState.vue'
import SchedulerEventContent from '../components/SchedulerEventContent.vue'
import SchedulerEventDetails from '../components/SchedulerEventDetails.vue'
import SchedulerEventModal from '../components/SchedulerEventModal.vue'
import SchedulerFilters from '../components/SchedulerFilters.vue'
import SchedulerLegend from '../components/SchedulerLegend.vue'
import SchedulerLoading from '../components/SchedulerLoading.vue'
import SchedulerMiniCalendar from '../components/SchedulerMiniCalendar.vue'
import SchedulerResourceList from '../components/SchedulerResourceList.vue'
import SchedulerSearch from '../components/SchedulerSearch.vue'
import SchedulerSidebar from '../components/SchedulerSidebar.vue'
import SchedulerToolbar from '../components/SchedulerToolbar.vue'
import SchedulerViewSwitcher from '../components/SchedulerViewSwitcher.vue'
import { GLOBAL_OPTIONS } from '../core/global'
import type { SchedulerGlobalOptions } from '../types/scheduler'

const components = {
  '': Scheduler,
  Toolbar: SchedulerToolbar,
  ViewSwitcher: SchedulerViewSwitcher,
  Search: SchedulerSearch,
  Sidebar: SchedulerSidebar,
  MiniCalendar: SchedulerMiniCalendar,
  Filters: SchedulerFilters,
  ResourceList: SchedulerResourceList,
  Legend: SchedulerLegend,
  EventContent: SchedulerEventContent,
  EventModal: SchedulerEventModal,
  EventDetails: SchedulerEventDetails,
  Dialog: SchedulerDialog,
  EmptyState: SchedulerEmptyState,
  Loading: SchedulerLoading,
  ErrorState: SchedulerErrorState,
}

/**
 * Vue plugin: registers all components globally and provides default options.
 * `app.use(VueScheduler, { locale: 'en-au', timezone: 'Australia/Sydney', defaults: { … } })`
 */
export const VueSchedulerPlugin: Plugin<[SchedulerGlobalOptions?]> = {
  install(app: App, options: SchedulerGlobalOptions = {}) {
    const prefix = options.prefix ?? 'Scheduler'
    for (const [suffix, component] of Object.entries(components))
      app.component(`${prefix}${suffix}`, component)
    app.provide(GLOBAL_OPTIONS, options)
  },
}
