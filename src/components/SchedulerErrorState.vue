<script setup lang="ts">
import { useLabels } from '../core/labels'
import SchedulerIcon from './SchedulerIcon.vue'

withDefaults(defineProps<{ message?: string; retryable?: boolean }>(), { retryable: true })
const emit = defineEmits<{ retry: [] }>()
const { t } = useLabels()
</script>

<template>
  <div class="vsch-state vsch-state--error" role="alert">
    <SchedulerIcon name="alert" :size="24" />
    <p class="vsch-state__title">{{ t('errorTitle') }}</p>
    <p class="vsch-state__hint">{{ message || t('errorGeneric') }}</p>
    <button
      v-if="retryable"
      type="button"
      class="vsch-btn"
      data-action="retry"
      @click="emit('retry')"
    >
      <SchedulerIcon name="refresh" /> {{ t('retry') }}
    </button>
  </div>
</template>
