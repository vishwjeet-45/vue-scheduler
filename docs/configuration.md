# Configuration

Configuration is passed through the `config` prop (and a few convenience props). Every key is optional and
deep-merged with the defaults below, then with global defaults from `app.use(VueScheduler, { defaults })`.
Arrays replace (they are not merged). The configuration is reactive: changing it re-renders without remounting.

```vue
<Scheduler :config="config" />
```

```ts
import type { SchedulerConfig } from '@vishwjeet/vue-scheduler'

const config: SchedulerConfig = {
  views: ['month', 'week', 'day', 'listWeek'],
  defaultView: 'week',
  calendar: { firstDay: 1, slotMinTime: '07:00:00', businessHours: true },
  interactions: { preventOverlap: true },
}
```

Invalid values never throw: they are reported with `console.warn` and the `config-issues` event.

## Views

| Name | Layout | Notes |
| --- | --- | --- |
| `month` | Month grid | alias `dayGridMonth` |
| `week` | Time grid, 7 days | alias `timeGridWeek` |
| `day` | Time grid, 1 day | alias `timeGridDay` |
| `dayGridWeek` / `dayGridDay` | Day grid (no times) | |
| `listDay` / `listWeek` / `listMonth` / `listYear` | Agenda list | |
| `year` | 12 mini months | alias `multiMonthYear` |
| `customRange` | `calendar.customRange.type` (`timeGrid` / `dayGrid` / `list`) for `customRange.days` days | |
| `timelineDay` / `timelineWeek` / `timelineMonth` | Horizontal timeline, one row per resource | aliases `resourceTimeline*` |
| `timelineCustom` | Timeline for `calendar.timelineDays` days | alias `resourceTimelineCustom` |
| `resourceDay` / `resourceWeek` | Time grid with one column per resource (per day) | aliases `resourceTimeGridDay/Week` |

`views` controls which views appear in the view switcher; `defaultView` the initial one. `v-model:view`
makes the current view controlled.

## `toolbar`

