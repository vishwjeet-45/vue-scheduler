<script setup lang="ts">
import PresetDemo from './PresetDemo.vue'
</script>
<template>
  <PresetDemo
    title="Day calendar"
    description="A single-day time grid with 15-minute slots and locations/descriptions shown inside each event."
    :views="['day', 'dayGridDay', 'listDay']"
    default-view="day"
    :config="{
      calendar: { slotDuration: '00:15:00', slotHeight: 22, slotLabelInterval: '01:00' },
      eventStyle: { showDescription: true, showLocation: true },
    }"
  />
</template>
