<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, ref, type Component } from 'vue'
import { version } from '../../package.json'

interface Demo {
  path: string
  title: string
  group: string
  component: Component
}

const lazy = (loader: () => Promise<{ default: Component }>) => defineAsyncComponent(loader)

const demos: Demo[] = [
  {
    path: 'basic',
    title: 'Basic calendar',
    group: 'Getting started',
    component: lazy(() => import('./demos/PlaygroundDemo.vue')),
  },
  {
    path: 'month',
    title: 'Month calendar',
    group: 'Views',
    component: lazy(() => import('./demos/MonthDemo.vue')),
  },
  {
    path: 'week',
    title: 'Week calendar',
    group: 'Views',
    component: lazy(() => import('./demos/WeekDemo.vue')),
  },
  {
    path: 'day',
    title: 'Day calendar',
    group: 'Views',
    component: lazy(() => import('./demos/DayDemo.vue')),
  },
  {
    path: 'list',
    title: 'List calendar',
    group: 'Views',
    component: lazy(() => import('./demos/ListDemo.vue')),
  },
  {
    path: 'events',
    title: 'Event management',
    group: 'Interaction',
    component: lazy(() => import('./demos/EventManagementDemo.vue')),
  },
  {
    path: 'drag',
    title: 'Drag and drop',
    group: 'Interaction',
    component: lazy(() => import('./demos/DragDropDemo.vue')),
  },
  {
    path: 'resize',
    title: 'Event resize',
    group: 'Interaction',
    component: lazy(() => import('./demos/ResizeDemo.vue')),
  },
  {
    path: 'permissions',
    title: 'Permissions',
    group: 'Interaction',
    component: lazy(() => import('./demos/PermissionsDemo.vue')),
  },
  {
    path: 'custom-event',
    title: 'Custom event design',
    group: 'Customization',
    component: lazy(() => import('./demos/CustomEventDemo.vue')),
  },
  {
    path: 'custom-toolbar',
    title: 'Custom toolbar',
    group: 'Customization',
    component: lazy(() => import('./demos/CustomToolbarDemo.vue')),
  },
  {
    path: 'custom-theme',
    title: 'Custom theme',
    group: 'Customization',
    component: lazy(() => import('./demos/ThemeDemo.vue')),
  },
  {
    path: 'dark',
    title: 'Dark mode',
    group: 'Customization',
    component: lazy(() => import('./demos/DarkModeDemo.vue')),
  },
  {
    path: 'slots',
    title: 'Custom slots',
    group: 'Customization',
    component: lazy(() => import('./demos/SlotsDemo.vue')),
  },
  {
    path: 'api',
    title: 'API integration',
    group: 'Data',
    component: lazy(() => import('./demos/ApiDemo.vue')),
  },
  {
    path: 'filters',
    title: 'Advanced filters',
    group: 'Data',
    component: lazy(() => import('./demos/FiltersDemo.vue')),
  },
  {
    path: 'resources',
    title: 'Resource scheduling',
    group: 'Resources',
    component: lazy(() => import('./demos/ResourceDemo.vue')),
  },
  {
    path: 'workers',
    title: 'Worker scheduling',
    group: 'Resources',
    component: lazy(() => import('./demos/WorkerDemo.vue')),
  },
  {
    path: 'responsive',
    title: 'Responsive calendar',
    group: 'Platform',
    component: lazy(() => import('./demos/ResponsiveDemo.vue')),
  },
  {
    path: 'i18n',
    title: 'Localization & timezones',
    group: 'Platform',
    component: lazy(() => import('./demos/LocalizationDemo.vue')),
  },
]

const current = ref(location.hash.slice(2) || 'basic')
const onHash = () => (current.value = location.hash.slice(2) || 'basic')
window.addEventListener('hashchange', onHash)
onBeforeUnmount(() => window.removeEventListener('hashchange', onHash))

const demo = computed(() => demos.find((d) => d.path === current.value) ?? demos[0]!)
const groups = computed(() => {
  const map = new Map<string, Demo[]>()
  for (const d of demos) map.set(d.group, [...(map.get(d.group) ?? []), d])
  return [...map.entries()]
})
const navOpen = ref(false)
</script>

<template>
  <div class="pg">
    <header class="pg__top">
      <button
        class="pg__burger"
        type="button"
        aria-label="Toggle navigation"
        @click="navOpen = !navOpen"
      >
        ☰
      </button>
      <a class="pg__brand" href="#/basic">
        <span class="pg__logo" aria-hidden="true">◧</span>
        <span>vue-scheduler</span>
        <span class="pg__tag">v{{ version }} · zero dependencies</span>
      </a>
      <a class="pg__docs" href="https://www.vishwjeet.in/vue-scheduler">Docs &amp; guides</a>
    </header>
    <div class="pg__layout">
      <nav class="pg__nav" :class="{ 'is-open': navOpen }" aria-label="Demos">
        <div v-for="[group, items] in groups" :key="group" class="pg__nav-group">
          <div class="pg__nav-title">{{ group }}</div>
          <a
            v-for="d in items"
            :key="d.path"
            :href="`#/${d.path}`"
            class="pg__nav-link"
            :class="{ 'is-active': d.path === demo.path }"
            :aria-current="d.path === demo.path ? 'page' : undefined"
            @click="navOpen = false"
          >
            {{ d.title }}
          </a>
        </div>
      </nav>
      <main class="pg__main">
        <component :is="demo.component" :key="demo.path" />
      </main>
    </div>
  </div>
</template>
