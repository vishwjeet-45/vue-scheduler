import { computed, reactive, ref, shallowRef, watch, type ComputedRef } from 'vue'
import type {
  SchedulerDateInput,
  SchedulerDateRange,
  SchedulerEvent,
  SchedulerViewInfo,
} from '../types/events'
import type { CalendarEngine, CalendarEngineState } from '../types/engine'
import type { SchedulerBuiltinView, SchedulerCalendarConfig } from '../types/scheduler'
import { dayToString, instantOf, startOfDayInstant, todayDay, type DayNumber } from './days'
import { createFormatters, type Formatters } from './format'
import { createNormalizer, parseDay, type EventInstance } from './normalize'
import { formatInstant } from './serialize'
import {
  computeViewRange,
  computeViewTitle,
  getViewDefinition,
  navigateAnchor,
  type RangeOptions,
  type ViewDefinition,
  type ViewRange,
} from './views'
import { createZone, type Zone } from './zone'

export interface EngineInputs {
  view: () => SchedulerBuiltinView
  timeZone: () => string | undefined
  locale: () => string
  firstDay: () => number
  calendar: () => SchedulerCalendarConfig
  monthNames: () => string[] | undefined
  dayNames: () => string[] | undefined
  initialDate?: SchedulerDateInput
}

/** Internal engine surface used by the scheduler's own components. */
export interface InternalCalendarEngine extends CalendarEngine {
  zone: ComputedRef<Zone>
  formatters: ComputedRef<Formatters>
  definition: ComputedRef<ViewDefinition>
  range: ComputedRef<ViewRange>
  /** Current time, refreshed every 30 s (drives "today" and the now indicator). */
  now: { readonly value: number }
  normalize(events: readonly SchedulerEvent[], from?: DayNumber, to?: DayNumber): EventInstance[]
  normalizer: ReturnType<typeof createNormalizer>
  rangeOptions: ComputedRef<RangeOptions>
  /** Sets the anchor directly (used by the mini calendar and nav links). */
  setAnchor(day: DayNumber): void
  /** Stop timers. */
  dispose(): void
}

/** Create the built-in calendar engine. Reactive: inputs are read through getters. */
export function createCalendarEngine(inputs: EngineInputs): InternalCalendarEngine {
  const zone = computed(() => createZone(inputs.timeZone()))
  const now = ref(Date.now())
  const timer =
    typeof window !== 'undefined' ? setInterval(() => (now.value = Date.now()), 30_000) : undefined

  const initialAnchor = () => {
    const day = inputs.initialDate !== undefined ? parseDay(inputs.initialDate, zone.value) : null
    return day ?? todayDay(zone.value)
  }
  const anchor = ref<DayNumber>(initialAnchor())
  const viewName = shallowRef<SchedulerBuiltinView>(inputs.view())
  watch(inputs.view, (v) => (viewName.value = v))

  const rangeOptions = computed<RangeOptions>(() => {
    const cal = inputs.calendar()
    return {
      firstDay: inputs.firstDay(),
      fixedWeekCount: cal.fixedWeekCount,
      customDays: cal.customRange.days,
      timelineDays: cal.timelineDays,
    }
  })
  const definition = computed(() => getViewDefinition(viewName.value, inputs.calendar()))
  const formatters = computed(() => {
    const cal = inputs.calendar()
    return createFormatters({
      locale: inputs.locale(),
      zone: zone.value,
      hour12: cal.hour12,
      timeFormat: cal.timeFormat,
      dayHeaderFormat: cal.dayHeaderFormat,
      titleFormat: cal.titleFormat,
      listDayFormat: cal.listDayFormat,
      monthNames: inputs.monthNames(),
      dayNames: inputs.dayNames(),
    })
  })

  const validDays = computed(() => {
    const valid = inputs.calendar().validRange
    return {
      start: valid?.start !== undefined ? parseDay(valid.start, zone.value) : null,
      end: valid?.end !== undefined ? parseDay(valid.end, zone.value) : null,
    }
  })
  const clampAnchor = (day: DayNumber) => {
    const { start, end } = validDays.value
    if (start !== null && day < start) return start
    if (end !== null && day >= end) return end - 1
    return day
  }

  const range = computed(() => computeViewRange(definition.value, anchor.value, rangeOptions.value))
  const today = computed(() => todayDay(zone.value, now.value))

  const state = reactive({}) as CalendarEngineState
  watch(
    [range, viewName, formatters, today, anchor],
    () => {
      Object.assign(state, {
        view: viewName.value,
        anchor: anchor.value,
        ...range.value,
        title: computeViewTitle(definition.value, range.value, formatters.value),
        today: today.value,
      })
    },
    { immediate: true },
  )

  const normalizer = createNormalizer()
  const toDay = (date: SchedulerDateInput) => parseDay(date, zone.value)
  const dayToDate = (day: DayNumber) => new Date(startOfDayInstant(day, zone.value))
  const rangeOf = (start: DayNumber, end: DayNumber): SchedulerDateRange => {
    const a = startOfDayInstant(start, zone.value)
    const b = startOfDayInstant(end, zone.value)
    return {
      start: new Date(a),
      end: new Date(b),
      startStr: formatInstant(a, zone.value, zone.value.name === 'UTC' ? 'utc' : 'offset'),
      endStr: formatInstant(b, zone.value, zone.value.name === 'UTC' ? 'utc' : 'offset'),
      startDate: dayToString(start),
      endDate: dayToString(end),
      timeZone: zone.value.name,
    }
  }

  const engine: InternalCalendarEngine = {
    state,
    get timeZone() {
      return zone.value.name
    },
    zone,
    formatters,
    definition,
    range,
    now,
    normalizer,
    rangeOptions,
    next() {
      anchor.value = clampAnchor(
        navigateAnchor(definition.value, anchor.value, 1, rangeOptions.value),
      )
    },
    prev() {
      anchor.value = clampAnchor(
        navigateAnchor(definition.value, anchor.value, -1, rangeOptions.value),
      )
    },
    today() {
      anchor.value = clampAnchor(todayDay(zone.value))
    },
    gotoDate(date) {
      const day = toDay(date)
      if (day === null) {
        console.warn('[vue-scheduler] gotoDate: invalid date', date)
        return
      }
      anchor.value = clampAnchor(day)
    },
    setAnchor(day) {
      anchor.value = clampAnchor(day)
    },
    changeView(view, date) {
      viewName.value = view
      if (date !== undefined) engine.gotoDate(date)
    },
    getDateRange: () => rangeOf(range.value.activeStart, range.value.activeEnd),
    getViewInfo(): SchedulerViewInfo {
      const r = range.value
      return {
        type: viewName.value,
        title: state.title,
        activeStart: dayToDate(r.activeStart),
        activeEnd: dayToDate(r.activeEnd),
        currentStart: dayToDate(r.currentStart),
        currentEnd: dayToDate(r.currentEnd),
      }
    },
    toDay,
    dayToDate,
    dayToString,
    formatPoint(day, minute, style = 'floating') {
      return formatInstant(instantOf({ day, minute }, zone.value), zone.value, style)
    },
    normalize(events, from = range.value.activeStart, to = range.value.activeEnd) {
      return normalizer.normalize(events, from, to, {
        zone: zone.value,
        defaultTimedMinutes: inputs.calendar().defaultEventDuration,
      })
    },
    isEventVisible(event) {
      return engine.normalize([event]).length > 0
    },
    dispose() {
      if (timer) clearInterval(timer)
    },
  }
  return engine
}
