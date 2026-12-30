<script setup lang="ts">
import { useLabels } from '../core/labels'
import type { SchedulerEvent } from '../types/events'

/**
 * Default event content. Use it inside a custom `#event` slot to extend
 * rather than replace the default rendering.
 */
withDefaults(
  defineProps<{
    event: SchedulerEvent
    timeText?: string
    statusLabel?: string
    /** `block` (bars and time-grid boxes), `dot` (compact rows) or `list`. */
    variant?: 'block' | 'dot' | 'list'
    showStatusBadge?: boolean
    showIcon?: boolean
    showDescription?: boolean
    showLocation?: boolean
  }>(),
  {
    variant: 'block',
    timeText: '',
    showStatusBadge: true,
    showIcon: true,
    showDescription: false,
    showLocation: false,
  },
)
const { t } = useLabels()
</script>

<template>
  <span class="vsch-event-content" :class="`vsch-event-content--${variant}`">
    <span v-if="variant === 'dot'" class="vsch-event-content__dot" aria-hidden="true" />
    <span v-if="showIcon && event.icon" class="vsch-event-content__icon" aria-hidden="true">{{
      event.icon
    }}</span>
    <span v-if="timeText" class="vsch-event-content__time">{{ timeText }}</span>
    <span class="vsch-event-content__title">{{ event.title || t('untitled') }}</span>
    <span
      v-if="showStatusBadge && statusLabel && variant !== 'dot'"
      class="vsch-event-content__badge"
      >{{ statusLabel }}</span
    >
    <span
      v-if="showLocation && event.location && variant === 'block'"
      class="vsch-event-content__meta"
      >{{ event.location }}</span
    >
    <span
      v-if="showDescription && event.description && variant === 'block'"
      class="vsch-event-content__desc"
      >{{ event.description }}</span
    >
  </span>
</template>