| Key | Default | Description |
| --- | --- | --- |
| `show` | `true` | Show the toolbar |
| `layout` | `{ start: ['sidebarToggle','prev','next','today','title'], center: [], end: ['search','datePicker','viewSwitcher','create'] }` | Item order and position. Built-in items: `prev`, `next`, `today`, `title`, `datePicker`, `search`, `filters`, `viewSwitcher`, `create`, `sidebarToggle`, `refresh`, `resourceSelect` (dropdown showing all resources or one; hidden when there are no resources), `copyWeek`, `import`, `export` (see [Import, export and print](events.md#import-export-and-print)). Any other name renders the `toolbar-item-<name>` slot. |
| `buttons` | `{}` | Visibility switches, e.g. `{ today: false, search: false }` |
| `labels` | `{}` | Label overrides, e.g. `{ today: 'Now', create: 'Book' }` |
| `icons` | `{}` | Icon overrides for `prev`, `next`, `today`, `search`, `filters`, `create`, `sidebarToggle`, `refresh`, `copyWeek`, `import`, `export` — text/emoji or a Vue component |
| `title` | — | Static title or `({ view, range, defaultTitle }) => string` |
| `viewSwitcher` | `'auto'` | `'buttons'`, `'select'` or `'auto'` (select on mobile) |

## `sidebar`

| Key | Default | Description |
| --- | --- | --- |
| `show` | `false` | Enable the sidebar |
| `position` | `'left'` | `'left'` / `'right'` |
| `width` | `'272px'` | CSS width |
| `collapsible` | `true` | Allow toggling with the `sidebarToggle` toolbar item |
| `collapsed` | `false` | Initial state |
| `sections` | `['miniCalendar','filters','resources','legend']` | Order of sections. Other names render the `sidebar-section-<name>` slot |

## `calendar`

| Key | Default | Description |
| --- | --- | --- |
| `firstDay` | locale (`en`: 0, `en-au`: 1, `hi`: 0) | First day of week, 0 = Sunday |
| `weekends` | `true` | Show Saturday/Sunday |
| `businessHours` | `false` | `true` (Mon–Fri 09–17), one `{ daysOfWeek, startTime, endTime }` or an array |
| `slotDuration` | `'00:30:00'` | Time-grid slot size |
| `slotLabelInterval` | slot duration | Label interval, e.g. `'01:00'` |
| `snapDuration` | slot duration | Drag / select snapping |
| `slotMinTime` / `slotMaxTime` | `'00:00:00'` / `'24:00:00'` | Visible hours |
| `scrollTime` | `'08:00:00'` | Initial scroll position |
| `slotHeight` | `28` | Pixel height of one slot |
| `weekNumbers` | `false` | ISO week numbers |
| `allDaySlot` | `true` | All-day row in time grids |
| `nowIndicator` | `true` | Current-time line |
| `dayMaxEvents` | `3` | Rows per month cell before `+N more`; `false` = unlimited |
| `moreLinkClick` | `'popover'` | `'popover'`, `'day'`, `'week'` or a view name |
| `hour12` | locale | 12/24-hour clock |
| `timeFormat` / `dayHeaderFormat` / `titleFormat` / `listDayFormat` | locale | `Intl.DateTimeFormatOptions` |
| `height` | `720` | px, CSS length or `'auto'` |
| `minHeight` | — | px or CSS length |
| `stickyHeaderDates` | `true` | Keep column headers visible while scrolling |
| `navLinks` | `true` | Day numbers / headers navigate to the day |
| `displayEventTime` / `displayEventEnd` | `true` / `false` | Show times in events |
| `eventDisplay` | `'auto'` | `'block'` bars or `'list-item'` dots in day grids |
| `fixedWeekCount` | `true` | Always 6 weeks in month view |
| `customRange` | `{ type: 'timeGrid', days: 3 }` | Custom range view |
| `timelineDays` | `14` | Days of `timelineCustom` |
| `timelineSlotDuration` | `'01:00'` | Slot size of the day timeline |
| `validRange` | — | `{ start?, end? }` — navigation limits |
| `defaultEventDuration` | `60` | Minutes for new timed events / events without `end` |

## `eventStyle`

| Key | Default | Description |
| --- | --- | --- |
| `colorBy` | `'status'` | Default colour source: `'event'`, `'status'`, `'category'`, `'resource'` (explicit event colours always win) |
| `borderRadius`, `padding`, `fontSize`, `fontWeight`, `minHeight` | theme | Event box styling |
| `showStatusBadge` | `true` | Status label inside events |
| `showIcon` | `true` | `event.icon` |
| `showDescription` / `showLocation` | `false` | Extra lines in time-grid events |

## `interactions`

Each switch is independent.

| Key | Default | Description |
| --- | --- | --- |
| `dragAndDrop` | `true` | Move events |
| `resize` | `true` | Resize events |
| `eventClick` / `eventDoubleClick` | `true` | Click handling |
| `dateClick` | `true` | Emit `date-click` |
| `selectRange` | `true` | Drag-select empty slots (emits `date-select`) |
| `create` / `edit` / `delete` / `duplicate` | `true` | CRUD actions (UI + permission gate) |
| `externalDrop` | `false` | Accept elements made draggable with `useExternalDraggable` |
| `preventPast` | `false` | Refuse new events in the past and moving events into the past. Does not apply to `addEvent()` / `updateEvent()` — validate on the server too |
| `preventOverlap` | `false` | No two events may overlap (per resource). Per event: `overlap: false` |
| `enforceBusinessHours` | `false` | Refuse events outside the working hours of their resource (`resource.businessHours`, else `calendar.businessHours`). Like `preventPast`, it covers the UI, not `addEvent()` / `updateEvent()` |
| `undo` | `false` | Show a message with **Undo** for 8 seconds after deleting, copying a week or importing |
| `copyEvent` | — | `(copy, original) => copy \| null` — adjust an event copied to another week, or leave it out |
| `createOn` | `'select'` | Gesture that opens the create dialog: `'select'`, `'dateClick'`, `'both'`, `'none'` |
| `eventClickAction` | `'details'` | `'details'`, `'edit'` or `'none'` |
| `eventDoubleClickAction` | `'edit'` | `'edit'`, `'details'` or `'none'` |
| `confirmDelete` | `true` | Confirmation dialog before deleting |
| `builtInDialogs` | `true` | Render built-in dialogs. `false` → build your own UI from callbacks |

Convenience props: `editable="false"` disables drag/resize/edit; `selectable="false"` disables range selection.

## `eventForm`

| Key | Default |
| --- | --- |
| `fields` (also available: `'recurrence'`, daily / weekly / monthly repeat) | `['title','start','end','allDay','status','category','resource','location','description','color']` |
| `required` | `['title','start']` |
| `validate` | `(draft) => ({ field: ['message'] }) \| void` — extra client-side validation |

Use the `eventForm` slot to replace the form entirely.

## `statuses` / `categories`

```ts
statuses: [{ value: 'confirmed', label: 'Confirmed', color: '#3554d1', textColor?: '#fff' }]
categories: [{ value: 'visit', label: 'Client visit', color: '#dd2590' }]
```

Used for colours, legend, badges, form selects and filters. Also available as props `:statuses` / `:categories`.

## `permissions`

`{ view, create, update, delete, duplicate, drag, resize, select }` — booleans. See
[Customization → Permissions](customization.md#permissions).

## `responsive`

| Key | Default | Description |
| --- | --- | --- |
| `breakpoints` | `{ mobile: 640, tablet: 1024 }` | Container widths (px) — measured on the scheduler, not the window |
| `mobileView` / `tabletView` | — | View to switch to automatically |
| `collapseSidebarOn` | `'mobile'` | Turn the sidebar into a drawer at `'mobile'`, `'tablet'` or `'never'` |

## `resources`

| Key | Default | Description |
| --- | --- | --- |
| `groupBy` | `'group'` | Resource field used for grouping |
| `showAvatars` | `true` | Avatars / initials |
| `searchable` | `true` | Search box in the resource list |
| `areaHeaderText` | `'Resources'` (localized) | Timeline column header |
| `areaWidth` | `'220px'` | Timeline resource column width |
| `notes` | `false` | Note button on every resource row / column: click to write a note (`resource.note`), hover to read it. Emits `resource-note-change` and `update:resources` |
| `showHours` | `false` | Show the booked hours of the displayed week(s) on every resource row / column |
| `maxWeeklyHours` | — | Weekly limit for all resources; `resource.maxWeeklyHours` overrides it. Going over it shows a warning and emits `hours-exceeded`; it does not block |

## `transfer`

Import and export files, see [Import, export and print](events.md#import-export-and-print).

| Key | Default | Description |
| --- | --- | --- |
| `fileName` | `'schedule'` | File name without extension |
| `extraColumns` | `[]` | Extra columns: `{ field, label, example? }`. `field` is stored in `extendedProps` |

## `inactiveStatuses`

Default `[]`. Statuses of events that no longer take up time, e.g. `['cancelled']`. They do not block other events, do
not count as booked hours and are not copied to another week.

## `api`

See [API integration](api-integration.md#options).

| Key | Default |
| --- | --- |
| `optimistic` | `true` |
| `retry` | `{ attempts: 2, delay: 400, factor: 2 }` or `false` |
| `pagination` | — `{ pageSize, maxPages? }` |
| `serverSearch` | `false` |
| `filterDebounce` | `300` |
| `loadResources` | `true` when the provider implements `fetchResources` |
| `resourcesPerRange` | `false` |

## Other

| Key | Default | Description |
| --- | --- | --- |
| `searchFields` | `['title','description','location','resource']` | Fields matched by search; `resource` = titles of the assigned resources (dot paths into `extendedProps` allowed) |
| `showEmptyState` | `true` | Overlay when a list view has no events |
