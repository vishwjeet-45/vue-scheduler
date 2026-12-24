<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  Scheduler,
  type SchedulerBuiltinToolbarItem,
  type SchedulerConfig,
  type SchedulerEvent,
  type SchedulerThemeConfig,
  type SchedulerViewName,
} from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import EventLog from './EventLog.vue'
import { categories, makeEvents, statuses, workers } from '../lib/data'
import { useLog } from '../lib/useLog'

const events = ref<SchedulerEvent[]>(makeEvents())
const { entries, log } = useLog()

const ALL_VIEWS: SchedulerViewName[] = [
  'month',
  'week',
  'day',
  'listWeek',
  'listMonth',
  'year',
  'customRange',
  'dayGridWeek',
  'timelineWeek',
  'resourceDay',
]
const BUTTONS: SchedulerBuiltinToolbarItem[] = [
  'sidebarToggle',
  'prev',
  'next',
  'today',
  'datePicker',
  'search',
  'viewSwitcher',
  'create',
]

const s = reactive({
  mode: 'light' as 'light' | 'dark' | 'system',
  primary: '#3554d1',
  radius: 6,
  fontSize: 12,
  views: ['month', 'week', 'day', 'listWeek'] as SchedulerViewName[],
  defaultView: 'week' as SchedulerViewName,
  toolbar: true,
  buttons: Object.fromEntries(BUTTONS.map((b) => [b, true])) as Record<
    SchedulerBuiltinToolbarItem,
    boolean
  >,
  switcher: 'auto' as 'auto' | 'buttons' | 'select',
  sidebar: true,
  sidebarPosition: 'left' as 'left' | 'right',
  colorBy: 'status' as 'event' | 'status' | 'category' | 'resource',
  badges: true,
  description: true,
  firstDay: 1,
  weekends: true,
  businessHours: true,
  nowIndicator: true,
  weekNumbers: false,
  slotDuration: '00:30:00',
  slotMinTime: '06:00:00',
  slotMaxTime: '22:00:00',
  hour12: 'locale' as 'locale' | '12' | '24',
  dayMaxEvents: 3,
  height: 700,
  drag: true,
  resize: true,
  select: true,
  create: true,
  edit: true,
  del: true,
  eventClickAction: 'details' as 'details' | 'edit' | 'none',
})

const theme = computed<SchedulerThemeConfig>(() => ({
  mode: s.mode,
  primary: s.primary,
  eventRadius: `${s.radius}px`,
  eventFontSize: `${s.fontSize}px`,
}))
const config = computed<SchedulerConfig>(() => ({
  views: s.views.length ? s.views : ['week'],
  defaultView: s.defaultView,
  toolbar: { show: s.toolbar, buttons: { ...s.buttons }, viewSwitcher: s.switcher },
  sidebar: { show: s.sidebar, position: s.sidebarPosition },
  eventStyle: { colorBy: s.colorBy, showStatusBadge: s.badges, showDescription: s.description },
  calendar: {
    firstDay: s.firstDay,
    weekends: s.weekends,
    businessHours: s.businessHours,
    nowIndicator: s.nowIndicator,
    weekNumbers: s.weekNumbers,
    slotDuration: s.slotDuration,
    slotMinTime: s.slotMinTime,
    slotMaxTime: s.slotMaxTime,
    scrollTime: '08:00:00',
    hour12: s.hour12 === 'locale' ? undefined : s.hour12 === '12',
    dayMaxEvents: s.dayMaxEvents,
    height: s.height,
  },
  interactions: {
    dragAndDrop: s.drag,
    resize: s.resize,
    selectRange: s.select,
    create: s.create,
    edit: s.edit,
    delete: s.del,
    eventClickAction: s.eventClickAction,
  },
}))
</script>

