<script setup lang="ts">
import { computed, reactive } from 'vue'
import { useSchedulerContext } from '../core/context'
import { businessIntervals, nonBusinessGaps } from '../engine/business'
import { dowOf, parseTimeOfDay, wallPointOf } from '../engine/days'
import { axisLength, axisPosition, layoutTimelineRow, type TimelineAxis } from '../engine/layout'
import type { EventInstance } from '../engine/normalize'
import type { SchedulerResource } from '../types/resources'
import { getEventResourceIds } from '../utils/event'
import { getPath } from '../utils/helpers'
import EventChip from './EventChip.vue'
import SchedulerResourceDelete from '../components/SchedulerResourceDelete.vue'
import SchedulerResourceHours from '../components/SchedulerResourceHours.vue'
import SchedulerResourceNote from '../components/SchedulerResourceNote.vue'

const props = defineProps<{ instances: readonly EventInstance[] }>()
const ctx = useSchedulerContext()
const cfg = computed(() => ctx.config.value.calendar)
const resCfg = computed(() => ctx.config.value.resources)
const fmt = computed(() => ctx.engine.formatters.value)
const range = computed(() => ctx.engine.range.value)
const isDay = computed(() => range.value.activeEnd - range.value.activeStart === 1)
const today = computed(() => ctx.engine.state.today)

const axis = computed<TimelineAxis>(() => ({
  startDay: range.value.activeStart,
  days: range.value.activeEnd - range.value.activeStart,
  minMinute: isDay.value ? (parseTimeOfDay(cfg.value.slotMinTime) ?? 0) : 0,
  maxMinute: isDay.value ? Math.min(parseTimeOfDay(cfg.value.slotMaxTime) ?? 1440, 1440) : 1440,
}))
const total = computed(() => axisLength(axis.value))

/** Header slots: hours for a single day, days otherwise. */
const slots = computed(() => {
  const out: Array<{
    key: string
    label: string
    sub?: string
    width: number
    isToday: boolean
    day: number
  }> = []
  if (isDay.value) {
    const step = parseTimeOfDay(cfg.value.timelineSlotDuration) || 60
    for (let m = axis.value.minMinute; m < axis.value.maxMinute; m += step) {
      out.push({
        key: String(m),
        label: fmt.value.slotLabel(m),
        width: Math.min(step, axis.value.maxMinute - m) / total.value,
        isToday: false,
        day: axis.value.startDay,
      })
    }
  } else {
    for (let i = 0; i < axis.value.days; i++) {
      const day = axis.value.startDay + i
      out.push({
        key: String(day),
        label: fmt.value.dayOfMonth(day),
        sub: fmt.value.weekday(day, 'narrow'),
        width: 1 / axis.value.days,
        isToday: day === today.value,
        day,
      })
    }
  }
  return out
})
const minSlotWidth = computed(() => (isDay.value ? 64 : axis.value.days > 14 ? 40 : 110))
const trackMinWidth = computed(() => `${slots.value.length * minSlotWidth.value}px`)

// ---- rows -------------------------------------------------------------------
interface Row {
  key: string
  resource?: SchedulerResource
  title: string
  instances: EventInstance[]
}
interface Group {
  name: string | null
  rows: Row[]
}

const collapsed = reactive<Record<string, boolean>>({})
const groupField = computed(() => resCfg.value.groupBy ?? 'group')

const groups = computed<Group[]>(() => {
  const byResource = new Map<string, EventInstance[]>()
  const unassigned: EventInstance[] = []
  for (const inst of props.instances) {
    const ids = getEventResourceIds(inst.event)
    if (!ids.length) unassigned.push(inst)
    for (const id of ids) {
      let list = byResource.get(id)
      if (!list) byResource.set(id, (list = []))
      list.push(inst)
    }
  }
  const map = new Map<string | null, Row[]>()
  for (const resource of ctx.visibleResources.value) {
    const raw =
      getPath(resource, groupField.value) ?? getPath(resource.extendedProps, groupField.value)
    const name = raw === undefined || raw === null || raw === '' ? null : String(raw)
    let rows = map.get(name)
    if (!rows) map.set(name, (rows = []))
    rows.push({
      key: resource.id,
      resource,
      title: resource.title,
      instances: byResource.get(resource.id) ?? [],
    })
  }
  const out: Group[] = [...map.entries()].map(([name, rows]) => ({ name, rows }))
  const mode = resCfg.value.unassigned
  // A single picked resource hides everything else.
  const all = ctx.visibleResources.value.length === ctx.resourceById.value.size
  if (mode !== 'never' && (unassigned.length || (mode === 'always' && all)))
    out.push({
      name: null,
      rows: [{ key: '__unassigned__', title: ctx.i18n.t('unassigned'), instances: unassigned }],
    })
  return out
})

