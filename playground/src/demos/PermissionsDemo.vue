<script setup lang="ts">
import { reactive, ref } from 'vue'
import { Scheduler, type SchedulerAction, type SchedulerEvent } from '@vishwjeet/vue-scheduler'
import DemoShell from './DemoShell.vue'
import { makeEvents, statuses } from '../lib/data'

const events = ref<SchedulerEvent[]>(
  makeEvents().map((e, i) =>
    i % 3 === 0
      ? {
          ...e,
          title: `🔒 ${e.title}`,
          extendedProps: { ...e.extendedProps, canEdit: false, canDelete: false },
        }
      : e,
  ),
)
const permissions = reactive({
  create: true,
  update: true,
  delete: true,
  drag: true,
  resize: true,
  view: true,
})
const role = ref<'admin' | 'viewer' | 'own'>('admin')

/** Example resolver: viewers can only view; "own" users can only change pending events. */
function resolver(action: SchedulerAction, event?: SchedulerEvent): boolean | undefined {
  if (role.value === 'viewer') return action === 'view'
  if (role.value === 'own' && event && action !== 'view') return event.status === 'pending'
  return undefined
}
</script>

<template>
  <DemoShell
    title="Permissions"
    description="Global switches, a permission resolver and per-event flags (🔒 events have extendedProps.canEdit = false) combine. The UI hides actions that are not allowed — your backend must still authorise every request."
  >
    <template #controls>
      <label v-for="(_, key) in permissions" :key="key" class="chk"
        ><input v-model="permissions[key]" type="checkbox" /> {{ key }}</label
      >
      <label class="ctl"
        >Role
        <select v-model="role">
          <option value="admin">Admin</option>
          <option value="own">Pending-only editor</option>
          <option value="viewer">Viewer</option>
        </select>
      </label>
    </template>
    <Scheduler
      v-model:events="events"
      :statuses="statuses"
      :permissions="permissions"
      :permission-resolver="resolver"
    />
  </DemoShell>
</template>
