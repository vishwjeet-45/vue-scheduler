<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Scheduler, type SchedulerEvent, type SchedulerThemeConfig } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import { makeEvents, statuses } from '../lib/data'

const events = ref<SchedulerEvent[]>(makeEvents())
const presets: Record<string, SchedulerThemeConfig> = {
  Brand: {
    primary: '#2b4289',
    secondary: '#f69946',
    background: '#ffffff',
    surface: '#f8fafc',
    text: '#1e293b',
    border: '#e2e8f0',
    todayBackground: '#eff6ff',
    eventRadius: '8px',
    toolbarHeight: '64px',
  },
  Forest: {
    primary: '#166534',
    secondary: '#ca8a04',
    surface: '#f3f7f2',
    todayBackground: '#ecfdf3',
    border: '#dbe7da',
    eventRadius: '3px',
    fontFamily: 'Georgia, serif',
  },
  Sunset: {
    primary: '#c2410c',
    surface: '#fff7ed',
    todayBackground: '#ffedd5',
    border: '#fed7aa',
    eventRadius: '12px',
    radius: '18px',
  },
  Mono: {
    primary: '#111827',
    primaryText: '#ffffff',
    surface: '#fafafa',
    border: '#e5e5e5',
    todayBackground: '#f5f5f5',
    eventRadius: '0px',
    radius: '0px',
  },
}
const preset = ref('Brand')
const custom = reactive<SchedulerThemeConfig>({ ...presets.Brand })
const theme = computed<SchedulerThemeConfig>(() => ({ mode: 'light', ...custom }))
function apply(name: string) {
  preset.value = name
  for (const key of Object.keys(custom)) delete (custom as Record<string, unknown>)[key]
  Object.assign(custom, presets[name])
}
</script>

<template>
  <DemoShell
    title="Custom theme"
    description="Pass a theme object (or set --scheduler-* CSS variables). Everything updates live — no rebuild, no Tailwind required."
  >
    <template #controls>
      <button
        v-for="(_, name) in presets"
        :key="name"
        class="btn"
        :class="{ 'btn--primary': preset === name }"
        @click="apply(name)"
      >
        {{ name }}
      </button>
      <label class="ctl">primary <input v-model="custom.primary" type="color" /></label>
      <label class="ctl">today <input v-model="custom.todayBackground" type="color" /></label>
      <label class="ctl">surface <input v-model="custom.surface" type="color" /></label>
    </template>
    <Scheduler
      v-model:events="events"
      :statuses="statuses"
      :theme="theme"
      :config="{ sidebar: { show: true } }"
    />
  </DemoShell>
</template>
