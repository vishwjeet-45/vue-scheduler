<script setup lang="ts">
import { ref } from 'vue'
import {
  Scheduler,
  type SchedulerEvent,
  type SchedulerFilterDefinition,
} from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import EventLog from './EventLog.vue'
import { categories, makeEvents, statuses, workers } from '../lib/data'
import { useLog } from '../lib/useLog'

const events = ref<SchedulerEvent[]>(makeEvents())
const { entries, log } = useLog()

const filters: SchedulerFilterDefinition[] = [
  {
    key: 'status',
    label: 'Status',
    type: 'checkbox',
    options: statuses.map((s) => ({ label: s.label, value: s.value, color: s.color })),
  },
  {
    key: 'category',
    label: 'Category',
    type: 'select',
    options: categories.map((c) => ({ label: c.label, value: c.value })),
  },
  {
    key: 'resourceId',
    label: 'Assigned worker',
    type: 'select',
    options: workers.map((w) => ({ label: w.title, value: w.id })),
  },
  { key: 'location', label: 'Location contains', type: 'text', placeholder: 'e.g. room' },
  { key: 'when', label: 'Date range', type: 'daterange' },
  {
    key: 'priority',
    label: 'High priority only (custom predicate)',
    type: 'toggle',
    match: (e, v) => !v || e.extendedProps?.priority === 'high',
  },
]
</script>

<template>
  <DemoShell
    title="Advanced filters"
    description="Declarative filters (select, checkbox, text, toggle, date range, custom predicates) plus search and resource selection. Filtering happens before layout, in a single pass."
  >
    <Scheduler
      v-model:events="events"
      :filters="filters"
      :statuses="statuses"
      :categories="categories"
      :resources="workers"
      :views="['month', 'week', 'listMonth']"
      default-view="listMonth"
      :config="{
        sidebar: { show: true, sections: ['filters', 'resources', 'legend'] },
        toolbar: {
          layout: {
            start: ['sidebarToggle', 'prev', 'next', 'today', 'title'],
            center: [],
            end: ['search', 'filters', 'viewSwitcher'],
          },
        },
      }"
      @filter-change="
        log(
          'filter-change',
          JSON.stringify($event.filters) + (($event.search && ` search=${$event.search}`) || ''),
        )
      "
      @resource-change="log('resource-change', $event.selectedIds.join(', ') || 'all')"
    />
    <template #aside><EventLog :entries="entries" /></template>
  </DemoShell>
</template>
