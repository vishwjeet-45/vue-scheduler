<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, type SchedulerEvent } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import EventLog from './EventLog.vue'
import { makeEvents, statuses } from '../lib/data'
import { useLog } from '../lib/useLog'

const events = ref<SchedulerEvent[]>(makeEvents())
const { entries, log } = useLog()
const minDuration = ref('00:15:00')
</script>

<template>
  <DemoShell
    title="Event resize"
    description="Hover an event and drag its bottom edge (time grid) or right edge (all-day / timeline) to change its duration. Snapping follows snapDuration."
  >
    <template #controls>
      <label class="ctl"
        >Snap
        <select v-model="minDuration">
          <option>00:05:00</option>
          <option>00:15:00</option>
          <option>00:30:00</option>
          <option>01:00:00</option>
        </select>
      </label>
    </template>
    <Scheduler
      v-model:events="events"
      :statuses="statuses"
      :views="['week', 'month', 'timelineWeek']"
      :config="{
        calendar: { snapDuration: minDuration, slotMinTime: '06:00:00' },
        interactions: { dragAndDrop: false },
      }"
      @event-resize="
        log('event-resize', `${$event.event.title}: ${$event.oldEvent.end} → ${$event.event.end}`)
      "
    />
    <template #aside><EventLog :entries="entries" /></template>
  </DemoShell>
</template>
