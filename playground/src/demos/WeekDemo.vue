<script setup lang="ts">
import PresetDemo from './PresetDemo.vue'
</script>
<template>
  <PresetDemo
    title="Week calendar"
    description="Overlapping events are laid out side-by-side, business hours are shaded and the current time is marked. Drag across empty slots to create an event."
    :views="['week', 'customRange']"
    default-view="week"
    :config="{
      calendar: {
        businessHours: true,
        slotMinTime: '06:00:00',
        slotMaxTime: '22:00:00',
        customRange: { type: 'timeGrid', days: 3 },
      },
      eventStyle: { showDescription: true },
    }"
  />
</template>
