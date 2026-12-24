<script setup lang="ts">
import { Scheduler, useScheduler } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import EventLog from './EventLog.vue'
import { categories, makeEvents, statuses, workers } from '../lib/data'
import { useLog } from '../lib/useLog'

// Internal state mode: the scheduler owns the events (`default-events`).
const { scheduler, addEvent, openCreateDialog, getEvents, today } = useScheduler()
const { entries, log } = useLog()
// `scheduler` is bound through ref="scheduler" in the template.
defineExpose({ scheduler })

async function addViaApi() {
  const now = new Date()
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const event = await addEvent({
    title: 'Added via ref API',
    start: `${date}T15:00:00`,
    end: `${date}T16:00:00`,
    status: 'pending',
  })
  today()
  log('addEvent()', event?.id ?? 'failed')
}
</script>

<template>
  <DemoShell
    title="Event management (internal state)"
    description="The scheduler manages its own state. Create (drag-select or the New button), view, edit, duplicate and delete events. Every change is reported through typed callbacks; press Delete on a focused event to remove it."
  >
    <template #controls>
      <button class="btn btn--primary" @click="openCreateDialog?.()">Open create dialog</button>
      <button class="btn" @click="addViaApi">addEvent() via ref</button>
      <button class="btn" @click="log('getEvents()', `${getEvents()?.length ?? 0} events`)">
        getEvents()
      </button>
    </template>
    <Scheduler
      ref="scheduler"
      :default-events="makeEvents()"
      :statuses="statuses"
      :categories="categories"
      :resources="workers"
      :config="{ interactions: { createOn: 'both' }, calendar: { slotMinTime: '06:00:00' } }"
      @event-create="log('event-create', `${$event.event.title} [${$event.source}]`)"
      @event-update="log('event-update', `${$event.event.title} [${$event.source}]`)"
      @event-delete="log('event-delete', $event.event.title)"
      @event-dblclick="log('event-dblclick', $event.event.title)"
      @date-click="log('date-click', $event.dateStr)"
    />
    <template #aside><EventLog :entries="entries" /></template>
  </DemoShell>
</template>
