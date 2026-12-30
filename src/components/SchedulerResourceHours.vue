<script setup lang="ts">
import { computed } from 'vue'
import { useSchedulerContext } from '../core/context'
import { formatHours } from '../engine/hours'
import type { SchedulerResource } from '../types/resources'

/** Booked hours of a resource row / column (`resources.showHours: true`). */
const props = defineProps<{ resource: SchedulerResource }>()
const ctx = useSchedulerContext()
const info = computed(() => ctx.hoursOf(props.resource))
const text = computed(() => {
  const hours = formatHours(info.value.hours)
  return info.value.limit === undefined ? hours : `${hours}/${formatHours(info.value.limit)}`
})
</script>

<template>
  <span
    class="vsch-hours"
    :class="{ 'is-over': info.over }"
    :title="ctx.i18n.t('hoursBooked', { hours: text })"
    >{{ text }} h</span
  >
</template>
