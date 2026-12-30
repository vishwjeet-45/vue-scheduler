<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, type SchedulerEvent } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import EventLog from './EventLog.vue'
import { categories, statuses, workerEvents, workers } from '../lib/data'
import { useLog } from '../lib/useLog'

const events = ref<SchedulerEvent[]>(workerEvents())
const { entries, log } = useLog()
</script>

<template>
  <DemoShell
    title="Worker scheduling"
    description="Per-worker columns and rows with individual working hours (shaded outside), an Unassigned column to plan shifts without a worker, daily / weekly / monthly repeats, booked hours with a weekly limit, week copy, import and export (CSV, Excel, print), undo, a button that deletes all shifts of a worker, no bookings in the past, availability (Liam is unavailable — drops are refused), worker colours, grouping, search and selection in the sidebar."
  >
    <Scheduler
      v-model:events="events"
      :resources="workers"
      :statuses="statuses"
      :categories="categories"
      :views="['resourceDay', 'resourceWeek', 'timelineWeek', 'week']"
      default-view="resourceDay"
      :config="{
        sidebar: { show: true, sections: ['miniCalendar', 'resources', 'legend'] },
        interactions: { preventPast: true, undo: true },
        inactiveStatuses: ['cancelled'],
        toolbar: {
          layout: {
            start: ['sidebarToggle', 'prev', 'next', 'today', 'title'],
            center: [],
            end: ['search', 'viewSwitcher', 'copyWeek', 'import', 'export', 'create'],
          },
        },
        eventForm: {
          fields: ['title', 'start', 'end', 'recurrence', 'resource', 'status', 'description'],
          required: ['start'],
        },
        resources: { unassigned: 'always', bulkDelete: true, showHours: true, maxWeeklyHours: 28 },
        calendar: { slotMinTime: '06:00:00', slotMaxTime: '22:00:00' },
        eventStyle: { colorBy: 'status' },
      }"
      @event-drop="
        log(
          'event-drop',
          `${$event.event.title} → ${$event.newResourceId ?? 'same worker'} @ ${$event.event.start}`,
        )
      "
      @events-delete="
        log('events-delete', `${$event.events.length} deleted, ${$event.skipped.length} kept`)
      "
      @event-create="
        log('event-create', `${$event.event.title} for ${$event.event.resourceId ?? 'nobody'}`)
      "
    >
      <template #resourceLabel="{ resource, eventCount }">
        <span class="worker">
          <span class="worker__dot" :style="{ background: resource.color }" />
          <span class="worker__name">{{ resource.title }}</span>
          <span class="worker__count">{{ eventCount }}</span>
        </span>
      </template>
    </Scheduler>
    <template #aside><EventLog :entries="entries" /></template>
  </DemoShell>
</template>

<style scoped>
.worker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.worker__dot {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.worker__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  font-size: 12.5px;
}
.worker__count {
  padding: 0 6px;
  border-radius: 8px;
  background: #eef1f6;
  color: #667085;
  font-size: 11px;
}
</style>
