#!/usr/bin/env bash
# Verify the published artefact the way a consumer would use it:
#   1. build + `npm pack` the library
#   2. create a brand-new Vite + Vue 3 app in a temp directory (outside this repo)
#   3. install the tarball (no source files copied), import the plugin, CSS and types
#   4. type-check and build the consumer app, then smoke-test it in Chromium
#
# Usage: npm run verify:pack            (keeps the temp app path printed at the end)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${VERIFY_DIR:-$(mktemp -d -t vsch-consumer-XXXXXX)}"
cd "$ROOT"

echo "▶ Building library"
npm run build --silent
echo "▶ Packing"
TARBALL="$(npm pack --silent | tail -n1)"
mv "$TARBALL" "$WORK/"
echo "  $WORK/$TARBALL"
tar -tzf "$WORK/$TARBALL" | sed 's/^/    /'

VUE_VERSION="$(node -p "require('./node_modules/vue/package.json').version")"
VITE_VERSION="$(node -p "require('./node_modules/vite/package.json').version")"
PLUGIN_VERSION="$(node -p "require('./node_modules/@vitejs/plugin-vue/package.json').version")"
TS_VERSION="$(node -p "require('./node_modules/typescript/package.json').version")"
VUE_TSC_VERSION="$(node -p "require('./node_modules/vue-tsc/package.json').version")"

APP="$WORK/consumer-app"
rm -rf "$APP" && mkdir -p "$APP/src"
cd "$APP"

cat > package.json <<JSON
{
  "name": "vsch-consumer-app",
  "private": true,
  "type": "module",
  "scripts": { "build": "vue-tsc --noEmit && vite build", "preview": "vite preview --port 4199 --strictPort" },
  "dependencies": { "vue": "$VUE_VERSION", "@vishwjeet/vue-scheduler": "file:../$TARBALL" },
  "devDependencies": {
    "vite": "$VITE_VERSION", "@vitejs/plugin-vue": "$PLUGIN_VERSION",
    "typescript": "$TS_VERSION", "vue-tsc": "$VUE_TSC_VERSION"
  }
}
JSON
cat > vite.config.ts <<'TS'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
export default defineConfig({ plugins: [vue()] })
TS
cat > tsconfig.json <<'JSON'
{
  "compilerOptions": {
    "target": "ES2022", "module": "ESNext", "moduleResolution": "Bundler", "strict": true,
    "jsx": "preserve", "lib": ["ES2022", "DOM", "DOM.Iterable"], "skipLibCheck": false,
    "noEmit": true, "types": ["vite/client"]
  },
  "include": ["src/**/*.ts", "src/**/*.vue"]
}
JSON
cat > src/env.d.ts <<'TS'
/// <reference types="vite/client" />
TS
cat > index.html <<'HTML'
<!doctype html>
<html><head><meta charset="UTF-8" /><title>consumer</title></head>
<body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>
HTML
cat > src/main.ts <<'TS'
import { createApp } from 'vue'
import VueScheduler from '@vishwjeet/vue-scheduler'
import '@vishwjeet/vue-scheduler/style.css'
import App from './App.vue'

createApp(App).use(VueScheduler, { locale: 'en-au', timezone: 'Australia/Sydney' }).mount('#app')
TS
cat > src/App.vue <<'VUE'
<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, useScheduler, createFetchClient, type SchedulerEvent, type SchedulerViewName } from '@vishwjeet/vue-scheduler'

const today = new Date().toISOString().slice(0, 10)
const events = ref<SchedulerEvent[]>([
  { id: '1', title: 'Consumer event', start: `${today}T10:00:00`, end: `${today}T11:00:00`, extendedProps: { from: 'tarball' } },
])
const views: SchedulerViewName[] = ['month', 'week', 'listWeek']
const { scheduler, next } = useScheduler()
// Typed API surface is available from the package types.
const client = createFetchClient({ baseURL: '/api' })
void client
</script>

<template>
  <button id="ext-next" @click="next()">external next</button>
  <Scheduler ref="scheduler" v-model:events="events" :views="views" default-view="week" theme="light">
    <template #event="{ event }"><span class="consumer-slot">{{ event.title }}</span></template>
  </Scheduler>
</template>
VUE

echo "▶ Installing tarball into a fresh Vue 3 app ($APP)"
npm install --no-audit --no-fund --loglevel=error
echo "▶ Type-checking and building the consumer app"
npm run build
test -f node_modules/@vishwjeet/vue-scheduler/dist/index.d.ts
test ! -d node_modules/@vishwjeet/vue-scheduler/src
if [ -d node_modules/@fullcalendar ]; then echo "✖ FullCalendar was installed"; exit 1; fi
echo "  dependencies installed by the package: $(node -p "Object.keys(require('./node_modules/@vishwjeet/vue-scheduler/package.json').dependencies ?? {}).length")"

echo "▶ Smoke-testing the built consumer app in Chromium"
(npx vite preview --port 4199 --strictPort >/dev/null 2>&1 &) ; sleep 2
cat > smoke.mjs <<'JS'
import { createRequire } from 'node:module'
const require = createRequire(process.env.ROOT + '/package.json')
const { chromium } = require('@playwright/test')
const browser = await chromium.launch()
const page = await browser.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.goto('http://localhost:4199/')
await page.waitForSelector('.vsch [data-vsch-event] .consumer-slot')
const styled = await page.evaluate(() => getComputedStyle(document.querySelector('.vsch')).getPropertyValue('--scheduler-primary').trim())
const title1 = await page.textContent('.vsch-toolbar__title')
await page.click('#ext-next')
const title2 = await page.textContent('.vsch-toolbar__title')
await page.click('[data-view="month"]')
const isMonth = await page.$eval('.vsch', (el) => el.classList.contains('vsch--view-month'))
const today = await page.textContent('[data-action="today"]')
await browser.close()
const ok = styled && title1 !== title2 && isMonth && errors.length === 0
console.log(JSON.stringify({ cssVariablesLoaded: !!styled, navigation: title1 !== title2, viewSwitch: isMonth, pluginLocale: today?.trim(), consoleErrors: errors }, null, 2))
process.exit(ok ? 0 : 1)
JS
ROOT="$ROOT" node smoke.mjs
pkill -f "vite preview --port 4199" || true
echo "✔ Package verified in a separate Vue 3 application: $APP"
