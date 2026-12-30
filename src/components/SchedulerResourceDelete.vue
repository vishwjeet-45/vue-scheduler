<script setup lang="ts">
import { useSchedulerContext } from '../core/context'
import type { SchedulerResource } from '../types/resources'
import SchedulerIcon from './SchedulerIcon.vue'

/** "Delete all" button of a resource row / column (`resources.bulkDelete: true`). */
defineProps<{ resource: SchedulerResource }>()
const ctx = useSchedulerContext()
</script>

<template>
  <button
    type="button"
    class="vsch-note__btn vsch-resource-delete"
    data-vsch-no-drag
    data-action="delete-all"
    :title="ctx.i18n.t('deleteAllFor', { title: resource.title })"
    :aria-label="ctx.i18n.t('deleteAllFor', { title: resource.title })"
    @click.stop="ctx.openResourceDelete(resource)"
  >
    <SchedulerIcon name="delete" :size="15" />
  </button>
</template>
