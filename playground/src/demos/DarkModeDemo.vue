<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, type SchedulerEvent } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import { categories, makeEvents, statuses, workers } from '../lib/data'

const events = ref<SchedulerEvent[]>(makeEvents())
const mode = ref<'dark' | 'light' | 'system'>('dark')
</script>

<template>
  <DemoShell
    title="Dark mode"
    description="Built-in light, dark and system themes. “system” follows prefers-color-scheme live."
  >
    <template #controls>
      <label v-for="m in ['dark', 'light', 'system']" :key="m" class="chk"
        ><input v-model="mode" type="radio" :value="m" /> {{ m }}</label
      >
    </template>
    <div
      :style="{
        padding: '16px',
        borderRadius: '14px',
        background: mode === 'light' ? '#fff' : '#0a0e18',
      }"
    >
      <Scheduler
        v-model:events="events"
        :theme="mode"
        :statuses="statuses"
        :categories="categories"
        :resources="workers"
        :config="{ sidebar: { show: true } }"
      />
    </div>
  </DemoShell>
</template>
