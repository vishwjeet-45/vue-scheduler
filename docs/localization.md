# Localization & timezones

## Locales

Built in: `en` (US), `en-au` (Australian English — Monday first, en-AU date formats) and `hi` (Hindi).

```vue
<Scheduler locale="en-au" />
<!-- or globally -->
app.use(VueScheduler, { locale: 'hi' })
```

Dates, month and weekday names come from the platform `Intl` API in the locale's language, so they are correct
for any locale without bundling data.

### Override any label

```vue
<Scheduler
  locale="en"
  :messages="{
    today: 'Now',
    createEvent: 'New booking',
    moreEvents: '+{count} others',
    viewNames: { month: 'Monthly', listWeek: 'Agenda' },
    monthNames: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    dayNames: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  }"
/>
```

Every user-visible string is in `SchedulerMessages` (see `en` export for the full list). Toolbar button labels can
also be overridden with `config.toolbar.labels`.

### Register a custom locale

```ts
import { registerLocale } from '@vishwjeet/vue-scheduler'

registerLocale({
  code: 'ar',
  intlLocale: 'ar-EG',   // locale used for Intl date formatting
  direction: 'rtl',      // right-to-left layout
  firstDay: 6,
  hour12: true,
  messages: { today: 'اليوم', next: 'التالي', previous: 'السابق', viewNames: { month: 'شهر' } },
})
```

Missing messages fall back to English.

### RTL

`direction: 'rtl'` on the locale, or the `direction` prop, mirrors the layout: toolbar, grids, timeline,
navigation arrows and drag maths.

### Formats

```ts
calendar: {
  hour12: false,                                       // 24-hour clock
  timeFormat: { hour: '2-digit', minute: '2-digit' },  // Intl.DateTimeFormatOptions
  dayHeaderFormat: { weekday: 'long' },
  titleFormat: { month: 'long', year: 'numeric' },
  listDayFormat: { weekday: 'long', day: 'numeric', month: 'long' },
  firstDay: 1,
}
```

## Timezones

```vue
<Scheduler timezone="local" />            <!-- browser timezone (default) -->
<Scheduler timezone="UTC" />
<Scheduler timezone="Australia/Sydney" /> <!-- any IANA name -->
```

- Implemented with `Intl.DateTimeFormat` — **no timezone library is bundled or required**, and DST data is
  always the browser's (kept current by the OS/browser vendor).
- Floating date strings (no `Z`/offset) are wall-clock times in the scheduler timezone; strings with an offset and
  `Date` objects are absolute instants. See [Events → Dates](events.md#dates-and-timezones).
- Changing `timezone` re-renders immediately; `dates-change` fires with the new range.
- DST: spring-forward gaps move forward, ambiguous fall-back times use the first occurrence, drag keeps wall-clock
  times, all-day events never shift.
- Unknown timezone names fall back to `local` with a warning (and a `config-issues` entry).
