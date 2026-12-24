<script setup lang="ts">
import PresetDemo from './PresetDemo.vue'
</script>
<template>
  <PresetDemo
    title="Month calendar"
    description="Multi-day events span across cells and weeks, overflow collapses into “+N more”, and clicking a day number opens that day."
    :views="['month', 'dayGridWeek']"
    default-view="month"
    :config="{
      calendar: { dayMaxEvents: 3, weekNumbers: true, height: 760 },
      eventStyle: { colorBy: 'category' },
    }"
  />
</template>
