<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useSchedulerContext } from '../core/context'
import { businessIntervals, nonBusinessGaps } from '../engine/business'
import { dayToString, dowOf, isoWeek, parseTimeOfDay, wallPointOf } from '../engine/days'
import { layoutDayRow, layoutTimeColumn } from '../engine/layout'
import type { EventInstance } from '../engine/normalize'
import { visibleDays } from '../engine/views'
import type { SchedulerResource } from '../types/resources'
import type { SchedulerDayHeaderSlotProps } from '../types/slots'
import { getEventResourceIds } from '../utils/event'
import SchedulerResourceDelete from '../components/SchedulerResourceDelete.vue'
import SchedulerResourceHours from '../components/SchedulerResourceHours.vue'
import SchedulerResourceNote from '../components/SchedulerResourceNote.vue'
import EventChip from './EventChip.vue'

const props = defineProps<{ instances: readonly EventInstance[] }>()
const ctx = useSchedulerContext()
const cfg = computed(() => ctx.config.value.calendar)
const fmt = computed(() => ctx.engine.formatters.value)
const range = computed(() => ctx.engine.range.value)
const today = computed(() => ctx.engine.state.today)
const resourceMode = computed(() => Boolean(ctx.engine.definition.value.resourceColumns))

const minMinute = computed(() => parseTimeOfDay(cfg.value.slotMinTime) ?? 0)
const maxMinute = computed(() => Math.min(parseTimeOfDay(cfg.value.slotMaxTime) ?? 1440, 1440))
const slotMinutes = computed(() => parseTimeOfDay(cfg.value.slotDuration) || 30)
const labelMinutes = computed(
  () =>
    (cfg.value.slotLabelInterval ? parseTimeOfDay(cfg.value.slotLabelInterval) : null) ||
    Math.max(60, slotMinutes.value),
)
const span = computed(() => maxMinute.value - minMinute.value)
const bodyHeight = computed(() => Math.ceil(span.value / slotMinutes.value) * cfg.value.slotHeight)

const days = computed(() =>
  visibleDays(range.value.activeStart, range.value.activeEnd, cfg.value.weekends),
)

interface Column {
  key: string
  day: number
  resource?: SchedulerResource
  /** Column of the events without a resource. */
  unassigned?: boolean
}
const isUnassigned = (i: EventInstance) => !getEventResourceIds(i.event).length
const showUnassigned = computed(() => {
  const mode = ctx.config.value.resources.unassigned
  if (!resourceMode.value || mode === 'never') return false
  if (props.instances.some((i) => isUnassigned(i) && i.event.display !== 'background')) return true
  // A single picked resource hides everything else.
  return mode === 'always' && ctx.visibleResources.value.length === ctx.resourceById.value.size
})
const columns = computed<Column[]>(() => {
  if (!resourceMode.value) return days.value.map((day) => ({ key: String(day), day }))
  const resources = ctx.visibleResources.value
  return days.value.flatMap((day) => {
    const cols: Column[] = resources.map((resource) => ({
      key: `${day}:${resource.id}`,
      day,
      resource,
    }))
    if (showUnassigned.value) cols.push({ key: `${day}:__unassigned__`, day, unassigned: true })
    return cols
  })
})

function instancesFor(col: Column): readonly EventInstance[] {
  if (col.unassigned) return props.instances.filter(isUnassigned)
  if (!col.resource) return props.instances
  const id = col.resource.id
  return props.instances.filter((i) => getEventResourceIds(i.event).includes(id))
}

const timedColumns = computed(() =>
  columns.value.map((col) =>
    layoutTimeColumn(
      instancesFor(col).filter((i) => !i.allDay),
      col.day,
      minMinute.value,
      maxMinute.value,
    ),
  ),
)

const allDayInstances = computed(() => props.instances.filter((i) => i.allDay))
const allDayLayouts = computed(() => {
  if (!resourceMode.value) return [layoutDayRow(allDayInstances.value, days.value, false)]
  return columns.value.map((col) =>
    layoutDayRow(
      instancesFor(col).filter((i) => i.allDay),
      [col.day],
      false,
    ),
  )
})
const allDayLevels = computed(() => allDayLayouts.value.reduce((m, l) => Math.max(m, l.levels), 0))

