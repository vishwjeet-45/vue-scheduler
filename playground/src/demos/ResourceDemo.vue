<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, type SchedulerEvent } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import EventLog from './EventLog.vue'
import { rooms, roomEvents, statuses } from '../lib/data'
import { useLog } from '../lib/useLog'

const events = ref<SchedulerEvent[]>(roomEvents())
const { entries, log } = useLog()
</script>

<template>
  <DemoShell
    title="Resource scheduling"
    description="Our own resource timeline — no commercial plugin. Rows are grouped (collapsible), events stack into lanes, and dragging between rows re-assigns the resource."
  >
    <Scheduler
      v-model:events="events"
      :resources="rooms"
      :statuses="statuses"
      :views="['timelineDay', 'timelineWeek', 'timelineMonth', 'timelineCustom', 'resourceDay']"
      default-view="timelineDay"
      :config="{
        calendar: {
          slotMinTime: '07:00:00',
          slotMaxTime: '20:00:00',
          timelineDays: 10,
          businessHours: true,
        },
        resources: { areaHeaderText: 'Rooms' },
        eventStyle: { colorBy: 'resource' },
      }"
      @event-drop="
        log(
          'event-drop',
          `${$event.event.title}: ${$event.oldResourceId ?? '—'} → ${$event.newResourceId ?? 'same room'}`,
        )
      "
    />
    <template #aside><EventLog :entries="entries" /></template>
  </DemoShell>
</template>
