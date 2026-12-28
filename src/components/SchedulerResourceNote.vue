<script setup lang="ts">
import { computed } from 'vue'
import { useSchedulerContext } from '../core/context'
import type { SchedulerResource } from '../types/resources'
import SchedulerIcon from './SchedulerIcon.vue'

/**
 * Note button of a resource row / column (`resources.notes: true`).
 * Hover or focus shows the note; click opens the note dialog.
 */
const props = withDefaults(
  defineProps<{ resource: SchedulerResource; placement?: 'end' | 'below' }>(),
  { placement: 'end' },
)
const ctx = useSchedulerContext()
const note = computed(() => (props.resource.note ?? '').trim())
const label = computed(() =>
  note.value ? ctx.i18n.t('editNote', { title: props.resource.title }) : ctx.i18n.t('addNote'),
)
</script>

<template>
  <span class="vsch-note" :class="[{ 'has-note': !!note }, `vsch-note--${placement}`]">
    <button
      type="button"
      class="vsch-note__btn"
      data-vsch-no-drag
      :aria-label="label"
      :aria-describedby="note ? `vsch-note-${resource.id}` : undefined"
      @click.stop="ctx.openResourceNote(resource)"
    >
      <SchedulerIcon name="note" :size="15" />
    </button>
    <span v-if="note" :id="`vsch-note-${resource.id}`" class="vsch-note__tip" role="tooltip">{{
      note
    }}</span>
  </span>
</template>
