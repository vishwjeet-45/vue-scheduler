<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, registerLocale, type SchedulerEvent } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import { makeEvents, statuses } from '../lib/data'

// Registering a custom locale (Arabic, right-to-left) at runtime.
registerLocale({
  code: 'ar',
  intlLocale: 'ar-EG',
  direction: 'rtl',
  firstDay: 6,
  messages: {
    today: 'اليوم',
    previous: 'السابق',
    next: 'التالي',
    search: 'بحث',
    searchPlaceholder: 'ابحث عن حدث…',
    createEvent: 'حدث جديد',
    allDay: 'طوال اليوم',
    views: 'العروض',
    moreEvents: '+{count} المزيد',
    noEvents: 'لا توجد أحداث',
    viewNames: { month: 'شهر', week: 'أسبوع', day: 'يوم', listWeek: 'قائمة' },
  },
})

const events = ref<SchedulerEvent[]>(makeEvents())
const locale = ref('en-au')
const timezone = ref('local')
const custom = ref(false)
const zones = [
  'local',
  'UTC',
  'Australia/Sydney',
  'Asia/Kolkata',
  'America/New_York',
  'Europe/London',
]
</script>

<template>
  <DemoShell
    title="Localization & timezones"
    description="Built-in English, Australian English and Hindi; custom locales via registerLocale (Arabic + RTL shown). Every label can be overridden. Timezones use the platform's Intl database (DST-safe) with no extra dependency."
  >
    <template #controls>
      <label class="ctl"
        >Locale
        <select v-model="locale">
          <option value="en">English (US)</option>
          <option value="en-au">English (Australia)</option>
          <option value="hi">हिन्दी</option>
          <option value="ar">العربية (RTL)</option>
        </select>
      </label>
      <label class="ctl"
        >Timezone
        <select v-model="timezone">
          <option v-for="z in zones" :key="z">{{ z }}</option>
        </select>
      </label>
      <label class="chk"
        ><input v-model="custom" type="checkbox" /> Custom month/day names & labels</label
      >
    </template>
    <Scheduler
      v-model:events="events"
      :statuses="statuses"
      :locale="locale"
      :timezone="timezone"
      :views="['month', 'week', 'day', 'listWeek']"
      :config="{ sidebar: { show: true, sections: ['miniCalendar', 'legend'] } }"
      :messages="
        custom
          ? {
              today: 'Now!',
              monthNames: [
                'Jan.',
                'Feb.',
                'Mar.',
                'Apr.',
                'May',
                'Jun.',
                'Jul.',
                'Aug.',
                'Sep.',
                'Oct.',
                'Nov.',
                'Dec.',
              ],
              dayNames: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) =>
                d.toUpperCase(),
              ),
            }
          : undefined
      "
    />
  </DemoShell>
</template>
