<script setup lang="ts">
import { computed } from 'vue'
import { useSchedulerContext } from '../core/context'
import { dayToString, dowOf, isoWeek, ymdFromDay } from '../engine/days'
import { layoutDayRow } from '../engine/layout'
import type { EventInstance } from '../engine/normalize'
import { visibleDays } from '../engine/views'
import type { SchedulerDateCellSlotProps, SchedulerDayHeaderSlotProps } from '../types/slots'
import EventChip from './EventChip.vue'

const props = defineProps<{ instances: readonly EventInstance[] }>()
const ctx = useSchedulerContext()
const cfg = computed(() => ctx.config.value.calendar)
const range = computed(() => ctx.engine.range.value)
const unit = computed(() => ctx.engine.definition.value.unit)
const fmt = computed(() => ctx.engine.formatters.value)
const today = computed(() => ctx.engine.state.today)
const currentMonth = computed(() => ymdFromDay(range.value.currentStart).month)

const rows = computed(() => {
  const out: number[][] = []
  const { activeStart, activeEnd } = range.value
  for (let start = activeStart; start < activeEnd; start += 7) {
    const days = visibleDays(start, Math.min(start + 7, activeEnd), cfg.value.weekends)
    if (days.length) out.push(days)
  }
  return out
})

const maxLevels = computed(() => (unit.value === 'month' ? cfg.value.dayMaxEvents : false))
const layouts = computed(() =>
  rows.value.map((days) => layoutDayRow(props.instances, days, maxLevels.value)),
)
const columns = computed(() => rows.value[0]?.length ?? 7)

const isMonth = computed(() => unit.value === 'month')
const headerDays = computed(() => rows.value[0] ?? [])

function headerProps(day: number): SchedulerDayHeaderSlotProps {
  return {
    date: ctx.engine.dayToDate(day),
    dateStr: dayToString(day),
    label: isMonth.value ? fmt.value.weekday(day) : fmt.value.dayHeader(day),
    weekday: fmt.value.weekday(day, 'long'),
    isToday: !isMonth.value && day === today.value,
  }
}

function cellProps(day: number, col: number, rowIndex: number): SchedulerDateCellSlotProps {
  const dow = dowOf(day)
  return {
    date: ctx.engine.dayToDate(day),
    dateStr: dayToString(day),
    dayNumber: fmt.value.dayOfMonth(day),
    isToday: day === today.value,
    isOtherMonth: isMonth.value && ymdFromDay(day).month !== currentMonth.value,
    isWeekend: dow === 0 || dow === 6,
    events: (layouts.value[rowIndex]?.byColumn[col] ?? []).map((i) => i.event),
  }
}

function isSelected(day: number): boolean {
  const s = ctx.drag.selection
  return Boolean(s && s.allDay && !s.resourceId && day >= s.startDay && day < s.endDay)
}

function variantOf(inst: EventInstance): 'block' | 'dot' {
  if (inst.allDay || inst.endDay - inst.startDay > 1) return 'block'
  const display = inst.event.display ?? cfg.value.eventDisplay
  return display === 'block' ? 'block' : 'dot'
}

function moreClick(e: MouseEvent, rowIndex: number, col: number, day: number) {
  ctx.onMoreClick(day, layouts.value[rowIndex]?.byColumn[col] ?? [], e.currentTarget as HTMLElement)
}
</script>

<template>
  <div
    class="vsch-dg"
    :class="{ 'vsch-dg--month': isMonth }"
    :style="{ '--vsch-cols': columns }"
    role="grid"
    :aria-label="ctx.engine.state.title"
  >
    <div class="vsch-dg__head" role="row">
      <div
        v-for="day in headerDays"
        :key="day"
        class="vsch-dg__head-cell"
        role="columnheader"
        :class="{ 'is-today': headerProps(day).isToday }"
      >
        <component :is="ctx.slots.dayHeader" v-if="ctx.slots.dayHeader" v-bind="headerProps(day)" />
        <template v-else>{{ headerProps(day).label }}</template>
      </div>
    </div>
    <div class="vsch-dg__body" data-vsch-scroll>
      <div
        v-for="(days, rowIndex) in rows"
        :key="days[0]"
        class="vsch-dg__row"
        role="row"
        :style="{ '--vsch-levels': layouts[rowIndex]?.levels ?? 0 }"
      >
        <div class="vsch-dg__cells">
          <div
            v-for="(day, col) in days"
            :key="day"
            class="vsch-dg__cell"
            role="gridcell"
            :class="{
              'is-today': day === today,
              'is-other-month': cellProps(day, col, rowIndex).isOtherMonth,
              'is-weekend': cellProps(day, col, rowIndex).isWeekend,
              'is-selected': isSelected(day),
              'is-past': ctx.preventPast.value && day < today,
            }"
            data-vsch-hit="day"
            :data-day="day"
            :aria-label="fmt.fullDate(day)"
            :aria-selected="isSelected(day) || undefined"
          >
            <div class="vsch-dg__cell-top">
              <span
                v-if="cfg.weekNumbers && col === 0"
                class="vsch-weeknum"
                :aria-label="`${ctx.i18n.t('week')} ${isoWeek(day)}`"
              >
                {{ ctx.i18n.t('week').charAt(0) }}{{ isoWeek(day) }}
              </span>
              <button
                v-if="cfg.navLinks"
                type="button"
                class="vsch-dg__daynum"
                data-vsch-no-drag
                :aria-label="fmt.fullDate(day)"
                @click.stop="ctx.navigateToDay(day)"
              >
                {{ fmt.dayOfMonth(day) }}
              </button>
              <span v-else class="vsch-dg__daynum">{{ fmt.dayOfMonth(day) }}</span>
            </div>
            <component
              :is="ctx.slots.dateCell"
              v-if="ctx.slots.dateCell"
              v-bind="cellProps(day, col, rowIndex)"
            />
          </div>
        </div>
        <div class="vsch-dg__events">
          <EventChip
            v-for="seg in layouts[rowIndex]?.segments ?? []"
            :key="seg.key"
            :instance="seg.instance"
            :variant="variantOf(seg.instance)"
            layout="dayGrid"
            :is-start="seg.isStart"
            :is-end="seg.isEnd"
            :show-time="!seg.instance.allDay && seg.isStart"
            :style="{
              gridColumn: `${seg.startCol + 1} / ${seg.endCol + 2}`,
              gridRow: seg.level + 1,
            }"
          />
          <template
            v-for="(count, col) in layouts[rowIndex]?.hiddenCount ?? []"
            :key="`more-${col}`"
          >
            <button
              v-if="count > 0"
              type="button"
              class="vsch-dg__more"
              data-vsch-no-drag
              :style="{ gridColumn: col + 1, gridRow: (layouts[rowIndex]?.levels ?? 0) + 1 }"
              :aria-label="ctx.i18n.t('moreEvents', { count })"
              @click.stop="moreClick($event, rowIndex, col, days[col]!)"
            >
              {{
                ctx.breakpoint.value === 'mobile'
                  ? `+${count}`
                  : ctx.i18n.t('moreEvents', { count })
              }}
            </button>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
