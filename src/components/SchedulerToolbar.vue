<script setup lang="ts">
import { computed } from 'vue'
import { useLabels } from '../core/labels'
import type {
  SchedulerBuiltinToolbarItem,
  SchedulerToolbarConfig,
  SchedulerToolbarItem,
  SchedulerToolbarLayout,
  SchedulerViewOption,
} from '../types/scheduler'
import type { SchedulerResource } from '../types/resources'
import SchedulerIcon from './SchedulerIcon.vue'
import SchedulerSearch from './SchedulerSearch.vue'
import SchedulerSelect from './SchedulerSelect.vue'
import SchedulerViewSwitcher from './SchedulerViewSwitcher.vue'

/**
 * Toolbar. Works inside <Scheduler> or standalone (fully prop/event driven).
 * Sections can be replaced with the `start` / `center` / `end` slots and
 * custom items rendered with `item-<name>` slots.
 */
const props = withDefaults(
  defineProps<{
    title: string
    view: string
    views: SchedulerViewOption[]
    /** Current date for the date picker (`YYYY-MM-DD`). */
    date?: string
    search?: string
    layout?: SchedulerToolbarLayout
    buttons?: SchedulerToolbarConfig['buttons']
    labels?: SchedulerToolbarConfig['labels']
    icons?: SchedulerToolbarConfig['icons']
    viewSwitcher?: 'buttons' | 'select'
    /** Hide items that make no sense in context (e.g. create without permission). */
    hiddenItems?: SchedulerToolbarItem[]
    loading?: boolean
    activeFilters?: number
    sidebarOpen?: boolean
    compact?: boolean
    /** Options of the `resourceSelect` item. */
    resources?: readonly SchedulerResource[]
    /** Selected resource id of `resourceSelect` ('' = all). */
    selectedResource?: string
  }>(),
  {
    date: '',
    search: '',
    layout: () => ({
      start: ['prev', 'next', 'today', 'title'],
      center: [],
      end: ['search', 'viewSwitcher'],
    }),
    buttons: () => ({}),
    labels: () => ({}),
    icons: () => ({}),
    viewSwitcher: 'buttons',
    hiddenItems: () => [],
    loading: false,
    activeFilters: 0,
    sidebarOpen: false,
    compact: false,
    resources: () => [],
    selectedResource: '',
  },
)

const emit = defineEmits<{
  prev: []
  next: []
  today: []
  'change-view': [view: string]
  'goto-date': [date: string]
  'update:search': [value: string]
  create: []
  'toggle-sidebar': []
  'toggle-filters': [anchor: HTMLElement]
  refresh: []
  'select-resource': [id: string]
  'copy-week': []
  import: []
  export: []
}>()

const { t } = useLabels()

function visible(item: SchedulerToolbarItem): boolean {
  if (props.hiddenItems.includes(item)) return false
  return props.buttons[item as SchedulerBuiltinToolbarItem] !== false
}
const sections = computed(() => ({
  start: props.layout.start.filter(visible),
  center: props.layout.center.filter(visible),
  end: props.layout.end.filter(visible),
}))

const resourceOptions = computed(() => [
  { value: '', label: t('allResources') },
  ...props.resources.map((r) => ({ value: r.id, label: r.title, color: r.color })),
])

const label = (item: SchedulerBuiltinToolbarItem, fallback: string) =>
  props.labels[item] ?? fallback
type Tool = 'copyWeek' | 'import' | 'export'
const isTool = (item: SchedulerToolbarItem): item is Tool =>
  item === 'copyWeek' || item === 'import' || item === 'export'
function openTool(item: Tool) {
  if (item === 'copyWeek') emit('copy-week')
  else if (item === 'import') emit('import')
  else emit('export')
}
const BUILTIN = new Set<string>([
  'prev',
  'next',
  'today',
  'title',
  'datePicker',
  'search',
  'filters',
  'viewSwitcher',
  'create',
  'sidebarToggle',
  'refresh',
  'resourceSelect',
  'copyWeek',
  'import',
  'export',
])
</script>

