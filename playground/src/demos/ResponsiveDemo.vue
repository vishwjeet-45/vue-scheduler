<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, type SchedulerEvent } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import { makeEvents, statuses, workers } from '../lib/data'

const events = ref<SchedulerEvent[]>(makeEvents())
const width = ref(390)
</script>

<template>
  <DemoShell
    title="Responsive calendar"
    description="Breakpoints are based on the scheduler's own width (ResizeObserver), not the window. Below the mobile breakpoint the toolbar compacts, the view switcher becomes a select, the sidebar becomes a drawer, dialogs become bottom sheets and the view switches to listWeek."
  >
    <template #controls>
      <label class="ctl"
        >Container width
        <input v-model.number="width" type="range" min="320" max="1400" step="10" />
        {{ width }}px</label
      >
      <button class="btn" @click="width = 390">Phone</button>
      <button class="btn" @click="width = 820">Tablet</button>
      <button class="btn" @click="width = 1280">Desktop</button>
    </template>
    <div
      :style="{ width: `${width}px`, maxWidth: '100%', margin: '0 auto', transition: 'width .2s' }"
    >
      <Scheduler
        v-model:events="events"
        :statuses="statuses"
        :resources="workers"
        :views="['month', 'week', 'day', 'listWeek']"
        :config="{
          sidebar: { show: true },
          responsive: {
            breakpoints: { mobile: 640, tablet: 1024 },
            mobileView: 'listWeek',
            collapseSidebarOn: 'tablet',
          },
          calendar: { height: 640 },
        }"
      />
    </div>
  </DemoShell>
</template>
