<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, type SchedulerEvent } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import { makeEvents, statuses } from '../lib/data'

const events = ref<SchedulerEvent[]>(makeEvents())
const empty = ref(false)
</script>

<template>
  <DemoShell
    title="Custom slots"
    description="header, dateCell, dayHeader, eventDetails, eventActions, emptyState and sidebar slots — each with typed slot props."
  >
    <template #controls>
      <label class="chk"
        ><input v-model="empty" type="checkbox" /> Show with no events (emptyState slot, list
        view)</label
      >
    </template>
    <Scheduler
      :events="empty ? [] : events"
      :statuses="statuses"
      :views="['month', 'week', 'listWeek']"
      :default-view="empty ? 'listWeek' : 'month'"
      :config="{ sidebar: { show: true, sections: ['miniCalendar', 'tips', 'legend'] } }"
      @update:events="events = $event"
    >
      <template #header="{ title }">
        <div class="slot-header">
          📅 Custom header slot — currently viewing <strong>{{ title }}</strong>
        </div>
      </template>
      <template #dateCell="{ events: dayEvents, isWeekend }">
        <div v-if="dayEvents.length" class="slot-cell">
          {{ dayEvents.length }} item{{ dayEvents.length > 1 ? 's' : '' }}
        </div>
        <div v-else-if="isWeekend" class="slot-cell slot-cell--muted">weekend</div>
      </template>
      <template #dayHeader="{ label, isToday }">
        <span :style="{ color: isToday ? '#d92d20' : undefined }"
          >{{ label }}{{ isToday ? ' ★' : '' }}</span
        >
      </template>
      <template #eventDetails="{ event, close }">
        <div>
          <p style="margin: 0 0 8px">
            <strong>{{ event.title }}</strong>
          </p>
          <pre class="slot-pre">{{ JSON.stringify(event, null, 2) }}</pre>
          <button class="btn" @click="close">Close</button>
        </div>
      </template>
      <template #eventActions="{ edit, remove, canEdit, canDelete }">
        <button v-if="canDelete" class="btn" @click="remove">🗑 Remove</button>
        <span style="flex: 1" />
        <button v-if="canEdit" class="btn btn--primary" @click="edit">✏️ Change</button>
      </template>
      <template #sidebar-section-tips>
        <div class="pill">💡 Custom sidebar section</div>
      </template>
      <template #emptyState>
        <div class="slot-empty">🌴 Nothing booked — enjoy the quiet!</div>
      </template>
    </Scheduler>
  </DemoShell>
</template>

<style scoped>
.slot-header {
  padding: 10px 16px;
  background: #0f1422;
  color: #fff;
  border-radius: 10px 10px 0 0;
  font-size: 13px;
}
.slot-cell {
  position: absolute;
  left: 6px;
  bottom: 4px;
  font-size: 10.5px;
  color: #3554d1;
  font-weight: 600;
}
.slot-cell--muted {
  color: #98a2b3;
  font-weight: 400;
}
.slot-pre {
  max-height: 220px;
  overflow: auto;
  padding: 8px;
  border-radius: 8px;
  background: #f4f6fb;
  font-size: 11px;
}
.slot-empty {
  padding: 24px 32px;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 10px 30px -10px rgba(0, 0, 0, 0.25);
  font-size: 16px;
}
</style>
