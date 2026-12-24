import type { SchedulerLocaleDefinition, SchedulerMessages } from '../types/i18n'
import { en } from './en'
import { enAu } from './en-au'
import { hi } from './hi'

const registry = new Map<string, SchedulerLocaleDefinition>()

/** Register (or replace) a locale. Codes are case-insensitive. */
export function registerLocale(definition: SchedulerLocaleDefinition): void {
  registry.set(definition.code.toLowerCase(), definition)
}

/** Look up a locale; tries the full code then the base language (`en-gb` → `en`). */
export function getLocale(code: string | undefined): SchedulerLocaleDefinition | undefined {
  if (!code) return undefined
  const key = code.toLowerCase()
  return registry.get(key) ?? registry.get(key.split('-')[0]!)
}

export function getRegisteredLocales(): string[] {
  return [...registry.keys()]
}

registerLocale({ code: 'en', intlLocale: 'en-US', messages: {}, firstDay: 0, direction: 'ltr' })
registerLocale(enAu)
registerLocale(hi)

/** Merge English → locale → overrides. `viewNames` is merged key-by-key. */
export function resolveMessages(
  code: string | undefined,
  overrides?: Partial<SchedulerMessages>,
): SchedulerMessages {
  const locale = getLocale(code)?.messages ?? {}
  return {
    ...en,
    ...locale,
    ...overrides,
    viewNames: { ...en.viewNames, ...locale.viewNames, ...overrides?.viewNames },
  }
}

/** Interpolate `{name}` placeholders. Unknown placeholders are left untouched. */
export function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  )
}

export { en, enAu, hi }
