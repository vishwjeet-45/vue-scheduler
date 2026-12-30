# Callbacks (emitted events)

Listen with `@event-name`. Payloads are plain package types — no internal engine objects. All types are exported.

| Event | Payload | When |
| --- | --- | --- |
| `update:events` | `SchedulerEvent[]` | Any change to events (for `v-model:events`) |
| `update:resources` | `SchedulerResource[]` | Any change to resources (for `v-model:resources`) |
| `update:view` | `SchedulerViewName` | View changed (for `v-model:view`) |
| `date-click` | `SchedulerDateClickPayload` | Click on an empty day / slot |
| `date-select` | `SchedulerDateSelectPayload` | Range selected by dragging over empty slots |
| `event-click` | `SchedulerEventClickPayload` | Event clicked or activated with Enter/Space |
| `event-dblclick` | `SchedulerEventClickPayload` | Event double-clicked |
| `event-create` | `SchedulerEventCreatePayload` | Event created (form, select, external drop, duplicate, API) |
| `event-update` | `SchedulerEventChangePayload` | Any update (form, drag, resize, status, assignment, API) |
| `event-drop` | `SchedulerEventChangePayload` | Event moved by drag & drop (also emits `event-update`) |
| `event-resize` | `SchedulerEventChangePayload` | Event resized (also emits `event-update`) |
| `event-delete` | `SchedulerEventDeletePayload` | Event deleted |
| `events-delete` | `SchedulerEventsDeletePayload` | All events of a resource deleted; `event-delete` / `event-update` are emitted per event as well |
| `week-copy` / `events-import` | `SchedulerEventsCreatePayload` (`{ events, skipped }`) | A week was copied / a file imported; `event-create` is emitted per event as well |
| `hours-exceeded` | `SchedulerHoursExceededPayload` (`{ resource, hours, limit, weekStart }`) | A change put a resource over its weekly hours |
| `event-receive` | `SchedulerEventCreatePayload` | External element dropped onto the calendar |
| `view-change` | `SchedulerViewChangePayload` | View changed |
| `dates-change` | `SchedulerDatesChangePayload` | Visible range changed (navigation, view, timezone) |
| `resource-change` | `SchedulerResourceChangePayload` | Resource selection changed |
| `resource-note-change` | `SchedulerResourceNoteChangePayload` (`{ resource, note, oldNote }`) | A row note was written or cleared (`resources.notes`) |
| `filter-change` | `SchedulerFilterChangePayload` | Filters, search or resource selection changed |
| `loading` | `boolean` | Data-provider loading started / finished |
| `error` | `{ error: SchedulerApiError, operation: string }` | Any provider operation failed |
| `api-success` | `{ operation, result }` | Any provider operation succeeded |
| `config-issues` | `SchedulerConfigIssue[]` | Invalid configuration detected |

Prefer callback props? Vue compiles listeners to `on*` props, so in render functions / JSX use
`onDateClick`, `onEventClick`, `onEventCreate`, `onEventUpdate`, `onEventDelete`, `onEventDrop`,
`onEventResize`, `onDateSelect`, `onViewChange`, `onDatesChange`, `onResourceChange`, `onFilterChange`,
`onLoading`, `onError`:

```ts
h(Scheduler, { events, onEventDrop: ({ event }) => save(event), onError: ({ error }) => toast(error.message) })
```

## Payloads

```ts
interface SchedulerViewInfo {
  type: string; title: string
  activeStart: Date; activeEnd: Date     // rendered range incl. padding days
  currentStart: Date; currentEnd: Date   // navigational period
}

interface SchedulerDateClickPayload {
  date: Date; dateStr: string; allDay: boolean
  resource?: SchedulerResource; view: SchedulerViewInfo; jsEvent: MouseEvent
}

interface SchedulerDateSelectPayload {
  start: Date; end: Date; startStr: string; endStr: string; allDay: boolean
  resource?: SchedulerResource; view: SchedulerViewInfo
}

interface SchedulerEventClickPayload { event: SchedulerEvent; jsEvent: MouseEvent | KeyboardEvent; view: SchedulerViewInfo }

interface SchedulerEventChangePayload {
  event: SchedulerEvent        // new version (metadata preserved)
  oldEvent: SchedulerEvent     // previous version
  source: 'drag' | 'resize' | 'form' | 'api' | 'status' | 'assign' | 'external' | 'duplicate'
  delta?: { days: number; minutes: number }     // drag / resize
  oldResourceId?: string; newResourceId?: string // moved between resources
}

interface SchedulerEventCreatePayload { event: SchedulerEvent; source: SchedulerChangeSource }
interface SchedulerEventDeletePayload { event: SchedulerEvent }
interface SchedulerViewChangePayload { view: SchedulerViewInfo; previousView?: string }
interface SchedulerDatesChangePayload { range: SchedulerDateRange; view: SchedulerViewInfo }
interface SchedulerResourceChangePayload { selectedIds: string[]; resources: SchedulerResource[] }
interface SchedulerFilterChangePayload { filters: SchedulerFilterState; search: string; resourceIds: string[] }

interface SchedulerDateRange {
  start: Date; end: Date              // exclusive end
  startStr: string; endStr: string    // ISO with the calendar timezone offset
  startDate: string; endDate: string  // YYYY-MM-DD
  timeZone: string
}
```

## Persisting changes without a data provider

```vue
<Scheduler
  v-model:events="events"
  @event-create="({ event }) => api.post('/events', event)"
  @event-update="({ event }) => api.put(`/events/${event.id}`, event)"
  @event-delete="({ event }) => api.delete(`/events/${event.id}`)"
/>
```

With a data provider you get optimistic updates, rollback and validation errors for free — see
[API integration](api-integration.md).

## Escape hatch

`getEngine()` (component ref / `useScheduler`) returns the internal calendar engine: reactive navigation state
(`state.view`, `state.anchor`, `state.title`, ranges), date maths and navigation methods. It is stable but
lower-level than the rest of the API.
