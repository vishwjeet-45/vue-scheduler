<script setup lang="ts">
import PresetDemo from './PresetDemo.vue'
</script>
<template>
  <PresetDemo
    title="List calendar"
    description="Agenda-style lists for a day, week, month or year — ideal for mobile and for screen-reader users."
    :views="['listDay', 'listWeek', 'listMonth', 'listYear', 'year']"
    default-view="listWeek"
    :config="{ calendar: { height: 640 } }"
  />
</template>
