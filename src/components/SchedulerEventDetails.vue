<script setup lang="ts">
import { computed } from 'vue'
import { useLabels } from '../core/labels'
import type { SchedulerEvent } from '../types/events'
import type { SchedulerStatusDefinition } from '../types/scheduler'
import SchedulerDialog from './SchedulerDialog.vue'
import SchedulerIcon from './SchedulerIcon.vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    event: SchedulerEvent | null
    /** Pre-formatted date/time range. */
    when?: string
    statuses?: readonly SchedulerStatusDefinition[]
    resourceNames?: string[]
    categoryLabel?: string
    color?: string
    canEdit?: boolean
    canDelete?: boolean
    canDuplicate?: boolean
    /** Show an inline status selector (calls `updateEventStatus`). */
    canChangeStatus?: boolean
  }>(),
  {
    when: '',
    statuses: () => [],
    resourceNames: () => [],
    canEdit: false,
    canDelete: false,
    canDuplicate: false,
    canChangeStatus: false,
  },
)
const emit = defineEmits<{
  close: []
  edit: []
  delete: []
  duplicate: []
  status: [status: string]
}>()
const { t } = useLabels()
const status = computed(() => props.statuses.find((s) => s.value === props.event?.status))
const slotProps = computed(() =>
  props.event
    ? {
        event: props.event,
        close: () => emit('close'),
        edit: () => emit('edit'),
        remove: () => emit('delete'),
        duplicate: () => emit('duplicate'),
        canEdit: props.canEdit,
        canDelete: props.canDelete,
        canDuplicate: props.canDuplicate,
      }
    : null,
)
</script>

<template>
  <SchedulerDialog
    :open="open && !!event"
    :title="event?.title ?? t('eventDetails')"
    size="sm"
    :close-label="t('close')"
    @close="emit('close')"
  >
    <template v-if="event && slotProps">
      <slot v-bind="slotProps">
        <dl class="vsch-details">
          <div class="vsch-details__row">
            <dt>
              <SchedulerIcon name="clock" /><span class="vsch-sr-only">{{ t('fieldStart') }}</span>
            </dt>
            <dd>{{ when }}</dd>
          </div>
          <div v-if="event.location" class="vsch-details__row">
            <dt>
              <SchedulerIcon name="location" /><span class="vsch-sr-only">{{
                t('fieldLocation')
              }}</span>
            </dt>
            <dd>{{ event.location }}</dd>
          </div>
          <div v-if="resourceNames.length" class="vsch-details__row">
            <dt>
              <SchedulerIcon name="user" /><span class="vsch-sr-only">{{
                t('fieldResource')
              }}</span>
            </dt>
            <dd>{{ resourceNames.join(', ') }}</dd>
          </div>
          <div v-if="status || canChangeStatus" class="vsch-details__row">
            <dt>
              <span
                class="vsch-swatch"
                :style="{ background: status?.color ?? color }"
                aria-hidden="true"
              /><span class="vsch-sr-only">{{ t('fieldStatus') }}</span>
            </dt>
            <dd>
              <select
                v-if="canChangeStatus && statuses.length"
                class="vsch-input vsch-select vsch-input--sm"
                :value="event.status ?? ''"
                :aria-label="t('fieldStatus')"
                @change="emit('status', ($event.target as HTMLSelectElement).value)"
              >
                <option v-for="s in statuses" :key="s.value" :value="s.value">{{ s.label }}</option>
              </select>
              <template v-else>{{ status?.label }}</template>
            </dd>
          </div>
          <div v-if="categoryLabel" class="vsch-details__row">
            <dt>
              <span class="vsch-sr-only">{{ t('fieldCategory') }}</span><SchedulerIcon
                name="filters"
              />
            </dt>
            <dd>{{ categoryLabel }}</dd>
          </div>
          <div v-if="event.description" class="vsch-details__row vsch-details__row--block">
            <dt class="vsch-sr-only">{{ t('fieldDescription') }}</dt>
            <dd class="vsch-details__desc">{{ event.description }}</dd>
          </div>
        </dl>
      </slot>
    </template>
    <template
      v-if="event && slotProps && (canEdit || canDelete || canDuplicate || $slots.actions)"
      #footer
    >
      <slot name="actions" v-bind="slotProps">
        <button
          v-if="canDelete"
          type="button"
          class="vsch-btn vsch-btn--danger-ghost"
          data-action="delete"
          @click="emit('delete')"
        >
          <SchedulerIcon name="delete" /> {{ t('delete') }}
        </button>
        <span class="vsch-spacer" />
        <button
          v-if="canDuplicate"
          type="button"
          class="vsch-btn"
          data-action="duplicate"
          @click="emit('duplicate')"
        >
          <SchedulerIcon name="duplicate" /> {{ t('duplicate') }}
        </button>
        <button
          v-if="canEdit"
          type="button"
          class="vsch-btn vsch-btn--primary"
          data-action="edit"
          @click="emit('edit')"
        >
          <SchedulerIcon name="edit" /> {{ t('edit') }}
        </button>
      </slot>
    </template>
  </SchedulerDialog>
</template>
