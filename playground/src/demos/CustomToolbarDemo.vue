<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, type SchedulerEvent } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import { makeEvents, statuses } from '../lib/data'

const events = ref<SchedulerEvent[]>(makeEvents())
const mode = ref<'layout' | 'slot'>('layout')
</script>

<template>
  <DemoShell
    title="Custom toolbar"
    description="Re-arrange built-in items, relabel and re-icon them, add custom items (toolbar-item-<name> slots), or replace the whole toolbar with the #toolbar slot."
  >
    <template #controls>
      <label class="chk"
        ><input v-model="mode" type="radio" value="layout" /> Configured layout + custom item</label
      >
      <label class="chk"
        ><input v-model="mode" type="radio" value="slot" /> Fully custom #toolbar slot</label
      >
    </template>

    <Scheduler
      v-if="mode === 'layout'"
      v-model:events="events"
      :statuses="statuses"
      :views="['month', 'week', 'day']"
      :config="{
        toolbar: {
          layout: {
            start: ['title'],
            center: ['prev', 'today', 'next'],
            end: ['legendHint', 'viewSwitcher', 'create'],
          },
          labels: { today: 'Jump to today', create: 'Book' },
          icons: { prev: '◀', next: '▶', create: '＋' },
          viewSwitcher: 'select',
        },
      }"
    >
      <template #toolbar-item-legendHint>
        <span class="pill">🟦 confirmed · 🟧 pending</span>
      </template>
    </Scheduler>

    <Scheduler
      v-else
      v-model:events="events"
      :statuses="statuses"
      :views="['month', 'week', 'day']"
    >
      <template #toolbar="{ title, prev, next, today, view, views, changeView, openCreate }">
        <div class="custom-bar">
          <div class="custom-bar__nav">
            <button class="btn" @click="prev">‹</button>
            <button class="btn" @click="today">Today</button>
            <button class="btn" @click="next">›</button>
          </div>
          <h2>{{ title }}</h2>
          <div class="custom-bar__views">
            <button
              v-for="v in views"
              :key="v"
              class="btn"
              :class="{ 'btn--primary': v === view }"
              @click="changeView(v)"
            >
              {{ v }}
            </button>
            <button class="btn btn--primary" @click="openCreate">+ New</button>
          </div>
        </div>
      </template>
    </Scheduler>
  </DemoShell>
</template>

<style scoped>
.custom-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  background: linear-gradient(90deg, #eef2ff, #fff7ed);
  border-bottom: 1px solid #e3e7ee;
}
.custom-bar h2 {
  margin: 0;
  font-size: 18px;
}
.custom-bar__nav,
.custom-bar__views {
  display: flex;
  gap: 6px;
}
</style>
