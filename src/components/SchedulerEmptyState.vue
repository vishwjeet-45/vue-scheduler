<script setup lang="ts">
import { useLabels } from '../core/labels'
import SchedulerIcon from './SchedulerIcon.vue'

defineProps<{ title?: string; hint?: string }>()
const { t } = useLabels()
</script>

<template>
  <div class="vsch-state vsch-state--empty" role="status">
    <SchedulerIcon name="calendar" :size="28" />
    <p class="vsch-state__title">{{ title ?? t('noEvents') }}</p>
    <p class="vsch-state__hint">{{ hint ?? t('noEventsHint') }}</p>
    <slot />
  </div>
</template>
