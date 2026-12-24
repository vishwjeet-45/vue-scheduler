# Examples

Copy-paste recipes. Every example assumes the styles are imported once:
`import '@vishwjeet/vue-scheduler/style.css'`. The [playground](../playground) contains 20 runnable demos.

## Minimal calendar

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Scheduler, type SchedulerEvent } from '@vishwjeet/vue-scheduler'
const events = ref<SchedulerEvent[]>([{ id: '1', title: 'Hello', start: new Date() }])
</script>
<template><Scheduler v-model:events="events" /></template>
```

## Month calendar with categories and a legend

```vue
<Scheduler
  v-model:events="events"
  :views="['month', 'listMonth']"
  default-view="month"
  :categories="[
    { value: 'meeting', label: 'Meeting', color: '#6941c6' },
    { value: 'visit', label: 'Client visit', color: '#dd2590' },
  ]"
  :config="{ eventStyle: { colorBy: 'category' }, sidebar: { show: true, sections: ['miniCalendar', 'legend'] }, calendar: { weekNumbers: true } }"
/>
```

## Read-only agenda

```vue
<Scheduler :events="events" :editable="false" :selectable="false" :permissions="{ create: false, delete: false }"
  :views="['listWeek', 'listMonth']" default-view="listWeek" :config="{ toolbar: { buttons: { create: false } } }" />
```

## Business week, 15-minute slots, 24-hour clock

```vue
<Scheduler
  :config="{
    views: ['week', 'day'],
    calendar: {
      weekends: false, firstDay: 1, slotDuration: '00:15:00', slotLabelInterval: '01:00',
      slotMinTime: '07:00:00', slotMaxTime: '19:00:00', hour12: false,
      businessHours: { daysOfWeek: [1, 2, 3, 4, 5], startTime: '08:30', endTime: '17:30' },
    },
  }"
/>
```

## Laravel / REST backend with Sanctum

```ts
import { createFetchClient, createRestDataProvider } from '@vishwjeet/vue-scheduler'

function xsrf() {
  return decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? '')
}

export const bookings = createRestDataProvider({
  client: createFetchClient({
    baseURL: import.meta.env.VITE_API_URL,
    credentials: 'include',
    headers: () => ({ 'X-XSRF-TOKEN': xsrf(), Accept: 'application/json' }),
  }),
  endpoints: { events: '/api/bookings', event: '/api/bookings/:id', eventStatus: '/api/bookings/:id/status' },
  updateMethod: 'PATCH',
  paramNames: { pageSize: 'per_page' },
  filterParamNames: { status: 'filter[status]' },
})
```

```vue
<Scheduler :data-provider="bookings" :config="{ api: { pagination: { pageSize: 100 } } }" @error="onError" />
```

`422` responses (`{ message, errors: { field: [...] } }`) are shown in the form next to the fields.

## Axios with interceptors

```ts
import axios from 'axios'
import { createAxiosClient, createRestDataProvider } from '@vishwjeet/vue-scheduler'

const http = axios.create({ baseURL: '/api' })
http.interceptors.request.use((cfg) => { cfg.headers.Authorization = `Bearer ${auth.token}`; return cfg })
export const provider = createRestDataProvider({ client: createAxiosClient(http) })
```

## Custom GraphQL provider

```ts
const provider: SchedulerDataProvider = {
  fetchEvents: ({ range }, { signal }) =>
    client.query({ query: EVENTS, variables: { from: range.startStr, to: range.endStr }, context: { fetchOptions: { signal } } })
      .then((r) => r.data.events),
  updateEvent: (id, event) => client.mutate({ mutation: UPDATE, variables: { id, input: event } }).then((r) => r.data.updateEvent),
}
```

## Worker roster

```vue
<Scheduler
  v-model:events="shifts"
  :resources="workers"
  :views="['resourceDay', 'resourceWeek', 'timelineWeek']"
  default-view="timelineWeek"
  :config="{ interactions: { preventOverlap: true }, eventStyle: { colorBy: 'resource' }, sidebar: { show: true, sections: ['resources'] } }"
  @event-drop="({ event, newResourceId }) => newResourceId && notifyWorker(newResourceId, event)"
/>
```

## Custom event card

```vue
<Scheduler v-model:events="events">
  <template #event="{ event, timeText, variant }">
    <div v-if="variant === 'block'" class="card">
      <img v-if="event.extendedProps?.avatar" :src="event.extendedProps.avatar" alt="" />
      <div><b>{{ event.title }}</b><br /><small>{{ timeText }}</small></div>
    </div>
    <span v-else>{{ event.title }}</span>
  </template>
</Scheduler>
```

## Your own dialogs

```vue
<Scheduler
  ref="scheduler"
  v-model:events="events"
  :config="{ interactions: { builtInDialogs: false } }"
  @event-click="({ event }) => drawer.open(event)"
  @date-select="(sel) => createDrawer.open({ start: sel.startStr, end: sel.endStr })"
/>
```

## Filters

```ts
const filters: SchedulerFilterDefinition[] = [
  { key: 'status', label: 'Status', type: 'checkbox', options: statuses },
  { key: 'resourceId', label: 'Worker', type: 'select', options: workers.map((w) => ({ label: w.title, value: w.id })) },
  { key: 'priority', field: 'extendedProps.priority', label: 'Priority', type: 'select', options: [{ label: 'High', value: 'high' }] },
  { key: 'when', label: 'Dates', type: 'daterange' },
  { key: 'late', label: 'Overdue only', type: 'toggle', match: (e, on) => !on || isOverdue(e) },
  { key: 'region', label: 'Region', type: 'select', serverSide: true, options: regions }, // sent to fetchEvents
]
```

## Dark mode following the OS

```vue
<Scheduler theme="system" />
```

## Hindi, Sydney time

```vue
<Scheduler locale="hi" timezone="Australia/Sydney" />
```

## Drive it from outside

```ts
const { scheduler, gotoDate, changeView, addEvent, setSearch } = useScheduler()
gotoDate('2027-01-01'); changeView('timelineMonth'); setSearch('audit')
await addEvent({ title: 'From code', start: '2027-01-02T10:00:00', resourceId: 'w1' })
```
