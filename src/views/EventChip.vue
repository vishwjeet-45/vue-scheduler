<script setup lang="ts">
import { computed } from 'vue'
import { useSchedulerContext } from '../core/context'
import type { EventInstance } from '../engine/normalize'
import SchedulerEventContent from '../components/SchedulerEventContent.vue'
import type { SchedulerEventSlotProps } from '../types/slots'

const props = withDefaults(
  defineProps<{
    instance: EventInstance
    variant?: 'block' | 'dot' | 'list'
    /** Layout context, used for the resize handle direction. */
    layout?: 'dayGrid' | 'timeGrid' | 'timeline' | 'list'
    isStart?: boolean
    isEnd?: boolean
    showTime?: boolean
  }>(),
  { variant: 'block', layout: 'dayGrid', isStart: true, isEnd: true, showTime: true },
)

const ctx = useSchedulerContext()
const event = computed(() => props.instance.event)
const config = computed(() => ctx.config.value)
const colors = computed(() => ctx.colorsOf(event.value))
const preview = computed(() => ctx.drag.preview)
const isMirror = computed(() => preview.value?.key === props.instance.key)
const timeText = computed(() =>
  props.showTime && config.value.calendar.displayEventTime
    ? ctx.timeText(props.instance, props.layout === 'timeGrid' || props.layout === 'timeline')
    : '',
)
const resizable = computed(
  () =>
    props.isEnd &&
    props.layout !== 'list' &&
    props.variant === 'block' &&
    !props.instance.recurring &&
    config.value.interactions.resize &&
    ctx.can('resize', event.value) &&
    // Timed events in day grids are resized in the time grid only.
    !(props.layout === 'dayGrid' && !props.instance.allDay),
)
const draggable = computed(
  () =>
    !props.instance.recurring &&
    config.value.interactions.dragAndDrop &&
    ctx.can('drag', event.value),
)
const style = computed(() => ({
  '--vsch-ev-bg': colors.value.backgroundColor,
  '--vsch-ev-fg': colors.value.textColor,
  '--vsch-ev-border': colors.value.borderColor,
}))
const classes = computed(() => [
  `vsch-ev--${props.variant}`,
  `vsch-ev--in-${props.layout}`,
  event.value.status
    ? `vsch-status-${event.value.status.toLowerCase().replace(/[^a-z0-9_-]+/g, '-')}`
    : '',
  ...(event.value.classNames ?? []),
  {
    'vsch-ev--start': props.isStart,
    'vsch-ev--end': props.isEnd,
    'vsch-ev--mirror': isMirror.value,
    'vsch-ev--invalid': isMirror.value && preview.value?.invalid,
    'vsch-ev--draggable': draggable.value,
    'vsch-ev--allday': props.instance.allDay,
    'vsch-ev--background': event.value.display === 'background',
  },
])
const slotProps = computed<SchedulerEventSlotProps>(() => ({
  event: event.value,
  timeText: timeText.value,
  allDay: props.instance.allDay,
  start: new Date(props.instance.start),
  end: new Date(props.instance.end),
  isStart: props.isStart,
  isEnd: props.isEnd,
  isMirror: isMirror.value,
  variant: props.variant,
  view: ctx.engine.state.view,
  statusLabel: ctx.statusLabel(event.value.status),
}))
const slot = computed(() => ctx.slots.event ?? ctx.slots.eventContent)

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    ctx.onEventClick(props.instance, e)
  } else ctx.onEventKeydown(props.instance, e)
}
</script>

<template>
  <div
    class="vsch-ev"
    :class="classes"
    :style="style"
    role="button"
    tabindex="0"
    :data-vsch-event="instance.key"
    :aria-label="ctx.ariaLabel(instance)"
    :aria-grabbed="isMirror ? 'true' : undefined"
    @click.stop="ctx.onEventClick(instance, $event)"
    @dblclick.stop="ctx.onEventDoubleClick(instance, $event)"
    @keydown="onKeydown"
  >
    <component :is="slot" v-if="slot" v-bind="slotProps" />
    <SchedulerEventContent
      v-else
      :event="event"
      :time-text="timeText"
      :status-label="slotProps.statusLabel"
      :variant="variant"
      :show-status-badge="config.eventStyle.showStatusBadge && layout !== 'dayGrid'"
      :show-icon="config.eventStyle.showIcon"
      :show-description="config.eventStyle.showDescription && layout === 'timeGrid'"
      :show-location="config.eventStyle.showLocation && layout === 'timeGrid'"
    />
    <span
      v-if="resizable"
      class="vsch-ev__resizer"
      :class="layout === 'timeGrid' ? 'vsch-ev__resizer--y' : 'vsch-ev__resizer--x'"
      data-vsch-resize
      aria-hidden="true"
    />
  </div>
</template>
