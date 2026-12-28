# Slots

All slot props are typed (`Scheduler*SlotProps` types are exported).

| Slot | Props | Replaces / adds |
| --- | --- | --- |
| `event` | `SchedulerEventSlotProps` | Content of every event in every view |
| `eventContent` | `SchedulerEventSlotProps` | Alias of `event` |
| `dateCell` | `SchedulerDateCellSlotProps` | Extra content inside month / day-grid cells |
| `dayHeader` | `SchedulerDayHeaderSlotProps` | Column header label |
| `resourceLabel` | `{ resource, eventCount }` | Resource name in resource columns and timeline rows |
| `header` | `SchedulerToolbarSlotProps` | Content above the toolbar |
| `toolbar` | `SchedulerToolbarSlotProps` | The entire toolbar |
| `toolbarStart` / `toolbarCenter` / `toolbarEnd` | `SchedulerToolbarSlotProps` | Extra content in a toolbar section |
| `toolbar-item-<name>` | `SchedulerToolbarSlotProps` | Custom item referenced in `toolbar.layout` |
| `sidebar` | `SchedulerToolbarSlotProps` | Content at the top of the sidebar |
| `sidebar-section-<name>` | `SchedulerToolbarSlotProps` | Custom section referenced in `sidebar.sections` |
| `eventDetails` | `SchedulerEventDetailsSlotProps` | Body of the details dialog |
| `eventActions` | `SchedulerEventActionsSlotProps` | Footer buttons of the details dialog |
| `eventForm` | `SchedulerEventFormSlotProps` | The whole create / edit form (rendered inside the built-in modal dialog) |
| `loading` | — | Loading overlay |
| `error` | `{ error: SchedulerApiError, retry }` | Error banner |
| `emptyState` | `{ view, range }` | Overlay when there are no events |

## Prop shapes

```ts
interface SchedulerEventSlotProps {
  event: SchedulerEvent
  timeText: string            // '' for all-day events or when times are hidden
  allDay: boolean
  start: Date
  end: Date
  isStart: boolean            // segment contains the real start (multi-day events are split)
  isEnd: boolean
  isMirror: boolean           // drag preview
  variant: 'block' | 'dot' | 'list'
  view: string
  statusLabel?: string
}

interface SchedulerDateCellSlotProps {
  date: Date; dateStr: string; dayNumber: string
  isToday: boolean; isOtherMonth: boolean; isWeekend: boolean
  events: SchedulerEvent[]
}

interface SchedulerDayHeaderSlotProps {
  date: Date; dateStr: string; label: string; weekday: string; isToday: boolean
  resource?: SchedulerResource
}

interface SchedulerToolbarSlotProps {
  title: string; view: SchedulerViewName; views: SchedulerViewName[]; range: SchedulerDateRange | null
  next(): void; prev(): void; today(): void
  changeView(view: SchedulerViewName): void; gotoDate(date: string): void
  openCreate(): void; search: string; setSearch(value: string): void
  toggleSidebar(): void; loading: boolean
}

interface SchedulerEventDetailsSlotProps {
  event: SchedulerEvent
  close(): void; edit(): void; remove(): void; duplicate(): void
  canEdit: boolean; canDelete: boolean; canDuplicate: boolean
}

interface SchedulerEventFormSlotProps {
  mode: 'create' | 'edit'
  draft: Partial<SchedulerEvent>
  errors: Record<string, string[]>   // client + server validation errors
  saving: boolean
  save(draft: Partial<SchedulerEvent>): void
  cancel(): void
}
```

## Examples

```vue
<Scheduler v-model:events="events">
  <template #event="{ event, timeText }">
    <div class="booking"><b>{{ event.title }}</b> <span>{{ timeText }}</span></div>
  </template>

  <template #dateCell="{ events }">
    <span v-if="events.length > 4" class="busy-badge">busy</span>
  </template>

  <template #dayHeader="{ weekday, dateStr, isToday }">
    <span :class="{ today: isToday }">{{ weekday }} {{ dateStr.slice(8) }}</span>
  </template>

  <template #toolbarEnd="{ openCreate }">
    <button @click="openCreate">Quick add</button>
  </template>

  <template #eventForm="{ mode, draft, errors, saving, save, cancel }">
    <MyBookingForm :mode="mode" :model="draft" :errors="errors" :busy="saving" @submit="save" @close="cancel" />
  </template>

  <template #emptyState>No bookings in this period</template>
  <template #error="{ error, retry }">{{ error.message }} <button @click="retry">Retry</button></template>
  <template #loading><MySpinner /></template>
</Scheduler>
```