const hasGroups = computed(() => groups.value.some((g) => g.name !== null))
const layouts = computed(() => {
  const map = new Map<string, ReturnType<typeof layoutTimelineRow>>()
  for (const group of groups.value)
    for (const row of group.rows) map.set(row.key, layoutTimelineRow(row.instances, axis.value))
  return map
})

const LANE = 30
const rowHeight = (row: Row) => Math.max(44, (layouts.value.get(row.key)?.lanes ?? 1) * LANE + 10)

function gapsFor(row: Row): Array<{ left: number; width: number }> {
  const source = row.resource?.businessHours ?? cfg.value.businessHours
  if (!source) return []
  const out: Array<{ left: number; width: number }> = []
  for (let i = 0; i < axis.value.days; i++) {
    const day = axis.value.startDay + i
    for (const [a, b] of nonBusinessGaps(
      businessIntervals(source, dowOf(day)),
      axis.value.minMinute,
      axis.value.maxMinute,
    )) {
      const left = axisPosition(axis.value, { day, minute: a }) / total.value
      const right = axisPosition(axis.value, { day, minute: b }) / total.value
      out.push({ left, width: right - left })
    }
  }
  return out
}

function selectionFor(row: Row) {
  const s = ctx.drag.selection
  if (!s || s.resourceId !== row.resource?.id) return null
  const a = axisPosition(axis.value, { day: s.startDay, minute: s.startMinute ?? 0 })
  const b = axisPosition(axis.value, { day: s.endDay, minute: s.endMinute ?? 0 })
  if (b <= a) return null
  return {
    insetInlineStart: `${(a / total.value) * 100}%`,
    width: `${((b - a) / total.value) * 100}%`,
  }
}

const now = computed(() => {
  const p = wallPointOf(ctx.engine.now.value, ctx.engine.zone.value)
  if (p.day < axis.value.startDay || p.day >= axis.value.startDay + axis.value.days) return null
  if (p.minute < axis.value.minMinute || p.minute >= axis.value.maxMinute) return null
  return `${(axisPosition(axis.value, p) / total.value) * 100}%`
})

/** Width of the part of the track that is over, when past bookings are refused. */
const pastWidth = computed(() => {
  if (!ctx.preventPast.value) return null
  const p = wallPointOf(ctx.engine.now.value, ctx.engine.zone.value)
  if (p.day < axis.value.startDay) return null
  if (p.day >= axis.value.startDay + axis.value.days) return '100%'
  const minute = Math.min(Math.max(p.minute, axis.value.minMinute), axis.value.maxMinute)
  return `${(axisPosition(axis.value, { day: p.day, minute }) / total.value) * 100}%`
})

function toggle(name: string) {
  collapsed[name] = !collapsed[name]
}
</script>

