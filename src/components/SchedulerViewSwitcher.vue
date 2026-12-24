<script setup lang="ts">
import { useLabels } from '../core/labels'
import type { SchedulerViewOption } from '../types/scheduler'

withDefaults(
  defineProps<{
    views: SchedulerViewOption[]
    modelValue: string
    /** `buttons` (segmented control) or `select` (compact dropdown). */
    mode?: 'buttons' | 'select'
  }>(),
  { mode: 'buttons' },
)
const emit = defineEmits<{ 'update:modelValue': [view: string] }>()
const { t } = useLabels()
</script>

<template>
  <div v-if="mode === 'buttons'" class="vsch-segmented" role="group" :aria-label="t('views')">
    <button
      v-for="view in views"
      :key="view.value"
      type="button"
      class="vsch-segmented__item"
      :class="{ 'is-active': view.value === modelValue }"
      :aria-pressed="view.value === modelValue"
      :data-view="view.value"
      @click="emit('update:modelValue', view.value)"
    >
      {{ view.label }}
    </button>
  </div>
  <label v-else class="vsch-select-wrap">
    <span class="vsch-sr-only">{{ t('views') }}</span>
    <select
      class="vsch-input vsch-select"
      :value="modelValue"
      @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
    >
      <option v-for="view in views" :key="view.value" :value="view.value">{{ view.label }}</option>
    </select>
  </label>
</template>
