import { computed } from 'vue'
import { getLocale, interpolate, resolveMessages } from '../locales'
import type { SchedulerMessages } from '../types/i18n'

type StringKeys = {
  [K in keyof SchedulerMessages]-?: SchedulerMessages[K] extends string ? K : never
}[keyof SchedulerMessages]
export type SchedulerMessageKey = StringKeys

/** Locale resolution: registered locale → English fallback → per-instance overrides. */
export function useSchedulerI18n(
  locale: () => string | undefined,
  overrides: () => Partial<SchedulerMessages> | undefined,
) {
  const definition = computed(() => getLocale(locale()))
  const messages = computed(() => resolveMessages(locale(), overrides()))
  const intlLocale = computed(() => definition.value?.intlLocale ?? locale() ?? 'en')
  const direction = computed(() => definition.value?.direction ?? 'ltr')
  function t(key: SchedulerMessageKey, params?: Record<string, string | number>): string {
    return interpolate(messages.value[key], params)
  }
  function viewName(view: string): string {
    return messages.value.viewNames[view] ?? view
  }
  return { definition, messages, intlLocale, direction, t, viewName }
}

export type SchedulerI18n = ReturnType<typeof useSchedulerI18n>