<template>
  <div class="vsch-tl" :style="{ '--vsch-tl-area': resCfg.areaWidth }">
    <div class="vsch-tl__scroll" data-vsch-scroll>
      <div
        class="vsch-tl__inner"
        :style="{ minWidth: `calc(${resCfg.areaWidth} + ${trackMinWidth})` }"
      >
        <div class="vsch-tl__head" role="row">
          <div class="vsch-tl__area-head" role="columnheader">
            {{ resCfg.areaHeaderText ?? ctx.i18n.t('resources') }}
          </div>
          <div class="vsch-tl__slots">
            <div
              v-for="slot in slots"
              :key="slot.key"
              class="vsch-tl__slot"
              :class="{ 'is-today': slot.isToday }"
              role="columnheader"
              :style="{ width: `${slot.width * 100}%` }"
            >
              <button
                v-if="!isDay && cfg.navLinks"
                type="button"
                class="vsch-tl__slot-link"
                data-vsch-no-drag
                @click="ctx.navigateToDay(slot.day)"
              >
                <span v-if="slot.sub" class="vsch-tl__slot-sub">{{ slot.sub }}</span>{{
                  slot.label
                }}
              </button>
              <template v-else>{{ slot.label }}</template>
            </div>
          </div>
        </div>

        <div v-if="!groups.length" class="vsch-tl__empty">{{ ctx.i18n.t('noResources') }}</div>

        <template v-for="group in groups" :key="group.name ?? '__none__'">
          <div v-if="hasGroups && group.name !== null" class="vsch-tl__group" role="row">
            <button
              type="button"
              class="vsch-tl__group-toggle"
              :aria-expanded="!collapsed[group.name]"
              @click="toggle(group.name)"
            >
              <span
                class="vsch-tl__chevron"
                :class="{ 'is-collapsed': collapsed[group.name] }"
                aria-hidden="true"
                >▾</span
              >
              {{ group.name }} <span class="vsch-tl__count">({{ group.rows.length }})</span>
            </button>
          </div>
          <template v-if="group.name === null || !collapsed[group.name]">
            <div
              v-for="row in group.rows"
              :key="row.key"
              class="vsch-tl__row"
              role="row"
              :style="{ height: `${rowHeight(row)}px` }"
            >
              <div
                class="vsch-tl__area"
                role="rowheader"
                :class="{ 'is-unavailable': row.resource?.available === false }"
              >
                <component
                  :is="ctx.slots.resourceLabel"
                  v-if="ctx.slots.resourceLabel && row.resource"
                  :resource="row.resource"
                  :event-count="row.instances.length"
                />
                <span v-else class="vsch-resource-label">
                  <template v-if="row.resource && resCfg.showAvatars">
                    <img
                      v-if="row.resource.avatar"
                      class="vsch-avatar"
                      :src="row.resource.avatar"
                      alt=""
                    />
                    <span
                      v-else
                      class="vsch-avatar vsch-avatar--initial"
                      :style="{ background: row.resource.color }"
                      aria-hidden="true"
                      >{{ row.title.charAt(0) }}</span
                    >
                  </template>
                  <span class="vsch-resource-label__text">
                    <span class="vsch-resource-label__title">{{ row.title }}</span>
                    <span
                      v-if="resCfg.notes && row.resource?.note"
                      class="vsch-resource-label__note"
                      >{{ row.resource.note }}</span
                    >
                  </span>
                  <span v-if="row.resource?.available === false" class="vsch-badge">{{
                    ctx.i18n.t('unavailable')
                  }}</span>
                </span>
                <SchedulerResourceHours
                  v-if="resCfg.showHours && row.resource"
                  :resource="row.resource"
                />
                <SchedulerResourceNote
                  v-if="resCfg.notes && row.resource"
                  :resource="row.resource"
                />
                <SchedulerResourceDelete
                  v-if="resCfg.bulkDelete && row.resource && ctx.can('delete')"
                  :resource="row.resource"
                />
              </div>
              <div
                class="vsch-tl__track"
                :class="{ 'is-unavailable': row.resource?.available === false }"
                data-vsch-hit="timeline"
                :data-resource="row.resource?.id"
                :data-start-day="axis.startDay"
                :data-days="axis.days"
                :data-min="axis.minMinute"
                :data-max="axis.maxMinute"
                :data-disabled="row.resource?.available === false ? 'true' : undefined"
                role="gridcell"
                :aria-label="row.title"
              >
                <div
                  v-for="slot in slots"
                  :key="slot.key"
                  class="vsch-tl__cell"
                  :class="{ 'is-today': slot.isToday }"
                  :style="{ width: `${slot.width * 100}%` }"
                  aria-hidden="true"
                />
                <div
                  v-for="(gap, gi) in gapsFor(row)"
                  :key="`g${gi}`"
                  class="vsch-tl__nonbusiness"
                  :style="{ insetInlineStart: `${gap.left * 100}%`, width: `${gap.width * 100}%` }"
                  aria-hidden="true"
                />
                <div
                  v-if="pastWidth"
                  class="vsch-past"
                  :style="{ insetInlineStart: 0, width: pastWidth, top: 0, bottom: 0 }"
                  aria-hidden="true"
                />
                <div
                  v-if="selectionFor(row)"
                  class="vsch-selection vsch-selection--x"
                  :style="selectionFor(row)!"
                  aria-hidden="true"
                />
                <EventChip
                  v-for="seg in layouts.get(row.key)?.segments ?? []"
                  :key="seg.key"
                  :instance="seg.instance"
                  layout="timeline"
                  :is-start="seg.isStart"
                  :is-end="seg.isEnd"
                  class="vsch-ev--positioned"
                  :style="{
                    insetInlineStart: `${seg.left * 100}%`,
                    width: `calc(${seg.width * 100}% - 2px)`,
                    top: `${seg.lane * LANE + 5}px`,
                    height: `${LANE - 4}px`,
                  }"
                />
                <div
                  v-if="now"
                  class="vsch-now vsch-now--x"
                  :style="{ insetInlineStart: now }"
                  aria-hidden="true"
                />
              </div>
            </div>
          </template>
        </template>
      </div>
    </div>
  </div>
</template>