<template>
  <div
    class="vsch-toolbar"
    :class="{ 'vsch-toolbar--compact': compact }"
    role="toolbar"
    :aria-label="title"
  >
    <div
      v-for="(items, section) in sections"
      :key="section"
      class="vsch-toolbar__section"
      :class="`vsch-toolbar__section--${section}`"
    >
      <slot :name="section">
        <template v-for="item in items" :key="item">
          <button
            v-if="item === 'sidebarToggle'"
            type="button"
            class="vsch-btn vsch-btn--icon vsch-btn--ghost"
            :aria-label="label('sidebarToggle', t('toggleSidebar'))"
            :aria-expanded="sidebarOpen"
            @click="emit('toggle-sidebar')"
          >
            <SchedulerIcon :icon="icons.sidebarToggle" name="sidebarToggle" />
          </button>
          <div v-else-if="item === 'prev'" class="vsch-btn-group">
            <button
              type="button"
              class="vsch-btn vsch-btn--icon"
              data-action="prev"
              :aria-label="label('prev', t('previous'))"
              @click="emit('prev')"
            >
              <SchedulerIcon :icon="icons.prev" name="prev" class="vsch-flip-rtl" />
            </button>
          </div>
          <div v-else-if="item === 'next'" class="vsch-btn-group">
            <button
              type="button"
              class="vsch-btn vsch-btn--icon"
              data-action="next"
              :aria-label="label('next', t('next'))"
              @click="emit('next')"
            >
              <SchedulerIcon :icon="icons.next" name="next" class="vsch-flip-rtl" />
            </button>
          </div>
          <button
            v-else-if="item === 'today'"
            type="button"
            class="vsch-btn"
            data-action="today"
            @click="emit('today')"
          >
            <SchedulerIcon v-if="icons.today" :icon="icons.today" />
            {{ label('today', t('today')) }}
          </button>
          <h2 v-else-if="item === 'title'" class="vsch-toolbar__title" aria-live="polite">
            {{ title }}
            <span
              v-if="loading"
              class="vsch-spinner vsch-spinner--sm"
              role="status"
              :aria-label="t('loading')"
            />
          </h2>
          <label v-else-if="item === 'datePicker'" class="vsch-datepicker">
            <span class="vsch-sr-only">{{ label('datePicker', t('datePicker')) }}</span>
            <input
              class="vsch-input"
              type="date"
              :value="date"
              @change="
                ($event.target as HTMLInputElement).value &&
                emit('goto-date', ($event.target as HTMLInputElement).value)
              "
            />
          </label>
          <SchedulerSearch
            v-else-if="item === 'search'"
            :model-value="search"
            :icon="icons.search"
            @update:model-value="emit('update:search', $event)"
          />
          <button
            v-else-if="item === 'filters'"
            type="button"
            class="vsch-btn"
            :aria-label="label('filters', t('filters'))"
            @click="emit('toggle-filters', $event.currentTarget as HTMLElement)"
          >
            <SchedulerIcon :icon="icons.filters" name="filters" />
            <span v-if="!compact">{{ label('filters', t('filters')) }}</span>
            <span v-if="activeFilters" class="vsch-count">{{ activeFilters }}</span>
          </button>
          <SchedulerViewSwitcher
            v-else-if="item === 'viewSwitcher'"
            :views="views"
            :model-value="view"
            :mode="viewSwitcher"
            @update:model-value="emit('change-view', $event)"
          />
          <button
            v-else-if="item === 'refresh'"
            type="button"
            class="vsch-btn vsch-btn--icon"
            :aria-label="label('refresh', t('refresh'))"
            @click="emit('refresh')"
          >
            <SchedulerIcon :icon="icons.refresh" name="refresh" />
          </button>
          <button
            v-else-if="item === 'create'"
            type="button"
            class="vsch-btn vsch-btn--primary"
            data-action="create"
            @click="emit('create')"
          >
            <SchedulerIcon :icon="icons.create" name="create" />
            <span v-if="!compact">{{ label('create', t('createEvent')) }}</span>
            <span v-else class="vsch-sr-only">{{ label('create', t('createEvent')) }}</span>
          </button>
          <button
            v-else-if="isTool(item)"
            type="button"
            class="vsch-btn"
            :data-action="item"
            :aria-label="label(item, t(item))"
            @click="openTool(item)"
          >
            <SchedulerIcon :icon="icons[item]" :name="item" />
            <span v-if="!compact">{{ label(item, t(item)) }}</span>
          </button>
          <SchedulerSelect
            v-else-if="item === 'resourceSelect'"
            class="vsch-resource-select"
            data-action="resource-select"
            :label="label('resourceSelect', t('resourceSelect'))"
            :model-value="selectedResource"
            :options="resourceOptions"
            @update:model-value="emit('select-resource', $event)"
          />
          <slot v-else-if="!BUILTIN.has(item)" :name="`item-${item}`" />
        </template>
      </slot>
    </div>
  </div>
</template>