<template>
  <DemoShell
    title="Basic calendar & live configuration"
    description="Every option below maps to a documented config key. Changes apply instantly — the scheduler re-renders without remounting or rebuilding."
  >
    <Scheduler
      v-model:events="events"
      :config="config"
      :theme="theme"
      :statuses="statuses"
      :categories="categories"
      :resources="workers"
      @event-create="log('event-create', $event.event.title)"
      @event-update="log('event-update', `${$event.event.title} (${$event.source})`)"
      @event-delete="log('event-delete', $event.event.title)"
      @event-click="log('event-click', $event.event.title)"
      @date-select="log('date-select', `${$event.startStr} → ${$event.endStr}`)"
      @view-change="log('view-change', $event.view.type)"
      @dates-change="log('dates-change', `${$event.range.startDate} → ${$event.range.endDate}`)"
    />
    <template #aside>
      <div class="panel">
        <h3>Theme</h3>
        <label class="field"
          ><span>Mode</span>
          <select v-model="s.mode">
            <option>light</option>
            <option>dark</option>
            <option>system</option>
          </select>
        </label>
        <label class="field"
          ><span>Primary colour</span><input v-model="s.primary" type="color"
        /></label>
        <label class="field"
          ><span>Event radius: {{ s.radius }}px</span
          ><input v-model.number="s.radius" type="range" min="0" max="14"
        /></label>
        <label class="field"
          ><span>Event font: {{ s.fontSize }}px</span
          ><input v-model.number="s.fontSize" type="range" min="10" max="16"
        /></label>
      </div>
      <div class="panel">
        <h3>Views</h3>
        <div class="row">
          <label v-for="v in ALL_VIEWS" :key="v" class="chk"
            ><input v-model="s.views" type="checkbox" :value="v" />{{ v }}</label
          >
        </div>
        <label class="field" style="margin-top: 10px"
          ><span>Default view</span>
          <select v-model="s.defaultView">
            <option v-for="v in s.views" :key="v">{{ v }}</option>
          </select>
        </label>
      </div>
      <div class="panel">
        <h3>Toolbar & sidebar</h3>
        <label class="chk"><input v-model="s.toolbar" type="checkbox" /> Show toolbar</label>
        <div class="row" style="margin: 8px 0">
          <label v-for="b in BUTTONS" :key="b" class="chk"
            ><input v-model="s.buttons[b]" type="checkbox" />{{ b }}</label
          >
        </div>
        <label class="field"
          ><span>View switcher</span>
          <select v-model="s.switcher">
            <option>auto</option>
            <option>buttons</option>
            <option>select</option>
          </select>
        </label>
        <label class="chk"><input v-model="s.sidebar" type="checkbox" /> Sidebar</label>
        <label class="field" style="margin-top: 8px"
          ><span>Sidebar position</span>
          <select v-model="s.sidebarPosition">
            <option>left</option>
            <option>right</option>
          </select>
        </label>
      </div>
      <div class="panel">
        <h3>Events</h3>
        <label class="field"
          ><span>Colour by</span>
          <select v-model="s.colorBy">
            <option>status</option>
            <option>category</option>
            <option>resource</option>
            <option>event</option>
          </select>
        </label>
        <label class="chk"><input v-model="s.badges" type="checkbox" /> Status badges</label>
        <label class="chk"><input v-model="s.description" type="checkbox" /> Descriptions</label>
      </div>
      <div class="panel">
        <h3>Calendar</h3>
        <label class="field"
          ><span>First day of week</span>
          <select v-model.number="s.firstDay">
            <option :value="0">Sunday</option>
            <option :value="1">Monday</option>
            <option :value="6">Saturday</option>
          </select>
        </label>
        <div class="row">
          <label class="chk"><input v-model="s.weekends" type="checkbox" /> Weekends</label>
          <label class="chk"
            ><input v-model="s.businessHours" type="checkbox" /> Business hours</label
          >
          <label class="chk"><input v-model="s.nowIndicator" type="checkbox" /> Now line</label>
          <label class="chk"><input v-model="s.weekNumbers" type="checkbox" /> Week numbers</label>
        </div>
        <label class="field" style="margin-top: 8px"
          ><span>Slot duration</span>
          <select v-model="s.slotDuration">
            <option>00:15:00</option>
            <option>00:30:00</option>
            <option>01:00:00</option>
          </select>
        </label>
        <label class="field"
          ><span>Visible hours</span>
          <span class="row">
            <select v-model="s.slotMinTime">
              <option>00:00:00</option>
              <option>06:00:00</option>
              <option>08:00:00</option>
            </select>
            <select v-model="s.slotMaxTime">
              <option>18:00:00</option>
              <option>22:00:00</option>
              <option>24:00:00</option>
            </select>
          </span>
        </label>
        <label class="field"
          ><span>Clock</span>
          <select v-model="s.hour12">
            <option value="locale">Locale default</option>
            <option value="12">12-hour</option>
            <option value="24">24-hour</option>
          </select>
        </label>
        <label class="field"
          ><span>Max event rows per day: {{ s.dayMaxEvents }}</span
          ><input v-model.number="s.dayMaxEvents" type="range" min="1" max="6"
        /></label>
        <label class="field"
          ><span>Height: {{ s.height }}px</span
          ><input v-model.number="s.height" type="range" min="420" max="1000" step="20"
        /></label>
      </div>
      <div class="panel">
        <h3>Interactions</h3>
        <div class="row">
          <label class="chk"><input v-model="s.drag" type="checkbox" /> Drag</label>
          <label class="chk"><input v-model="s.resize" type="checkbox" /> Resize</label>
          <label class="chk"><input v-model="s.select" type="checkbox" /> Select</label>
          <label class="chk"><input v-model="s.create" type="checkbox" /> Create</label>
          <label class="chk"><input v-model="s.edit" type="checkbox" /> Edit</label>
          <label class="chk"><input v-model="s.del" type="checkbox" /> Delete</label>
        </div>
        <label class="field" style="margin-top: 8px"
          ><span>On event click</span>
          <select v-model="s.eventClickAction">
            <option>details</option>
            <option>edit</option>
            <option>none</option>
          </select>
        </label>
      </div>
      <EventLog :entries="entries" />
    </template>
  </DemoShell>
</template>
