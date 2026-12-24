# Theming

All visuals come from CSS variables on the `.vsch` root. Themes switch instantly at runtime — no rebuild, no
Tailwind, no CSS-in-JS.

## Built-in themes

```vue
<Scheduler theme="light" />
<Scheduler theme="dark" />
<Scheduler theme="system" />  <!-- follows prefers-color-scheme live -->
```

## Theme objects

```vue
<Scheduler
  :theme="{
    mode: 'light',
    primary: '#2b4289',
    secondary: '#f69946',
    background: '#ffffff',
    surface: '#f8fafc',
    text: '#1e293b',
    border: '#e2e8f0',
    todayBackground: '#eff6ff',
    eventRadius: '8px',
    toolbarHeight: '64px',
    cssVars: { '--scheduler-grid-line': '#f1f5f9' },
  }"
/>
```

Tokens (all optional) and their CSS variables:

| Token | CSS variable | Light default |
| --- | --- | --- |
| `primary` | `--scheduler-primary` | `#3554d1` |
| `primaryText` | `--scheduler-primary-text` | `#ffffff` |
| `secondary` | `--scheduler-secondary` | `#f08c3a` |
| `background` | `--scheduler-background` | `#ffffff` |
| `surface` | `--scheduler-surface` | `#f7f8fb` |
| `surfaceAlt` | `--scheduler-surface-alt` | `#eef1f6` |
| `text` | `--scheduler-text` | `#1c2333` |
| `muted` | `--scheduler-muted` | `#667085` |
| `border` | `--scheduler-border` | `#e3e7ee` |
| `todayBackground` | `--scheduler-today-background` | `#f1f5ff` |
| `hover` | `--scheduler-hover` | primary @ 7% |
| `danger` / `success` / `warning` | `--scheduler-danger` … | |
| `focusRing` | `--scheduler-focus-ring` | primary |
| `nowIndicator` | `--scheduler-now-indicator` | `#e5484d` |
| `radius` | `--scheduler-radius` | `10px` |
| `eventRadius` | `--scheduler-event-radius` | `6px` |
| `eventPadding` | `--scheduler-event-padding` | `2px 6px` |
| `eventFontSize` | `--scheduler-event-font-size` | `12px` |
| `eventFontWeight` | `--scheduler-event-font-weight` | `500` |
| `eventMinHeight` | `--scheduler-event-min-height` | `20px` |
| `toolbarHeight` | `--scheduler-toolbar-height` | `60px` |
| `sidebarWidth` | `--scheduler-sidebar-width` | `272px` |
| `fontFamily` | `--scheduler-font-family` | system UI stack |
| `fontSize` | `--scheduler-font-size` | `14px` |
| `shadow` | `--scheduler-shadow` | |

Additional variables you can set via `cssVars` or plain CSS: `--scheduler-grid-line`, `--scheduler-selection`,
`--scheduler-nonbusiness`, `--scheduler-gutter-width`, `--scheduler-shadow-lg`.

## Plain CSS

```css
/* globally */
.vsch { --scheduler-primary: #0f766e; --scheduler-font-family: 'Inter', sans-serif; }
/* only dark mode */
.vsch[data-vsch-theme='dark'] { --scheduler-background: #0b1020; }
/* one instance */
.my-page .vsch { --scheduler-event-radius: 0; }
```

## Isolation

- Every class is prefixed `vsch-`; nothing styles global elements.
- The package does not depend on, or conflict with, Tailwind, Bootstrap, Vuetify, PrimeVue, etc.
- Inherit your app font with `fontFamily: 'inherit'`.

## Hooks for your own CSS

Root classes: `vsch--light|dark`, `vsch--bp-mobile|tablet|desktop`, `vsch--view-<view>`, `vsch--rtl`,
`vsch--dragging`. Events: `vsch-ev`, `vsch-status-<status>`, `vsch-ev--in-<layout>`, `vsch-ev--allday`, `vsch-ev--mirror`, `vsch-ev--invalid`, plus your `classNames`.