const labels = computed(() => {
  const out: Array<{ minute: number; text: string }> = []
  const first = Math.ceil(minMinute.value / labelMinutes.value) * labelMinutes.value
  for (let m = first; m < maxMinute.value; m += labelMinutes.value)
    out.push({ minute: m, text: fmt.value.slotLabel(m) })
  return out
})

const pct = (minute: number) => `${((minute - minMinute.value) / span.value) * 100}%`

function gapsFor(col: Column) {
  const source = col.resource?.businessHours ?? cfg.value.businessHours
  return nonBusinessGaps(
    businessIntervals(source, dowOf(col.day)),
    minMinute.value,
    maxMinute.value,
  )
}

/** Height of the part of a column that is over, when past bookings are refused. */
function pastHeight(col: Column): string | null {
  if (!ctx.preventPast.value || col.day > nowPoint.value.day) return null
  if (col.day < nowPoint.value.day) return '100%'
  const minute = Math.min(nowPoint.value.minute, maxMinute.value)
  return minute > minMinute.value ? pct(minute) : null
}

const nowPoint = computed(() => wallPointOf(ctx.engine.now.value, ctx.engine.zone.value))

function selectionFor(col: Column): { top: string; height: string } | null {
  const s = ctx.drag.selection
  if (!s || s.allDay || s.startMinute === null || s.endMinute === null) return null
  if (resourceMode.value && s.resourceId !== col.resource?.id) return null
  const a = s.startDay * 1440 + s.startMinute
  const b = s.endDay * 1440 + s.endMinute
  const colStart = col.day * 1440 + minMinute.value
  const colEnd = col.day * 1440 + maxMinute.value
  const top = Math.max(a, colStart)
  const bottom = Math.min(b, colEnd)
  if (bottom <= top) return null
  return { top: pct(top - col.day * 1440), height: `${((bottom - top) / span.value) * 100}%` }
}

function allDaySelected(col: Column, index: number): boolean {
  const s = ctx.drag.selection
  if (!s || !s.allDay) return false
  if (resourceMode.value && s.resourceId !== col.resource?.id) return false
  void index
  return col.day >= s.startDay && col.day < s.endDay
}

function headerProps(col: Column): SchedulerDayHeaderSlotProps {
  return {
    date: ctx.engine.dayToDate(col.day),
    dateStr: dayToString(col.day),
    label: fmt.value.dayHeader(col.day),
    weekday: fmt.value.weekday(col.day, 'long'),
    isToday: col.day === today.value,
    resource: col.resource,
  }
}

function eventStyle(seg: {
  startMinute: number
  endMinute: number
  col: number
  cols: number
  span?: number
}) {
  const width = 100 / seg.cols
  return {
    top: pct(seg.startMinute),
    height: `${((seg.endMinute - seg.startMinute) / span.value) * 100}%`,
    insetInlineStart: `calc(${seg.col * width}% + 1px)`,
    width: `calc(${width * (seg.span ?? 1)}% - 3px)`,
  }
}

// Scroll to `scrollTime` initially and whenever the view changes.
const scroller = ref<HTMLElement | null>(null)
function scrollToTime() {
  const target = parseTimeOfDay(cfg.value.scrollTime) ?? 0
  if (scroller.value)
    scroller.value.scrollTop = Math.max(
      0,
      ((target - minMinute.value) / span.value) * bodyHeight.value - 10,
    )
}
onMounted(scrollToTime)
watch(
  () => ctx.engine.state.view,
  () => nextTick(scrollToTime),
)

const dayGroups = computed(() => {
  if (!resourceMode.value) return []
  const count = ctx.visibleResources.value.length + (showUnassigned.value ? 1 : 0)
  return days.value.map((day) => ({ day, count }))
})
</script>

