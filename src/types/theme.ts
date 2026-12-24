export type SchedulerThemeMode = 'light' | 'dark' | 'system'

/** Design tokens. Each maps to a `--scheduler-*` CSS variable. */
export interface SchedulerThemeTokens {
  primary: string
  primaryText: string
  secondary: string
  background: string
  surface: string
  surfaceAlt: string
  text: string
  muted: string
  border: string
  todayBackground: string
  hover: string
  danger: string
  success: string
  warning: string
  focusRing: string
  nowIndicator: string
  radius: string
  eventRadius: string
  eventPadding: string
  eventFontSize: string
  eventFontWeight: string
  eventMinHeight: string
  toolbarHeight: string
  sidebarWidth: string
  fontFamily: string
  fontSize: string
  shadow: string
}

export interface SchedulerThemeConfig extends Partial<SchedulerThemeTokens> {
  /** Base palette. Defaults to `light`. */
  mode?: SchedulerThemeMode
  /** Raw CSS variables to set on the root element, e.g. `{ '--my-brand-accent': '#ff6600' }`. */
  cssVars?: Record<string, string>
}

export type SchedulerTheme = SchedulerThemeMode | SchedulerThemeConfig
