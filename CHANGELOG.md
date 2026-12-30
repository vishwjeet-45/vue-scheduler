# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.2.0] — 2026-12-30

### Added

- `interactions.preventPast`: new events cannot start in the past and events cannot be moved there (form, click,
  range selection, drag, duplicate, external drop). Past time is hatched. Past events can still be edited.
- Daily, weekly and monthly repeats, every n days / weeks / months (`recurrence.frequency`, `recurrence.interval`), and
  cancelled dates (`recurrence.exdates`).
- Cancel or change a single date of a repeating event, or that date and all later ones; `cancelOccurrence()`.
- `interactions.undo`: a message with **Undo** after deleting, copying a week or importing; `undo()`.
- `interactions.enforceBusinessHours`: refuse events outside working hours.
- Booked hours per resource (`resources.showHours`) and a weekly limit (`resources.maxWeeklyHours`,
  `resource.maxWeeklyHours`) with a warning and the `hours-exceeded` event.
- `copyWeek` toolbar item, `copyWeek()`, `interactions.copyEvent` and the `week-copy` event.
- `import` toolbar item: add events from a CSV or Excel file, with example files and a check of every row;
  `transfer.extraColumns`, `openImportDialog()` and the `events-import` event.
- `export` toolbar item: CSV, Excel and print; `exportEvents()` and `print()`.
- `inactiveStatuses`: cancelled events no longer block time or count as booked hours.
- Repeat in the built-in form: `recurrence` form field. Forms of repeating events always show it. Event details
  describe the repeat ("5:00 PM – 7:00 PM · Every Mon").
- Delete all events of a resource: `resources.bulkDelete` adds a button to each row / column (upcoming only, or all),
  plus `removeResourceEvents(resourceId, { scope })` and the `events-delete` event.
- Unassigned events: resource day / week views show an **Unassigned** column. Drag between it and a resource to assign
  or unassign. `resources.unassigned` (`auto` | `always` | `never`); `assignResource(id, null)` unassigns.
- `SchedulerSelect`, a searchable dropdown, is used for all form, filter, status and resource selects, and is exported
  for custom forms.
- Search also matches the names of assigned resources (`resource` in `searchFields`).
- Events without a title show "No title".

### Changed

- Types: `recurrence.daysOfWeek` is now optional (daily and monthly repeats have none). TypeScript code that reads it
  must handle `undefined`.
- `event-click` and `event-dblclick` include `occurrence`, the clicked date of a repeating event.
- The `resourceSelect` toolbar item, select filters and form selects are no longer native `<select>` elements.

### Fixed

- Unassigned events were invisible in resource day / week views and could not be dragged in timelines.
- `preventOverlap` ignored the repeats of the event being saved; a series is now checked one year ahead.
- Editing the time of a repeating event in the built-in form had no effect.

## [1.1.3] — 2026-12-30

### Fixed

- Time labels in the week, day and resource views were cut off on phones ("0:00 AM" instead of "10:00 AM"). The
  mobile time column is now 56px wide and its labels use a 10px font.

## [1.1.2] — 2026-12-30

### Changed

- `package.json`: the homepage now points to the docs site (https://www.vishwjeet.in/vue-scheduler), and more
  keywords were added.
- Playground: the badge shows the package version and links to the docs site.

## [1.1.1] — 2026-12-28

### Changed

- Added author details and the website link (https://www.vishwjeet.in/) to `package.json` and the README.

## [1.1.0] — 2026-12-28

### Added

- `resources.notes` option: a note button on every timeline row and resource column. Click to write a free-text
  note (`SchedulerResource.note`), hover or focus to read it; the note also shows under the row title. Emits
  `resource-note-change` (`{ resource, note, oldNote }`) and `update:resources`.
- `resourceSelect` toolbar item: dropdown to show all resources or a single one (kept in sync with the sidebar
  resource list).

### Fixed

- A custom `eventForm` slot now opens inside the modal dialog instead of rendering below the calendar.
- Button text could be invisible: the internal `button { color: inherit }` reset outranked button classes
  (`vsch-btn--primary` and the host app's own button classes inside slots). It now has zero specificity.

## [1.0.0] — 2026-12-24

First public release.

### Added

- `<Scheduler>` component with its own dependency-free calendar engine (no third-party calendar library).
- Views: `month`, `week`, `day`, `dayGridWeek`, `dayGridDay`, `listDay`, `listWeek`, `listMonth`, `listYear`,
  `year`, `customRange`, `timelineDay`, `timelineWeek`, `timelineMonth`, `timelineCustom`, `resourceDay`,
  `resourceWeek`, plus common aliases (`dayGridMonth`, `timeGridWeek`, …).
- Interactions: drag & drop (mouse, pen, touch long-press), resize, range selection, date/event click and
  double-click, keyboard activation and deletion, external drag-in (`useExternalDraggable`), overlap prevention;
  each switchable independently.
- Event management in controlled (`v-model:events`) and internal-state modes; built-in accessible details, form,
  confirm and "more events" dialogs; duplicate, status change and resource assignment; metadata preservation.
- Recurring events (weekly rules with start/end dates and overnight occurrences).
- Backend-agnostic API layer: `SchedulerDataProvider`, `createRestDataProvider`, `createFetchClient`,
  `createAxiosClient`; range loading, pagination, server-side filters and search, retry with backoff,
  request cancellation and deduplication, optimistic updates with rollback, typed errors and validation errors.
- Resource scheduling: resource columns and timeline rows, grouping, availability, per-resource working hours,
  colours, search, selection, re-assignment, resource CRUD.
- Filters (select, multiselect, checkbox, text, toggle, date range, custom predicates, server-side) and search.
- Permissions: global, resolver and per-event rules.
- Theming: light, dark and system themes, theme objects and `--scheduler-*` CSS variables.
- i18n: English, Australian English, Hindi; custom locales; RTL; overridable labels, month and day names.
- Timezones: `local`, `UTC` and IANA zones via `Intl`, DST-safe.
- Responsive, container-based breakpoints; mobile drawer and bottom-sheet dialogs.
- Typed slots for events, cells, headers, toolbar, sidebar, dialogs, form, loading, error and empty states.
- Imperative API via template ref and `useScheduler()`.
- Vue plugin with global defaults; ESM, CJS, type declarations and a single `style.css`.
- Playground with 20 demos, unit/component/integration tests (Vitest) and E2E tests (Playwright).
- Licence audit script (`scripts/license-report.mjs`) and tarball verification (`scripts/verify-pack.sh`).
