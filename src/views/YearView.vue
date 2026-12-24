<script setup lang="ts">
import { computed } from 'vue'
import { useSchedulerContext } from '../core/context'
import { addMonths, startOfWeek, ymdFromDay } from '../engine/days'
import type { EventInstance } from '../engine/normalize'
import { visibleDays } from '../engine/views'

const props = defineProps<{ instances: readonly EventInstance[] }>()
const ctx = useSchedulerContext()
const fmt = computed(() => ctx.engine.formatters.value)
const firstDay = computed(() => ctx.engine.rangeOptions.value.firstDay)
const weekends = computed(() => ctx.config.value.calendar.weekends)

/** Instances per day, built once for the whole year. */
const byDay = computed(() => {
  const map = new Map<number, EventInstance[]>()
  const { activeStart, activeEnd } = ctx.engine.range.value
  for (const inst of props.instances) {
    for (let d = Math.max(inst.startDay, activeStart); d < Math.min(inst.endDay, activeEnd); d++) {
      let list = map.get(d)
      if (!list) map.set(d, (list = []))
      list.push(inst)
    }
  }
  return map
})

const months = computed(() => {
  const start = ctx.engine.range.value.currentStart
  return Array.from({ length: 12 }, (_, i) => {
    const monthStart = addMonths(start, i)
    const monthEnd = addMonths(monthStart, 1)
    const month = ymdFromDay(monthStart).month
    const weeks: Array<Array<number | null>> = []
    for (let w = startOfWeek(monthStart, firstDay.value); w < monthEnd; w += 7) {
      weeks.push(
        visibleDays(w, w + 7, weekends.value).map((d) =>
          ymdFromDay(d).month === month ? d : null,
        ),
      )
    }
    return { monthStart, weeks }
  })
})

const weekdayHeaders = computed(() => {
  const s = startOfWeek(ctx.engine.range.value.currentStart, firstDay.value)
  return visibleDays(s, s + 7, weekends.value).map((d) => fmt.value.weekday(d, 'narrow'))
})

function openDay(e: MouseEvent, day: number) {
  const list = byDay.value.get(day) ?? []
  if (list.length) ctx.onMoreClick(day, list, e.currentTarget as HTMLElement)
  else ctx.navigateToDay(day)
}
</script>

<template>
  <div class="vsch-year" data-vsch-scroll>
    <section
      v-for="m in months"
      :key="m.monthStart"
      class="vsch-year__month"
      :aria-label="fmt.monthYear(m.monthStart)"
    >
      <h3 class="vsch-year__title">{{ fmt.monthName(m.monthStart) }}</h3>
      <div class="vsch-year__grid" :style="{ '--vsch-cols': weekdayHeaders.length }" role="grid">
        <div
          v-for="(w, i) in weekdayHeaders"
          :key="`h${i}`"
          class="vsch-year__wd"
          role="columnheader"
        >
          {{ w }}
        </div>
        <template v-for="(week, wi) in m.weeks" :key="wi">
          <template v-for="(day, di) in week" :key="`${wi}-${di}`">
            <button
              v-if="day !== null"
              type="button"
              class="vsch-year__day"
              :class="{ 'is-today': day === ctx.engine.state.today, 'has-events': byDay.has(day) }"
              :aria-label="`${fmt.fullDate(day)}${byDay.get(day)?.length ? `, ${byDay.get(day)!.length}` : ''}`"
              data-vsch-hit="day"
              :data-day="day"
              @click="openDay($event, day)"
            >
              <span>{{ fmt.dayOfMonth(day) }}</span>
              <span v-if="byDay.get(day)?.length" class="vsch-year__dots" aria-hidden="true">
                <span
                  v-for="inst in byDay.get(day)!.slice(0, 3)"
                  :key="inst.key"
                  class="vsch-year__dot"
                  :style="{ background: ctx.colorsOf(inst.event).backgroundColor }"
                />
              </span>
            </button>
            <span v-else class="vsch-year__day vsch-year__day--empty" aria-hidden="true" />
          </template>
        </template>
      </div>
    </section>
  </div>
</template>
