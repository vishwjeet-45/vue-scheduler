<script setup lang="ts">
import { useLabels } from '../core/labels'

defineProps<{ label?: string }>()
const { t } = useLabels()
</script>

<template>
  <div class="vsch-state vsch-state--loading" role="status" aria-live="polite">
    <span class="vsch-spinner" aria-hidden="true" />
    <span class="vsch-state__title">{{ label ?? t('loading') }}</span>
  </div>
</template>
