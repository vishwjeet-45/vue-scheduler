<script setup lang="ts">
import { useLabels } from '../core/labels'
import SchedulerIcon from './SchedulerIcon.vue'
import type { SchedulerIcon as Icon } from '../types/scheduler'

defineProps<{ modelValue: string; placeholder?: string; icon?: Icon }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const { t } = useLabels()
</script>

<template>
  <div class="vsch-search" role="search">
    <SchedulerIcon :icon="icon" name="search" class="vsch-search__icon" />
    <input
      class="vsch-input vsch-search__input"
      type="search"
      :value="modelValue"
      :placeholder="placeholder ?? t('searchPlaceholder')"
      :aria-label="t('search')"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      @keydown.escape="emit('update:modelValue', '')"
    />
    <button
      v-if="modelValue"
      type="button"
      class="vsch-search__clear"
      :aria-label="t('clearSearch')"
      @click="emit('update:modelValue', '')"
    >
      <SchedulerIcon name="close" :size="14" />
    </button>
  </div>
</template>
