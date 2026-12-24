# Customization

Everything below is configuration or slots — you never need to modify the package source.

## Toolbar

```ts
const config: SchedulerConfig = {
  toolbar: {
    layout: {
      start: ['title'],
      center: ['prev', 'today', 'next'],
      end: ['myLegend', 'filters', 'viewSwitcher', 'create'], // 'myLegend' → slot below
    },
    buttons: { datePicker: false },                 // hide items
    labels: { today: 'Jump to today', create: 'Book' },
    icons: { prev: '◀', next: '▶', create: PlusIcon }, // text, emoji or Vue components
    viewSwitcher: 'select',                          // 'buttons' | 'select' | 'auto'
    title: ({ view, defaultTitle }) => (view === 'day' ? `📅 ${defaultTitle}` : defaultTitle),
  },
}
```

```vue
<Scheduler :config="config">
  <template #toolbar-item-myLegend><MyLegend /></template>
</Scheduler>
```

Add content around the built-in items with `#toolbarStart`, `#toolbarCenter`, `#toolbarEnd`, put something above
the toolbar with `#header`, or replace the whole toolbar with `#toolbar` (its props include `prev`, `next`,
`today`, `changeView`, `gotoDate`, `openCreate`, `setSearch`, `toggleSidebar`, `title`, `view`, `views`,
`loading`). Hide it with `toolbar.show: false` and drive navigation through the [imperative API](api-reference.md#imperative-api).

## Sidebar

```ts
sidebar: {
  show: true,
  position: 'right',
  width: '300px',
  sections: ['miniCalendar', 'myStats', 'resources', 'filters', 'legend'],
}
```

```vue
<template #sidebar-section-myStats="{ range }"><Stats :range="range" /></template>
<template #sidebar><p>Rendered above all sections</p></template>
```

Built-in sections: `miniCalendar` (keyboard navigable, marks days with events), `filters`, `resources`
(searchable, grouped, selectable list with counts), `legend` (statuses and categories). On small containers the
sidebar becomes a drawer (`responsive.collapseSidebarOn`).

## Event appearance

- Colours: per event (`backgroundColor`, `textColor`, `borderColor`), or derived from `eventStyle.colorBy`:
  `status` / `category` / `resource` definitions. Text colour is chosen for contrast automatically.
- Box styling: `eventStyle.{ borderRadius, padding, fontSize, fontWeight, minHeight }` or theme tokens.
- Content: `eventStyle.{ showStatusBadge, showIcon, showDescription, showLocation }`, `calendar.displayEventTime`,
  `calendar.displayEventEnd`, `calendar.eventDisplay` (`block` / `list-item` dots).
- `classNames: ['vip']` on an event adds CSS classes.
- Full control: the `#event` slot replaces the inside of every event in every view:

```vue
<template #event="{ event, timeText, variant, statusLabel, isMirror }">
  <div class="my-event" :class="{ dragging: isMirror }">
    <strong>{{ event.title }}</strong>
    <small v-if="variant === 'block'">{{ timeText }} · {{ statusLabel }}</small>
  </div>
</template>
```

`variant` is `block` (time grid / timeline), `dot` (month list-item) or `list` (list views). The default renderer is
exported as `SchedulerEventContent` if you only want to wrap it.

## Interactions

Every interaction has an independent switch in `config.interactions` (see
[Configuration](configuration.md#interactions)): drag & drop, resize, click, double-click, date click, range
selection, create, edit, delete, duplicate, external drop, overlap prevention, the gesture that creates events, and
what clicks do.

### External drag and drop

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useExternalDraggable } from '@vishwjeet/vue-scheduler'

const card = ref<HTMLElement | null>(null)
useExternalDraggable(card, { draft: () => ({ title: 'Home visit', start: '', status: 'pending' }), duration: 90 })
</script>

<template>
  <div ref="card" class="task-card">Home visit (90 min)</div>
  <Scheduler :config="{ interactions: { externalDrop: true } }" @event-receive="onReceive" />
</template>
```

### Overlap prevention

`interactions.preventOverlap: true` forbids overlapping events (within the same resource; events without a
resource collide with everything). `overlap: false` on a single event protects only that event. Drag previews
turn red, selections are refused, external drops are ignored and the form shows an error.

### Touch

Touch drags start after a 300 ms long-press so normal scrolling keeps working; Escape or `pointercancel` cancels a
drag; the click that ends a drag is suppressed.

## Permissions

Three levels, evaluated in this order:

1. **Global** — `permissions` prop / `config.permissions`, `editable`, `selectable` and interaction switches.
   A global `false` always wins.
2. **Resolver** — `permissionResolver(action, event?)` returning `true` / `false` / `undefined` (fall through).
3. **Per event** — `event.permissions`, `editable`, `startEditable`, `durationEditable`, or
   `extendedProps.canEdit` / `canDelete` / `canDrag` / `canResize` / `canDuplicate` / `canView`.

```vue
<Scheduler
  :permissions="{ create: true, update: true, delete: false, drag: true, resize: true, view: true }"
  :permission-resolver="(action, event) => (user.role === 'viewer' ? action === 'view' : undefined)"
/>
```

Actions: `view`, `create`, `update`, `delete`, `duplicate`, `drag`, `resize`, `select`. Disallowed actions are
hidden or disabled in the UI. **This is a UI convenience — your backend must still authorise every request.**

## Responsive layouts

Breakpoints are measured on the scheduler element (ResizeObserver), so it adapts inside split panes and
dashboards, not only to the window:

```ts
responsive: {
  breakpoints: { mobile: 640, tablet: 1024 },
  mobileView: 'listWeek',      // switch view automatically, restored when growing again
  tabletView: 'day',
  collapseSidebarOn: 'tablet', // drawer sidebar
}
```

On `mobile` the toolbar compacts, the view switcher becomes a select, dialogs become bottom sheets and wide
views scroll horizontally. The root element gets `vsch--bp-mobile|tablet|desktop` classes for your own CSS.

## Custom dialogs / forms

- `#eventDetails` — replace the details body (`{ event, close, edit, remove, duplicate, canEdit, canDelete }`).
- `#eventActions` — replace the details footer buttons.
- `#eventForm` — replace the create/edit form entirely (`{ mode, draft, errors, saving, save, cancel }`); server
  validation errors arrive in `errors`.
- `interactions.builtInDialogs: false` — no built-in dialogs at all; handle `event-click`, `date-select`, … yourself.
