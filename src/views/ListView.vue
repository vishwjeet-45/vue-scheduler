<script setup lang="ts">
import { computed } from 'vue'
import { useSchedulerContext } from '../core/context'
import { groupByDay } from '../engine/layout'
import type { EventInstance } from '../engine/normalize'
import EventChip from './EventChip.vue'

const props = defineProps<{ instances: readonly EventInstance[] }>()
const ctx = useSchedulerContext()
const range = computed(() => ctx.engine.range.value)
const fmt = computed(() => ctx.engine.formatters.value)
const groups = computed(() =>
  groupByDay(props.instances, range.value.activeStart, range.value.activeEnd),
)

function timeLabel(inst: EventInstance, day: number): string {
  if (inst.allDay) return ctx.i18n.t('allDay')
  const startsToday = inst.startPoint.day === day
  const endsToday =
    inst.endPoint.day === day || (inst.endPoint.day === day + 1 && inst.endPoint.minute === 0)
  if (!startsToday && !endsToday) return ctx.i18n.t('allDay')
  const start = startsToday ? fmt.value.time(inst.start) : ''
  const end = endsToday ? fmt.value.time(inst.end) : ''
  return start && end ? `${start} – ${end}` : start ? `${start} →` : `→ ${end}`
}
</script>

<template>
  <div class="vsch-list" data-vsch-scroll role="list" :aria-label="ctx.engine.state.title">
    <section v-for="group in groups" :key="group.day" class="vsch-list__day" role="listitem">
      <h3 class="vsch-list__heading" :class="{ 'is-today': group.day === ctx.engine.state.today }">
        <button
          v-if="ctx.config.value.calendar.navLinks"
          type="button"
          class="vsch-list__heading-link"
          @click="ctx.navigateToDay(group.day)"
        >
          {{ fmt.listDay(group.day) }}
        </button>
        <span v-else>{{ fmt.listDay(group.day) }}</span>
      </h3>
      <ul class="vsch-list__items">
        <li
          v-for="inst in group.instances"
          :key="`${group.day}-${inst.key}`"
          class="vsch-list__item"
        >
          <span class="vsch-list__time">{{ timeLabel(inst, group.day) }}</span>
          <span
            class="vsch-list__swatch"
            :style="{ background: ctx.colorsOf(inst.event).backgroundColor }"
            aria-hidden="true"
          />
          <EventChip
            :instance="inst"
            variant="list"
            layout="list"
            :show-time="false"
            class="vsch-list__event"
          />
          <span v-if="inst.event.location" class="vsch-list__location">{{
            inst.event.location
          }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
