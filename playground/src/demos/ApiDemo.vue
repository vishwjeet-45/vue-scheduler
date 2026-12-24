<script setup lang="ts">
import { ref } from 'vue'
import {
  Scheduler,
  createFetchClient,
  createRestDataProvider,
  useScheduler,
  type SchedulerFilterDefinition,
} from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import EventLog from './EventLog.vue'
import { makeEvents, statuses, workers } from '../lib/data'
import { createMockServer } from '../lib/mockServer'
import { useLog } from '../lib/useLog'

// A fake backend behind a fetch-compatible function. In a real app you would
// omit `fetch` and point `baseURL` at your API.
const server = createMockServer({ events: makeEvents(), resources: workers })
const token = ref('demo-token-123')

const client = createFetchClient({
  baseURL: '/api',
  fetch: server.fetch,
  // Evaluated per request: tokens can rotate without recreating the client.
  headers: () =>
    token.value ? { Authorization: `Bearer ${token.value}` } : ({} as Record<string, string>),
})

const provider = createRestDataProvider({
  client,
  endpoints: {
    events: '/events',
    event: '/events/:id',
    assignResource: '/events/:id/assign',
    eventStatus: '/events/:id/status',
    resources: '/resources',
  },
  updateMethod: 'PATCH',
  paramNames: { pageSize: 'per_page', timeZone: false },
})

const filters: SchedulerFilterDefinition[] = [
  {
    key: 'status',
    label: 'Status (server-side)',
    type: 'multiselect',
    serverSide: true,
    options: statuses.map((s) => ({ label: s.label, value: s.value, color: s.color })),
  },
]

const { scheduler, refetchEvents, assignResource, updateEventStatus, getEvents } = useScheduler()
const { entries, log } = useLog()
// `scheduler` is bound through ref="scheduler" in the template.
defineExpose({ scheduler })
const status = ref('idle')
const paginate = ref(true)

async function assignFirst() {
  const first = getEvents()?.find((e) => !e.recurrence)
  if (first)
    log(
      'assignResource()',
      `${first.title} → w2 = ${(await assignResource(first.id, 'w2'))?.resourceId ?? 'failed'}`,
    )
}
async function confirmFirstPending() {
  const pending = getEvents()?.find((e) => e.status === 'pending')
  if (pending)
    log(
      'updateEventStatus()',
      `${pending.title} → ${(await updateEventStatus(pending.id, 'confirmed'))?.status ?? 'failed'}`,
    )
}
</script>

<template>
  <DemoShell
    title="API integration"
    description="createRestDataProvider + createFetchClient against a simulated REST API: range-based loading, pagination, server-side filters & search, auth headers, retry with backoff, request cancellation, optimistic updates with rollback and 422 validation errors (type “invalid” in a title)."
  >
    <template #controls>
      <label class="ctl"
        >Latency
        <input v-model.number="server.options.latency" type="range" min="0" max="2000" step="50" />
        {{ server.options.latency }}ms</label
      >
      <label class="ctl"
        >Failure rate
        <select v-model.number="server.options.failRate">
          <option :value="0">0%</option>
          <option :value="0.3">30%</option>
          <option :value="1">100%</option>
        </select>
      </label>
      <label class="chk"
        ><input v-model="server.options.validation" type="checkbox" /> Validation errors</label
      >
      <label class="chk"><input v-model="paginate" type="checkbox" /> Paginate (10/page)</label>
      <label class="ctl"
        >Token <input v-model="token" type="text" placeholder="(empty → 401)"
      /></label>
      <button class="btn" @click="refetchEvents()">Refetch</button>
      <button class="btn" @click="assignFirst">assignResource()</button>
      <button class="btn" @click="confirmFirstPending">updateEventStatus()</button>
      <span class="pill">status: {{ status }}</span>
    </template>
    <Scheduler
      ref="scheduler"
      :key="String(paginate)"
      :data-provider="provider"
      :filters="filters"
      :statuses="statuses"
      :config="{
        sidebar: { show: true },
        api: {
          optimistic: true,
          retry: { attempts: 2, delay: 300 },
          serverSearch: true,
          pagination: paginate ? { pageSize: 10 } : undefined,
        },
        calendar: { slotMinTime: '06:00:00' },
      }"
      @loading="status = $event ? 'loading' : 'idle'"
      @error="
        log(
          `error · ${$event.operation}`,
          `${$event.error.kind} ${$event.error.status ?? ''}: ${$event.error.message}`,
        )
      "
      @api-success="
        log(
          `ok · ${$event.operation}`,
          Array.isArray($event.result) ? `${$event.result.length} records` : '',
        )
      "
      @event-create="log('event-create', $event.event.id)"
    />
    <template #aside>
      <div class="panel">
        <h3>HTTP log</h3>
        <ul
          class="http"
          style="margin: 0; padding: 0; list-style: none; max-height: 260px; overflow: auto"
        >
          <li v-for="r in server.log" :key="r.id">
            <span>{{ r.method }}</span>
            <span
              style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap"
              :title="r.url"
              >{{ r.url }}</span
            >
            <span :class="r.status < 400 ? 'ok' : 'bad'">{{ r.status }}</span>
            <span>{{ r.ms }}ms</span>
          </li>
        </ul>
      </div>
      <EventLog :entries="entries" />
    </template>
  </DemoShell>
</template>
