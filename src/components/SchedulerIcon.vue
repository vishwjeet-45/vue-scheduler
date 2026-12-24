<script setup lang="ts">
import { computed } from 'vue'
import type { SchedulerIcon } from '../types/scheduler'
import { BuiltinIcon } from './icons'

const props = defineProps<{
  /** Custom icon (text or component). Falls back to the built-in icon `name`. */
  icon?: SchedulerIcon
  name?: string
  size?: number
}>()

const isText = computed(() => typeof props.icon === 'string')
</script>

<template>
  <span v-if="isText" class="vsch-icon vsch-icon--text" aria-hidden="true">{{ icon }}</span>
  <component :is="icon" v-else-if="icon" class="vsch-icon" aria-hidden="true" />
  <BuiltinIcon v-else-if="name" :name="name" :size="size ?? 18" />
</template>
