import { computed, getCurrentScope, onScopeDispose, ref } from 'vue'
import type { SchedulerTheme, SchedulerThemeConfig, SchedulerThemeTokens } from '../types/theme'

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

/** CSS variable name for a token: `eventRadius` → `--scheduler-event-radius`. */
export function themeVar(token: keyof SchedulerThemeTokens): string {
  return `--scheduler-${kebab(token)}`
}

/** Inline style declaring the CSS variables of a theme object. */
export function themeToStyle(theme: SchedulerThemeConfig | undefined): Record<string, string> {
  const style: Record<string, string> = {}
  if (!theme) return style
  for (const [key, value] of Object.entries(theme)) {
    if (
      key === 'mode' ||
      key === 'cssVars' ||
      value === undefined ||
      value === null ||
      value === ''
    )
      continue
    style[themeVar(key as keyof SchedulerThemeTokens)] = String(value)
  }
  for (const [name, value] of Object.entries(theme.cssVars ?? {})) {
    style[name.startsWith('--') ? name : `--${name}`] = value
  }
  return style
}

function prefersDark(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false
}

/**
 * Resolve a theme prop to a light/dark mode plus inline CSS variables.
 * `system` follows `prefers-color-scheme` live. Changing the theme never
 * requires rebuilding: everything is CSS variables.
 */
export function useSchedulerTheme(theme: () => SchedulerTheme | undefined) {
  const systemDark = ref(prefersDark())
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => (systemDark.value = e.matches)
    query.addEventListener?.('change', onChange)
    if (getCurrentScope()) onScopeDispose(() => query.removeEventListener?.('change', onChange))
  }
  const config = computed<SchedulerThemeConfig>(() => {
    const t = theme()
    return typeof t === 'string' ? { mode: t } : (t ?? {})
  })
  const mode = computed<'light' | 'dark'>(() => {
    const m = config.value.mode ?? 'light'
    return m === 'system' ? (systemDark.value ? 'dark' : 'light') : m
  })
  const style = computed(() => themeToStyle(config.value))
  return { mode, style, config }
}
