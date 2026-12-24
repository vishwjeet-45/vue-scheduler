<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useLabels } from '../core/labels'
import {
  addMonths,
  dayFromString,
  dayToString,
  startOfMonth,
  startOfWeek,
  todayDay,
  ymdFromDay,
} from '../engine/days'
import { createFormatters } from '../engine/format'
import { createZone } from '../engine/zone'
import SchedulerIcon from './SchedulerIcon.vue'

/**
 * Compact month navigator with full keyboard support (arrow keys, Home/End,
 * PageUp/PageDown). Standalone or inside the scheduler sidebar.
 */
const props = withDefaults(
  defineProps<{
    /** Selected date `YYYY-MM-DD`. */
    modelValue: string
    firstDay?: number
    locale?: string
    timezone?: string
    /** Days to mark as having events (`YYYY-MM-DD`). */
    markedDates?: ReadonlySet<string> | string[]
    /** Highlight range [start, end) as `YYYY-MM-DD`, e.g. the visible week. */
    rangeStart?: string
    rangeEnd?: string
  }>(),
  { firstDay: 0, locale: 'en', timezone: 'local', markedDates: () => [] },
)
const emit = defineEmits<{ 'update:modelValue': [date: string] }>()
const { t } = useLabels()

const zone = computed(() => createZone(props.timezone))
const fmt = computed(() => createFormatters({ locale: props.locale, zone: zone.value }))
const selected = computed(() => dayFromString(props.modelValue) ?? todayDay(zone.value))
const today = computed(() => todayDay(zone.value))
const focusDay = ref(selected.value)
const month = ref(startOfMonth(selected.value))
watch(selected, (d) => {
  focusDay.value = d
  month.value = startOfMonth(d)
})

const weeks = computed(() => {
  const start = startOfWeek(month.value, props.firstDay)
  const end = addMonths(month.value, 1)
  const out: number[][] = []
  for (let w = start; w < end; w += 7) out.push(Array.from({ length: 7 }, (_, i) => w + i))
  return out
})
const weekdays = computed(() =>
  (weeks.value[0] ?? []).map((d) => ({
    short: fmt.value.weekday(d, 'narrow'),
    long: fmt.value.weekday(d, 'long'),
  })),
)
const marked = computed(() =>
  props.markedDates instanceof Set ? props.markedDates : new Set(props.markedDates as string[]),
)
const range = computed(() => ({
  start: props.rangeStart ? dayFromString(props.rangeStart) : null,
  end: props.rangeEnd ? dayFromString(props.rangeEnd) : null,
}))
const inMonth = (d: number) => ymdFromDay(d).month === ymdFromDay(month.value).month
const inRange = (d: number) =>
  range.value.start !== null &&
  range.value.end !== null &&
  d >= range.value.start &&
  d < range.value.end

const grid = ref<HTMLElement | null>(null)
function select(day: number) {
  emit('update:modelValue', dayToString(day))
}
function moveFocus(day: number) {
  focusDay.value = day
  if (!inMonth(day)) month.value = startOfMonth(day)
  nextTick(() => grid.value?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus())
}
function onKeydown(e: KeyboardEvent) {
  const d = focusDay.value
  const rtl = getComputedStyle(e.currentTarget as Element).direction === 'rtl'
  const map: Record<string, () => number> = {
    ArrowLeft: () => d + (rtl ? 1 : -1),
    ArrowRight: () => d + (rtl ? -1 : 1),
    ArrowUp: () => d - 7,
    ArrowDown: () => d + 7,
    Home: () => startOfWeek(d, props.firstDay),
    End: () => startOfWeek(d, props.firstDay) + 6,
    PageUp: () => addMonths(d, e.shiftKey ? -12 : -1),
    PageDown: () => addMonths(d, e.shiftKey ? 12 : 1),
  }
  const fn = map[e.key]
  if (fn) {
    e.preventDefault()
    moveFocus(fn())
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    select(d)
  }
}

function pickDay(day: number) {
  select(day)
  focusDay.value = day
}
</script>

<template>
  <div class="vsch-mini" :aria-label="t('miniCalendar')" role="group">
    <div class="vsch-mini__head">
      <button
        type="button"
        class="vsch-btn vsch-btn--icon vsch-btn--ghost vsch-btn--sm"
        :aria-label="t('previousMonth')"
        @click="month = addMonths(month, -1)"
      >
        <SchedulerIcon name="prev" :size="16" class="vsch-flip-rtl" />
      </button>
      <span class="vsch-mini__title" aria-live="polite">{{ fmt.monthYear(month) }}</span>
      <button
        type="button"
        class="vsch-btn vsch-btn--icon vsch-btn--ghost vsch-btn--sm"
        :aria-label="t('nextMonth')"
        @click="month = addMonths(month, 1)"
      >
        <SchedulerIcon name="next" :size="16" class="vsch-flip-rtl" />
      </button>
    </div>
    <table ref="grid" class="vsch-mini__grid" role="grid" @keydown="onKeydown">
      <thead>
        <tr>
          <th v-for="(w, i) in weekdays" :key="i" scope="col" :abbr="w.long">{{ w.short }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="week in weeks" :key="week[0]">
          <td v-for="day in week" :key="day" role="gridcell" :aria-selected="day === selected">
            <button
              type="button"
              class="vsch-mini__day"
              :class="{
                'is-selected': day === selected,
                'is-today': day === today,
                'is-outside': !inMonth(day),
                'is-in-range': inRange(day),
                'has-events': marked.has(dayToString(day)),
              }"
              :data-day="day"
              :tabindex="day === focusDay ? 0 : -1"
              :aria-label="fmt.fullDate(day)"
              :aria-current="day === today ? 'date' : undefined"
              @click="pickDay(day)"
            >
              {{ fmt.dayOfMonth(day) }}
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
