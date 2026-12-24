<script setup lang="ts">
import { ref } from 'vue'
import {
  Scheduler,
  type SchedulerConfig,
  type SchedulerEvent,
  type SchedulerViewName,
} from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import { categories, makeEvents, statuses } from '../lib/data'

defineProps<{
  title: string
  description: string
  views: SchedulerViewName[]
  defaultView: SchedulerViewName
  config?: SchedulerConfig
}>()
const events = ref<SchedulerEvent[]>(makeEvents())
</script>

<template>
  <DemoShell :title="title" :description="description">
    <Scheduler
      v-model:events="events"
      :views="views"
      :default-view="defaultView"
      :config="config"
      :statuses="statuses"
      :categories="categories"
    />
  </DemoShell>
</template>
