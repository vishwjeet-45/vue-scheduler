<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, useExternalDraggable, type SchedulerEvent } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import EventLog from './EventLog.vue'
import { makeEvents, statuses } from '../lib/data'
import { useLog } from '../lib/useLog'

const events = ref<SchedulerEvent[]>(makeEvents())
const { entries, log } = useLog()

const templates = [
  { title: 'Home visit', status: 'pending', color: '#f08c3a', duration: 60 },
  { title: 'Phone check-in', status: 'confirmed', color: '#3554d1', duration: 30 },
  { title: 'Training block', status: 'completed', color: '#12b76a', duration: 120 },
]
const el0 = ref<HTMLElement | null>(null)
const el1 = ref<HTMLElement | null>(null)
const el2 = ref<HTMLElement | null>(null)
;[el0, el1, el2].forEach((el, i) => {
  const t = templates[i]!
  useExternalDraggable(el, {
    draft: () => ({
      title: t.title,
      start: '',
      status: t.status,
      extendedProps: { template: true },
    }),
    duration: t.duration,
  })
})
</script>

<template>
  <DemoShell
    title="Drag and drop"
    description="Move events between days and times (mouse, pen, or long-press on touch). Drop between the all-day row and the time grid to convert events. Drag the cards on the right into the calendar to create events. Press Escape to cancel a drag."
  >
    <Scheduler
      v-model:events="events"
      :statuses="statuses"
      :views="['week', 'month', 'day']"
      :config="{
        interactions: { externalDrop: true },
        calendar: { slotMinTime: '06:00:00', snapDuration: '00:15:00' },
      }"
      @event-drop="
        log(
          'event-drop',
          `${$event.event.title}: ${$event.delta?.days}d ${$event.delta?.minutes}m → ${$event.event.start}`,
        )
      "
      @event-receive="log('event-receive', `${$event.event.title} @ ${$event.event.start}`)"
    />
    <template #aside>
      <div class="panel">
        <h3>Drag into the calendar</h3>
        <div class="ext">
          <div ref="el0" class="ext__item" :style="{ background: templates[0]!.color }">
            {{ templates[0]!.title }} · 1h
          </div>
          <div ref="el1" class="ext__item" :style="{ background: templates[1]!.color }">
            {{ templates[1]!.title }} · 30m
          </div>
          <div ref="el2" class="ext__item" :style="{ background: templates[2]!.color }">
            {{ templates[2]!.title }} · 2h
          </div>
        </div>
      </div>
      <EventLog :entries="entries" />
    </template>
  </DemoShell>
</template>
