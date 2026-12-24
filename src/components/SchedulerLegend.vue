<script setup lang="ts">
import { useLabels } from '../core/labels'
import type { SchedulerCategoryDefinition, SchedulerStatusDefinition } from '../types/scheduler'

defineProps<{
  statuses?: readonly SchedulerStatusDefinition[]
  categories?: readonly SchedulerCategoryDefinition[]
}>()
const { t } = useLabels()
</script>

<template>
  <div class="vsch-legend">
    <div v-if="statuses?.length" class="vsch-legend__group">
      <div class="vsch-label">{{ t('status') }}</div>
      <ul>
        <li v-for="s in statuses" :key="s.value" class="vsch-legend__item">
          <span class="vsch-swatch" :style="{ background: s.color }" aria-hidden="true" />
          <span v-if="s.icon" aria-hidden="true">{{ s.icon }}</span>
          {{ s.label }}
        </li>
      </ul>
    </div>
    <div v-if="categories?.length" class="vsch-legend__group">
      <div class="vsch-label">{{ t('categories') }}</div>
      <ul>
        <li v-for="c in categories" :key="c.value" class="vsch-legend__item">
          <span class="vsch-swatch" :style="{ background: c.color }" aria-hidden="true" />
          {{ c.label }}
        </li>
      </ul>
    </div>
  </div>
</template>
