import type { InjectionKey } from 'vue'
import type { SchedulerGlobalOptions } from '../types/scheduler'

/** Options registered with `app.use(VueScheduler, options)`. */
export const GLOBAL_OPTIONS: InjectionKey<SchedulerGlobalOptions> = Symbol('vue-scheduler-global')
