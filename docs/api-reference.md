# API reference

## `<Scheduler>` props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `events` | `SchedulerEvent[]` | — | Controlled events (`v-model:events`) |
| `default-events` | `SchedulerEvent[]` | — | Initial events for internal state mode |
| `resources` | `SchedulerResource[]` | — | Controlled resources (`v-model:resources`) |
| `config` | `SchedulerConfig` | — | Deep-merged configuration ([reference](configuration.md)) |
| `views` | `SchedulerViewName[]` | `['month','week','day','listWeek']` | Shortcut for `config.views` |
| `default-view` | `SchedulerViewName` | `'week'` | Shortcut for `config.defaultView` |
| `view` | `SchedulerViewName` | — | Controlled view (`v-model:view`) |
| `initial-date` | `string \| Date \| number` | today | Initial date |
| `filters` | `SchedulerFilterDefinition[]` | — | Filter definitions |
| `statuses` | `SchedulerStatusDefinition[]` | `[]` | Shortcut for `config.statuses` |
| `categories` | `SchedulerCategoryDefinition[]` | `[]` | Shortcut for `config.categories` |
| `theme` | `'light' \| 'dark' \| 'system' \| SchedulerThemeConfig` | `'light'` | [Theming](theming.md) |
| `locale` | `string` | `'en'` | [Localization](localization.md) |
| `timezone` | `string` | `'local'` | `local`, `UTC` or IANA name |
| `direction` | `'ltr' \| 'rtl'` | locale | Text direction |
| `editable` | `boolean` | — | `false` disables drag, resize and editing |
| `selectable` | `boolean` | — | `false` disables range selection |
| `permissions` | `Partial<SchedulerPermissionMap>` | — | Global permissions |
| `permission-resolver` | `(action, event?) => boolean \| undefined` | — | Dynamic permissions |
| `data-provider` | `SchedulerDataProvider` | — | [API integration](api-integration.md) |
| `messages` | `Partial<SchedulerMessages>` | — | Label overrides |
| `loading` | `boolean` | `false` | External loading flag |
| `height` | `number \| string` | `720` | Shortcut for `config.calendar.height` |

Emitted events: see [Callbacks](callbacks.md). Slots: see [Slots](slots.md).

## Imperative API

Through a template ref or the `useScheduler()` composable:

```vue
<script setup lang="ts">
import { Scheduler, useScheduler } from '@vishwjeet/vue-scheduler'
const { scheduler, next, changeView, addEvent } = useScheduler()
</script>
<template><Scheduler ref="scheduler" /></template>
```

`useScheduler()` methods are safe to call before the component mounts (they return `undefined`).

| Method | Returns | Description |
| --- | --- | --- |
| `next()` / `prev()` / `today()` | `void` | Navigate |
| `gotoDate(date)` | `void` | Go to a date |
| `changeView(view, date?)` | `void` | Switch view (aliases accepted) |
| `getCurrentDate()` | `Date \| null` | Anchor date |
| `getCurrentView()` | `SchedulerViewName \| null` | Current view |
| `getCurrentRange()` | `SchedulerDateRange \| null` | Visible range |
| `getEvents()` | `SchedulerEvent[]` | All events in state |
| `getVisibleEvents()` | `SchedulerEvent[]` | Events currently displayed (after filters) |
| `addEvent(draft)` | `Promise<SchedulerEvent \| null>` | Create (persisted through the provider) |
| `updateEvent(patch)` | `Promise<SchedulerEvent \| null>` | Merge a patch (`{ id, ...changes }`) |
| `removeEvent(id)` | `Promise<boolean>` | Delete |
| `duplicateEvent(id)` | `Promise<SchedulerEvent \| null>` | Duplicate with a new id |
| `assignResource(eventId, resourceId)` | `Promise<SchedulerEvent \| null>` | Re-assign; `null` unassigns |
| `removeResourceEvents(resourceId, { scope })` | `Promise<SchedulerEventsDeletePayload \| null>` | Delete all events of a resource without asking; `scope`: `'upcoming'` (default) or `'all'` |
| `cancelOccurrence(id, date, scope?)` | `Promise<boolean>` | Cancel one date of a repeating event (`'one'`, default) or that date and all later ones (`'following'`) |
| `undo()` | `Promise<boolean>` | Undo the last delete, week copy or import while its message is shown (`interactions.undo`) |
| `copyWeek(date)` | `Promise<SchedulerEventsCreatePayload \| null>` | Copy the displayed week to the week of `date` |
| `exportEvents('csv' \| 'xlsx')` / `print()` | `void` | Export or print the displayed events |
| `openImportDialog()` | `void` | Open the import dialog |
| `updateEventStatus(eventId, status)` | `Promise<SchedulerEvent \| null>` | Change status |
| `refetchEvents()` | `Promise<void>` | Reload the visible range |
| `getResources()` | `SchedulerResource[]` | Resources in state |
| `addResource(resource)` / `updateResource(patch)` / `removeResource(id)` | `Promise<boolean>` | Resource CRUD |
| `refetchResources()` | `Promise<void>` | Reload resources |
| `setFilters(state)` / `setSearch(term)` / `clearFilters()` | `void` | Filtering |
| `openCreateDialog(defaults?)` / `openEditDialog(id)` / `openEventDetails(id)` / `closeDialogs()` | `void` | Dialogs |
| `getLoadStatus()` | `'idle' \| 'loading' \| 'success' \| 'error'` | Provider status |
| `getEngine()` | `CalendarEngine` | Advanced escape hatch |

