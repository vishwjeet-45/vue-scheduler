import { computed } from 'vue'
import { interpolate, resolveMessages } from '../locales'
import type { SchedulerMessageKey } from '../composables/useSchedulerI18n'
import type { SchedulerMessages } from '../types/i18n'
import { useOptionalSchedulerContext } from './context'

/**
 * Translation function for sub-components. Inside <Scheduler> it uses the
 * scheduler's locale; standalone it uses English plus the optional overrides.
 */
export function useLabels(overrides?: () => Partial<SchedulerMessages> | undefined) {
  const ctx = useOptionalSchedulerContext()
  const fallback = computed(() => resolveMessages('en', overrides?.()))
  const messages = computed<SchedulerMessages>(() =>
    ctx ? { ...ctx.i18n.messages.value, ...overrides?.() } : fallback.value,
  )
  return {
    ctx,
    messages,
    t: (key: SchedulerMessageKey, params?: Record<string, string | number>) =>
      interpolate(messages.value[key], params),
  }
}
