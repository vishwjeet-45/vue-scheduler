<script setup lang="ts">
import { ref } from 'vue'
import {
  Scheduler,
  SchedulerEventContent as DefaultEvent,
  type SchedulerEvent,
} from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import { makeEvents, statuses, workers } from '../lib/data'

const events = ref<SchedulerEvent[]>(makeEvents())
const workerName = (id?: string) => workers.find((w) => w.id === id)?.title
const initials = (name?: string) =>
  (name ?? '?')
    .split(' ')
    .map((p) => p[0])
    .join('')
</script>

<template>
  <DemoShell
    title="Custom event design"
    description="The #event slot replaces the event body in every view with your own markup; slot props are fully typed. The default renderer is exported too, for extending instead of replacing."
  >
    <Scheduler
      v-model:events="events"
      :statuses="statuses"
      :resources="workers"
      :views="['week', 'month', 'listWeek']"
      :config="{ eventStyle: { colorBy: 'resource' }, calendar: { slotMinTime: '06:00:00' } }"
    >
      <template #event="{ event, timeText, variant, statusLabel }">
        <DefaultEvent
          v-if="variant !== 'block'"
          :event="event"
          :time-text="timeText"
          :variant="variant"
        />
        <div v-else class="my-event">
          <div class="my-event__row">
            <span class="my-event__avatar">{{ initials(workerName(event.resourceId)) }}</span>
            <strong class="my-event__title">{{ event.title }}</strong>
          </div>
          <div class="my-event__meta">
            <span v-if="timeText">🕘 {{ timeText }}</span>
            <span v-if="statusLabel" class="my-event__status">{{ statusLabel }}</span>
            <span v-if="event.extendedProps?.priority === 'high'">🔥 High priority</span>
          </div>
        </div>
      </template>
    </Scheduler>
  </DemoShell>
</template>

<style scoped>
.my-event {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  overflow: hidden;
}
.my-event__row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.my-event__avatar {
  flex: none;
  display: inline-flex;
  width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.3);
  font-size: 9px;
  font-weight: 700;
}
.my-event__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.my-event__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  font-size: 11px;
  opacity: 0.9;
}
.my-event__status {
  padding: 0 5px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.18);
}
</style>