## Components

All are exported and registered by the plugin; they work standalone (labels fall back to English) or inside
`<Scheduler>`.

| Component | Purpose |
| --- | --- |
| `Scheduler` | The full scheduler |
| `SchedulerToolbar`, `SchedulerViewSwitcher`, `SchedulerSearch` | Toolbar building blocks |
| `SchedulerSelect` | Searchable dropdown (`v-model`, `options: { value, label, hint?, color?, disabled? }[]`) for custom forms |
| `SchedulerSidebar`, `SchedulerMiniCalendar`, `SchedulerFilters`, `SchedulerResourceList`, `SchedulerLegend` | Sidebar building blocks |
| `SchedulerEventContent` | Default event renderer (for wrapping in the `event` slot) |
| `SchedulerEventDetails`, `SchedulerEventModal`, `SchedulerDialog` | Dialogs (accessible, focus-trapped) |
| `SchedulerEmptyState`, `SchedulerLoading`, `SchedulerErrorState`, `SchedulerIcon` | States and icons |

## Composables

| Composable | Purpose |
| --- | --- |
| `useScheduler()` | Typed ref + imperative methods |
| `useExternalDraggable(el, { draft, duration })` | Make any element draggable into a scheduler |
| `useSchedulerEvents(options)` | Event store (controlled/internal/provider, optimistic mutations) for custom UIs |
| `useSchedulerResources(options)` | Resource store |
| `useSchedulerFilters(options)` / `matchFilter()` | Filter state and predicates |
| `useSchedulerPermissions(options)` / `createPermissionChecker()` | Permission rules |
| `useSchedulerTheme(theme)` / `themeToStyle()` / `themeVar()` | Theme resolution |
| `useSchedulerI18n(locale, messages)` | Labels and formatting |

## API helpers

`createFetchClient`, `createAxiosClient`, `createRestDataProvider`, `normalizeEventRecord`,
`normalizeResourceRecord`, `parseListPayload`, `withRetry`, `SchedulerApiError`, `isSchedulerApiError`,
`normalizeError`, `createHttpError`, `extractValidationErrors`, `buildQueryString`, `interpolatePath`, `joinUrl`.

## Utilities

`parseCsv`, `toCsv`, `readXlsx`, `writeXlsx`, `cloneEvent`, `mergeEvent`, `duplicateEvent`, `getEventField`, `getEventResourceIds`, `readableTextColor`,
`validateConfig`, `validateEvent`, `validateEventDraft`, `findDuplicateIds`, `toInputValue`, `formatDateTime`,
`isValidTimeZone`, `parseIso`, `createDefaultConfig`, `registerLocale`, `getLocale`, `getRegisteredLocales`,
`resolveMessages`, `en`, `enAu`, `hi`, `createCalendarEngine`, `createZone`, `resolveViewName`,
`VIEW_DEFINITIONS`, `VIEW_ALIASES`.

## Plugin

```ts
app.use(VueScheduler, {
  defaults?: SchedulerConfig // merged into every instance
  locale?: string
  timezone?: string
  prefix?: string            // default 'Scheduler'
})
```

## Types

Every type is exported, e.g. `SchedulerEvent`, `SchedulerEventDraft`, `SchedulerResource`, `SchedulerConfig`,
`SchedulerResolvedConfig`, `SchedulerViewName`, `SchedulerExpose`, `SchedulerDataProvider`,
`SchedulerHttpClient`, `SchedulerFilterDefinition`, `SchedulerThemeConfig`, `SchedulerMessages`,
`SchedulerLocaleDefinition`, all `*Payload` and `*SlotProps` types.
