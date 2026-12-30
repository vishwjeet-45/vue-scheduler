# Events

## The event object

```ts
interface SchedulerEvent<TMeta = Record<string, unknown>> {
  id: string
  title: string
  start: string | Date | number
  end?: string | Date | number | null // exclusive; omitted → calendar.defaultEventDuration (timed) or 1 day (all-day)
  allDay?: boolean                    // inferred from date-only strings when omitted

  backgroundColor?: string
  textColor?: string
  borderColor?: string
  classNames?: string[]
  display?: 'auto' | 'block' | 'list-item' | 'background' | 'inverse-background' | 'none'

  status?: string
  category?: string
  categories?: string[]
  description?: string
  location?: string
  icon?: string
  url?: string

  resourceId?: string
  resourceIds?: string[]

  editable?: boolean           // false → no drag/resize/edit
  startEditable?: boolean      // false → no drag
  durationEditable?: boolean   // false → no resize
  overlap?: boolean            // false → nothing may overlap this event
  permissions?: Partial<Record<'view'|'create'|'update'|'delete'|'duplicate'|'drag'|'resize'|'select', boolean>>

  recurrence?: { daysOfWeek: number[]; startTime?: string; endTime?: string; startRecur?: string; endRecur?: string }
  extendedProps?: TMeta        // your own data — never dropped
}
```

Supported out of the box: single-day, multi-day, all-day, overnight, recurring, coloured, multi-category,
resource-assigned events, events without an end, and events with arbitrary metadata.

### Metadata is never lost

Drag, resize, form edits, status changes, resource assignment and server responses are all applied with a
merge that keeps every field you did not change, including nested `extendedProps`. Server records with unknown
top-level fields are normalised so those fields land in `extendedProps` (see
[API integration](api-integration.md)).

## Two state modes

### Controlled mode — your app owns the events

```vue
<Scheduler v-model:events="events" />
<!-- equivalent to -->
<Scheduler :events="events" @update:events="events = $event" />
```

Every change (drag, resize, form, delete, duplicate, API reconciliation) emits `update:events` with the next
array. The scheduler never mutates your array. Granular callbacks (`event-drop`, `event-update`, …) are emitted
as well, so you can persist changes however you like.

### Internal state mode — the scheduler owns the events

```vue
<Scheduler :default-events="initialEvents" @event-update="save" />
```

Use the [imperative API](api-reference.md#imperative-api) (`addEvent`, `updateEvent`, `removeEvent`,
`getEvents` …) to read or change state.

### Data-provider mode

Pass a `data-provider` and the scheduler loads events per visible range and persists changes — see
[API integration](api-integration.md). It combines with either mode above (`v-model:events` keeps your copy in
sync with what was loaded).

## CRUD

| Operation | UI | Imperative API | Callback |
| --- | --- | --- | --- |
| Create | drag-select / click (`interactions.createOn`) / toolbar **New** | `addEvent(draft)` / `openCreateDialog(defaults)` | `event-create` |
| View | click / Enter on a focused event | `openEventDetails(id)` | `event-click` |
| Update | details → Edit, double-click, drag, resize, status change | `updateEvent(patch)` / `updateEventStatus(id, s)` / `assignResource(id, r)` | `event-update`, `event-drop`, `event-resize` |
| Duplicate | details → Duplicate | `duplicateEvent(id)` | `event-create` (`source: 'duplicate'`) |
| Delete | details → Delete, Delete key on a focused event | `removeEvent(id)` | `event-delete` |

Set `interactions.builtInDialogs: false` to suppress all built-in dialogs and drive everything from callbacks.

## Recurring events

```ts
{
  id: 'gym', title: 'Gym', start: '2026-01-01',
  recurrence: { daysOfWeek: [1, 3, 5], startTime: '06:30', endTime: '07:30', startRecur: '2026-01-01', endRecur: '2026-06-30' },
}
```

- Occurrences are expanded per visible range and keyed `id@YYYY-MM-DD`.
- `endTime` earlier than `startTime` means the occurrence ends the next day.
- Without `startTime` occurrences are all-day.
- Add `'recurrence'` to `eventForm.fields` to let users set up a weekly repeat in the built-in form.
- Dragging/resizing a single occurrence is disabled (the series would change); edit the series through the form
  or your own UI.

## Dates and timezones

Accepted inputs: ISO strings, `Date` objects and epoch milliseconds.

| Input | Meaning |
| --- | --- |
| `'2026-12-21'` | All-day date |
| `'2026-12-21T09:00:00'` | **Floating** wall-clock time in the scheduler's `timezone` |
| `'2026-12-21T09:00:00Z'` / `'…+05:30'` | Absolute instant |
| `Date` / number | Absolute instant |

The `timezone` prop accepts `'local'` (default), `'UTC'` or any IANA name (`'Australia/Sydney'`). Conversion
uses the platform `Intl` API, so there is no extra dependency and DST rules are the browser's:

- Moving an event "one day later" keeps its wall-clock time across a DST change (09:00 stays 09:00).
- Times inside a spring-forward gap move forward; ambiguous fall-back times resolve to the first occurrence.

When the scheduler writes dates (drag, resize, form), **it keeps your format**: floating strings stay
floating, `Z` strings stay UTC, offset strings keep an offset, all-day dates stay `YYYY-MM-DD`
(with an exclusive `end`).

## Validation

Events are validated in development: missing `id`/`start`, invalid dates, `end` before `start` and duplicate
ids produce console warnings; invalid events are skipped rather than crashing the calendar. Utilities
`validateEvent`, `validateEventDraft` and `findDuplicateIds` are exported for your own forms.
