# Installation

## Requirements

- Vue **3.3+** (peer dependency — the only one)
- Any bundler that understands ES modules (Vite, webpack 5, Rspack, Rollup, Nuxt …)
- No CSS framework, no date library, no HTTP library required

```bash
npm install @vishwjeet/vue-scheduler
# or
pnpm add @vishwjeet/vue-scheduler
yarn add @vishwjeet/vue-scheduler
```

## Global registration (plugin)

```ts
import { createApp } from 'vue'
import VueScheduler from '@vishwjeet/vue-scheduler'
import '@vishwjeet/vue-scheduler/style.css'
import App from './App.vue'

const app = createApp(App)
app.use(VueScheduler, {
  // all optional
  locale: 'en-au',
  timezone: 'Australia/Sydney',
  defaults: { calendar: { firstDay: 1, businessHours: true } }, // merged into every <Scheduler> config
  prefix: 'Scheduler', // component name prefix → <Scheduler>, <SchedulerToolbar>, …
})
app.mount('#app')
```

The plugin registers `<Scheduler>` and the building blocks (`<SchedulerToolbar>`, `<SchedulerMiniCalendar>`,
`<SchedulerFilters>`, `<SchedulerResourceList>`, `<SchedulerLegend>`, `<SchedulerEventContent>`, …).

## Local imports (tree-shaking)

```ts
import { Scheduler } from '@vishwjeet/vue-scheduler'
import '@vishwjeet/vue-scheduler/style.css'
```

The package is marked `sideEffects: ["**/*.css"]`, so unused components, composables and utilities are removed
from your bundle.

## Styles

`style.css` contains everything (≈ 45 kB, ≈ 7 kB gzip). All rules are prefixed with `.vsch` and every colour,
radius and size is a `--scheduler-*` CSS variable, so the styles don't leak into your app and can be themed
without rebuilding — see [Theming](theming.md).

## TypeScript

Types ship with the package (`dist/index.d.ts`). Everything is exported:

```ts
import type { SchedulerEvent, SchedulerConfig, SchedulerExpose, SchedulerDataProvider } from '@vishwjeet/vue-scheduler'
```

## CommonJS

`require('@vishwjeet/vue-scheduler')` resolves to `dist/index.cjs`.

## SSR / Nuxt

The component renders on the server, but layout measurement, drag & drop and timezone "now" indicators are
browser features. Render the scheduler on the client only:

```vue
<ClientOnly><Scheduler v-model:events="events" /></ClientOnly>
```

## Trying a local build in another project

```bash
npm run build
npm pack                         # → vishwjeet-vue-scheduler-1.0.0.tgz
cd ../my-app && npm install ../calendar-package/vishwjeet-vue-scheduler-1.0.0.tgz
```

`npm run verify:pack` automates exactly this: it creates a fresh Vite + Vue 3 app in a temporary folder,
installs the tarball, type-checks and builds the app and smoke-tests it in Chromium.
