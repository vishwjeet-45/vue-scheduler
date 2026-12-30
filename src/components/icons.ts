import { defineComponent, h } from 'vue'

/** Built-in stroke icons (inline SVG, `currentColor`, 20×20 viewBox). */
const paths: Record<string, string[]> = {
  prev: ['M12.5 15l-5-5 5-5'],
  next: ['M7.5 5l5 5-5 5'],
  today: [
    'M4 6.5h12M6.5 3v2.5M13.5 3v2.5',
    'M4.5 4.5h11a1 1 0 011 1v10a1 1 0 01-1 1h-11a1 1 0 01-1-1v-10a1 1 0 011-1z',
    'M10 10.5h.01',
  ],
  search: ['M9 15A6 6 0 109 3a6 6 0 000 12zM17 17l-3.5-3.5'],
  filters: ['M3 5h14M6 10h8M8.5 15h3'],
  create: ['M10 4v12M4 10h12'],
  sidebarToggle: ['M3.5 4.5h13v11h-13zM8 4.5v11'],
  refresh: ['M16 10a6 6 0 11-1.76-4.24M16 4v3.5h-3.5'],
  close: ['M5 5l10 10M15 5L5 15'],
  edit: ['M4 16h3l8.5-8.5-3-3L4 13v3zM11 6l3 3'],
  delete: ['M4.5 6h11M8 6V4.5h4V6M6 6l.7 9.5h6.6L14 6'],
  duplicate: ['M7 7h8.5v8.5H7zM4.5 13V4.5H13'],
  clock: ['M10 17a7 7 0 100-14 7 7 0 000 14zM10 6.5V10l2.5 1.5'],
  location: [
    'M10 17s5-4.6 5-8.5a5 5 0 10-10 0C5 12.4 10 17 10 17zM10 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3z',
  ],
  user: ['M10 9.5a3 3 0 100-6 3 3 0 000 6zM4.5 16.5a5.5 5.5 0 0111 0'],
  calendar: [
    'M4.5 4.5h11a1 1 0 011 1v10a1 1 0 01-1 1h-11a1 1 0 01-1-1v-10a1 1 0 011-1zM3.5 8h13M7 3v3M13 3v3',
  ],
  alert: ['M10 3.5l7 12.5H3L10 3.5zM10 8.5v3M10 14h.01'],
  chevronDown: ['M5 7.5l5 5 5-5'],
  copyWeek: ['M3.5 5h8v8h-8zM14 7.5h2.5v9h-9V15M6 9h3'],
  import: ['M10 3v9M6.5 8.5L10 12l3.5-3.5M4 14v3h12v-3'],
  export: ['M10 12V3M6.5 6.5L10 3l3.5 3.5M4 14v3h12v-3'],
  note: ['M5 3.5h7l3 3v10H5zM12 3.5v3h3M7.5 10h5M7.5 13h3.5'],
}

export type BuiltinIconName = keyof typeof paths

export const BuiltinIcon = defineComponent({
  name: 'SchedulerBuiltinIcon',
  props: { name: { type: String, required: true }, size: { type: [Number, String], default: 18 } },
  setup(props) {
    return () =>
      h(
        'svg',
        {
          class: 'vsch-icon',
          width: props.size,
          height: props.size,
          viewBox: '0 0 20 20',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.7,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        (paths[props.name] ?? []).map((d) => h('path', { d })),
      )
  },
})
