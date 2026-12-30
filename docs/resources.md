# Resource & staff scheduling

Resources are anything events can be assigned to — workers, rooms, vehicles, machines. Resource views are part of
the free, MIT-licensed package; there is no separate commercial plugin.

```ts
interface SchedulerResource<TMeta = Record<string, unknown>> {
  id: string
  title: string
  avatar?: string           // image URL; initials are used otherwise
  color?: string            // used when eventStyle.colorBy = 'resource'
  group?: string            // grouping (configurable with resources.groupBy)
  parentId?: string
  businessHours?: { daysOfWeek: number[]; startTime: string; endTime: string } | Array<…>
  maxWeeklyHours?: number   // overrides resources.maxWeeklyHours
  available?: boolean       // false → greyed out, refuses drops and new events
  extendedProps?: TMeta
}
```

Assign events with `resourceId` (one) or `resourceIds` (several).

## Views

| View | Layout |
| --- | --- |
| `resourceDay` | Time grid, one column per resource |
| `resourceWeek` | Time grid, one column per resource per day |
| `timelineDay` | Horizontal hours, one row per resource |
| `timelineWeek` / `timelineMonth` / `timelineCustom` | Horizontal days, one row per resource (`calendar.timelineDays` for custom) |

Timeline rows are grouped (collapsible group headers), overlapping events stack into lanes, events without a
resource appear in an **Unassigned** row, and resource columns stay sticky while scrolling horizontally.

```vue
<Scheduler
  v-model:events="events"
  :resources="workers"
  :views="['resourceDay', 'resourceWeek', 'timelineWeek', 'week']"
  default-view="resourceDay"
  :config="{
    sidebar: { show: true, sections: ['miniCalendar', 'resources', 'legend'] },
    eventStyle: { colorBy: 'resource' },
    resources: { groupBy: 'group', areaHeaderText: 'Staff', areaWidth: '240px' },
  }"
  @event-drop="({ event, oldResourceId, newResourceId }) => newResourceId && reassign(event, newResourceId)"
>
  <template #resourceLabel="{ resource, eventCount }">
    <img :src="resource.avatar" /> {{ resource.title }} ({{ eventCount }})
  </template>
</Scheduler>
```

## Features

| Feature | How |
| --- | --- |
| Worker-wise / resource-wise scheduling | resource views above |
| Multiple workers per event | `resourceIds: ['w1', 'w2']` — the event appears in each row/column |
| Grouping | `group` field (or `resources.groupBy: 'extendedProps.team'`) |
| Filtering & selection | sidebar `resources` section (search, check/uncheck, counts) or `setFilters` / `resource-change` |
| Resource search | `resources.searchable` |
| Availability | `available: false` — rendered disabled; drops and selection there are refused |
| Working hours | `businessHours` per resource — shaded outside working hours in resource views. `interactions.enforceBusinessHours: true` also refuses events there |
| Weekly hours | `resources.showHours: true` and `maxWeeklyHours` — booked hours per row / column, red above the limit, plus a warning and `hours-exceeded`. Only loaded events count: with a data provider that is the visible range |
| Colours | `color` + `eventStyle.colorBy: 'resource'` |
| Pick one resource | toolbar item `resourceSelect` (`toolbar.layout.end: ['resourceSelect', …]`) |
| Unassigned events | Leave `resourceId` empty. They get an **Unassigned** row / column; drag them onto a resource to assign, or back to unassign. `resources.unassigned: 'always'` keeps the row / column visible |
| Delete all events of a resource | `resources.bulkDelete: true` — button per row / column (upcoming only, or all). Only loaded events are affected: with a data provider that is the visible range |
| Row notes | `resources.notes: true` — note button per row / column, hover shows `resource.note`; use `v-model:resources` or `@resource-note-change` to keep/persist it |
| Re-assignment | drag between rows/columns → `event-drop` with `oldResourceId` / `newResourceId`; data provider `assignResource` |
| Imperative | `assignResource(eventId, resourceId)`, `getResources()`, `addResource()`, `updateResource()`, `removeResource()`, `refetchResources()` |

## Loading resources from an API

```ts
const provider = createRestDataProvider({ client, endpoints: { resources: '/staff', resource: '/staff/:id' } })
```

With a provider that implements `fetchResources`, resources load on mount (or per visible range with
`api.resourcesPerRange: true`, e.g. to load only rostered staff). Passing the `resources` prop makes them
controlled instead (`v-model:resources`).

Resource scheduling is optional: if you never pass resources, nothing resource-related is rendered.