<template>
  <div
    ref="scroller"
    class="vsch-tg"
    :class="{ 'vsch-tg--resources': resourceMode }"
    :style="{ '--vsch-cols': columns.length }"
    data-vsch-scroll
    role="grid"
    :aria-label="ctx.engine.state.title"
  >
    <div class="vsch-tg__inner">
      <div class="vsch-tg__head">
        <div
          v-if="resourceMode && days.length > 1"
          class="vsch-tg__head-row vsch-tg__head-row--days"
          role="row"
        >
          <div class="vsch-tg__gutter" />
          <div class="vsch-tg__head-cols">
            <div
              v-for="group in dayGroups"
              :key="group.day"
              class="vsch-tg__head-cell"
              role="columnheader"
              :class="{ 'is-today': group.day === today }"
              :style="{ gridColumn: `span ${group.count}` }"
            >
              {{ fmt.dayHeader(group.day) }}
            </div>
          </div>
        </div>
        <div class="vsch-tg__head-row" role="row">
          <div class="vsch-tg__gutter vsch-tg__gutter--week">
            <span v-if="cfg.weekNumbers && days.length" class="vsch-weeknum"
              >{{ ctx.i18n.t('week').charAt(0) }}{{ isoWeek(days[0]!) }}</span
            >
          </div>
          <div class="vsch-tg__head-cols">
            <div
              v-for="col in columns"
              :key="col.key"
              class="vsch-tg__head-cell"
              role="columnheader"
              :class="{
                'is-today': !resourceMode && col.day === today,
                'is-resource': resourceMode,
              }"
            >
              <template v-if="col.resource">
                <component
                  :is="ctx.slots.resourceLabel"
                  v-if="ctx.slots.resourceLabel"
                  :resource="col.resource"
                  :event-count="instancesFor(col).length"
                />
                <span v-else class="vsch-resource-label">
                  <img
                    v-if="col.resource.avatar && ctx.config.value.resources.showAvatars"
                    class="vsch-avatar"
                    :src="col.resource.avatar"
                    alt=""
                  />
                  <span
                    v-else
                    class="vsch-avatar vsch-avatar--initial"
                    :style="{ background: col.resource.color }"
                    aria-hidden="true"
                    >{{ col.resource.title.charAt(0) }}</span
                  >
                  <span class="vsch-resource-label__title">{{ col.resource.title }}</span>
                </span>
                <SchedulerResourceHours
                  v-if="ctx.config.value.resources.showHours"
                  :resource="col.resource"
                />
                <SchedulerResourceNote
                  v-if="ctx.config.value.resources.notes"
                  :resource="col.resource"
                  placement="below"
                />
                <SchedulerResourceDelete
                  v-if="ctx.config.value.resources.bulkDelete && ctx.can('delete')"
                  :resource="col.resource"
                />
              </template>
              <span v-else-if="col.unassigned" class="vsch-resource-label">
                <span class="vsch-resource-label__title">{{ ctx.i18n.t('unassigned') }}</span>
              </span>
              <template v-else>
                <component
                  :is="ctx.slots.dayHeader"
                  v-if="ctx.slots.dayHeader"
                  v-bind="headerProps(col)"
                />
                <button
                  v-else-if="cfg.navLinks && columns.length > 1"
                  type="button"
                  class="vsch-tg__head-link"
                  data-vsch-no-drag
                  @click="ctx.navigateToDay(col.day)"
                >
                  <span class="vsch-tg__weekday">{{ fmt.weekday(col.day) }}</span>
                  <span class="vsch-tg__daynum">{{ fmt.dayOfMonth(col.day) }}</span>
                </button>
                <span v-else>
                  <span class="vsch-tg__weekday">{{ fmt.weekday(col.day, 'long') }}</span>
                  <span class="vsch-tg__daynum">{{ fmt.dayOfMonth(col.day) }}</span>
                </span>
              </template>
            </div>
          </div>
        </div>
        <div
          v-if="cfg.allDaySlot"
          class="vsch-tg__allday"
          role="row"
          :style="{ '--vsch-levels': allDayLevels }"
        >
          <div class="vsch-tg__gutter vsch-tg__allday-label">{{ ctx.i18n.t('allDay') }}</div>
          <div class="vsch-tg__allday-cols">
            <div
              v-for="(col, index) in columns"
              :key="col.key"
              class="vsch-tg__allday-cell"
              :class="{ 'is-today': col.day === today, 'is-selected': allDaySelected(col, index) }"
              data-vsch-hit="day"
              data-allday-row="true"
              :data-day="col.day"
              :data-resource="col.resource?.id"
              :data-disabled="col.resource?.available === false ? 'true' : undefined"
              role="gridcell"
            />
            <div class="vsch-tg__allday-events">
              <template v-if="!resourceMode">
                <EventChip
                  v-for="seg in allDayLayouts[0]?.segments ?? []"
                  :key="seg.key"
                  :instance="seg.instance"
                  layout="dayGrid"
                  :is-start="seg.isStart"
                  :is-end="seg.isEnd"
                  :style="{
                    gridColumn: `${seg.startCol + 1} / ${seg.endCol + 2}`,
                    gridRow: seg.level + 1,
                  }"
                />
              </template>
              <template v-else>
                <template v-for="(layout, index) in allDayLayouts" :key="index">
                  <EventChip
                    v-for="seg in layout.segments"
                    :key="`${index}-${seg.key}`"
                    :instance="seg.instance"
                    layout="dayGrid"
                    :is-start="seg.isStart"
                    :is-end="seg.isEnd"
                    :style="{ gridColumn: index + 1, gridRow: seg.level + 1 }"
                  />
                </template>
              </template>
            </div>
          </div>
        </div>
      </div>

      <div class="vsch-tg__scroll">
        <div
          class="vsch-tg__body"
          :style="{ height: `${bodyHeight}px`, '--vsch-slot-h': `${cfg.slotHeight}px` }"
        >
          <div class="vsch-tg__axis" aria-hidden="true">
            <div
              v-for="label in labels"
              :key="label.minute"
              class="vsch-tg__label"
              :style="{ top: pct(label.minute) }"
            >
              <span>{{ label.text }}</span>
            </div>
          </div>
          <div class="vsch-tg__cols">
            <div
              v-for="(col, index) in columns"
              :key="col.key"
              class="vsch-tg__col"
              :class="{
                'is-today': col.day === today,
                'is-unavailable': col.resource?.available === false,
              }"
              data-vsch-hit="time"
              :data-day="col.day"
              :data-min="minMinute"
              :data-max="maxMinute"
              :data-resource="col.resource?.id"
              :data-disabled="col.resource?.available === false ? 'true' : undefined"
              role="gridcell"
              :aria-label="
                resourceMode
                  ? `${col.resource?.title ?? ctx.i18n.t('unassigned')}, ${fmt.fullDate(col.day)}`
                  : fmt.fullDate(col.day)
              "
            >
              <div
                v-for="([a, b], gi) in gapsFor(col)"
                :key="gi"
                class="vsch-tg__nonbusiness"
                :style="{ top: pct(a), height: `${((b - a) / span) * 100}%` }"
                aria-hidden="true"
              />
              <div
                v-if="pastHeight(col)"
                class="vsch-past"
                :style="{ insetInline: 0, top: 0, height: pastHeight(col)! }"
                aria-hidden="true"
              />
              <div
                v-if="selectionFor(col)"
                class="vsch-selection"
                :style="selectionFor(col)!"
                aria-hidden="true"
              />
              <EventChip
                v-for="seg in timedColumns[index]"
                :key="seg.key"
                :instance="seg.instance"
                layout="timeGrid"
                :is-start="seg.isStart"
                :is-end="seg.isEnd"
                :show-time="seg.isStart"
                class="vsch-ev--positioned"
                :class="{ 'vsch-ev--short': seg.endMinute - seg.startMinute <= slotMinutes }"
                :style="eventStyle(seg)"
              />
              <div
                v-if="
                  cfg.nowIndicator &&
                  col.day === nowPoint.day &&
                  nowPoint.minute >= minMinute &&
                  nowPoint.minute < maxMinute
                "
                class="vsch-now"
                :style="{ top: pct(nowPoint.minute) }"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
