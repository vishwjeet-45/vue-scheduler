<script setup lang="ts">
import SchedulerSelect from './SchedulerSelect.vue'
import { useLabels } from '../core/labels'
import type {
  SchedulerDateRangeValue,
  SchedulerFilterDefinition,
  SchedulerFilterState,
  SchedulerFilterValue,
  SchedulerPrimitive,
} from '../types/filters'

/** Renders filter definitions. Standalone-capable: `v-model` holds the filter state. */
const props = defineProps<{
  definitions: readonly SchedulerFilterDefinition[]
  modelValue: SchedulerFilterState
}>()
const emit = defineEmits<{
  'update:modelValue': [state: SchedulerFilterState, key: string]
  clear: []
}>()
const { t } = useLabels()
const uid = Math.random().toString(36).slice(2, 8)

function set(key: string, value: SchedulerFilterValue) {
  const next = { ...props.modelValue }
  if (value === undefined || value === '' || (Array.isArray(value) && !value.length))
    delete next[key]
  else next[key] = value
  emit('update:modelValue', next, key)
}

function listValue(key: string): SchedulerPrimitive[] {
  const v = props.modelValue[key]
  return Array.isArray(v) ? v : v === undefined || v === null ? [] : [v as SchedulerPrimitive]
}

function toggleOption(key: string, option: SchedulerPrimitive, checked: boolean) {
  const current = listValue(key).filter((v) => String(v) !== String(option))
  set(key, checked ? [...current, option] : current)
}

function selectOptions(def: SchedulerFilterDefinition) {
  return [
    { value: '', label: def.placeholder ?? t('allOption') },
    ...(def.options ?? []).map((o) => ({ ...o, value: String(o.value) })),
  ]
}

function selectValue(def: SchedulerFilterDefinition, raw: string) {
  if (raw === '') return set(def.key, undefined)
  const option = def.options?.find((o) => String(o.value) === raw)
  set(def.key, option ? option.value : raw)
}

function rangeValue(key: string): SchedulerDateRangeValue {
  const v = props.modelValue[key]
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
}

function setRange(key: string, part: 'start' | 'end', value: string) {
  const next = { ...rangeValue(key), [part]: value || undefined }
  set(key, next.start || next.end ? next : undefined)
}

const hasValues = () => Object.keys(props.modelValue).length > 0
</script>

<template>
  <div class="vsch-filters">
    <div v-for="def in definitions" :key="def.key" class="vsch-filters__item">
      <template v-if="def.type === 'select'">
        <label class="vsch-label" :for="`f-${uid}-${def.key}`">{{ def.label }}</label>
        <SchedulerSelect
          :id="`f-${uid}-${def.key}`"
          :model-value="modelValue[def.key] === undefined ? '' : String(modelValue[def.key])"
          :options="selectOptions(def)"
          @update:model-value="selectValue(def, $event)"
        />
      </template>

      <fieldset
        v-else-if="def.type === 'multiselect' || def.type === 'checkbox'"
        class="vsch-fieldset"
      >
        <legend class="vsch-label">{{ def.label }}</legend>
        <label v-for="o in def.options" :key="String(o.value)" class="vsch-check">
          <input
            type="checkbox"
            :checked="listValue(def.key).some((v) => String(v) === String(o.value))"
            @change="toggleOption(def.key, o.value, ($event.target as HTMLInputElement).checked)"
          />
          <span
            v-if="o.color"
            class="vsch-swatch"
            :style="{ background: o.color }"
            aria-hidden="true"
          />
          <span>{{ o.label }}</span>
        </label>
      </fieldset>

      <label v-else-if="def.type === 'toggle'" class="vsch-check vsch-check--switch">
        <input
          type="checkbox"
          :checked="modelValue[def.key] === true"
          @change="set(def.key, ($event.target as HTMLInputElement).checked || undefined)"
        />
        <span>{{ def.label }}</span>
      </label>

      <template v-else-if="def.type === 'daterange'">
        <span class="vsch-label">{{ def.label }}</span>
        <div class="vsch-filters__range">
          <label>
            <span class="vsch-sr-only">{{ def.label }} {{ t('dateFrom') }}</span>
            <input
              class="vsch-input"
              type="date"
              :value="rangeValue(def.key).start ?? ''"
              @change="setRange(def.key, 'start', ($event.target as HTMLInputElement).value)"
            />
          </label>
          <span aria-hidden="true">–</span>
          <label>
            <span class="vsch-sr-only">{{ def.label }} {{ t('dateTo') }}</span>
            <input
              class="vsch-input"
              type="date"
              :value="rangeValue(def.key).end ?? ''"
              @change="setRange(def.key, 'end', ($event.target as HTMLInputElement).value)"
            />
          </label>
        </div>
      </template>

      <template v-else>
        <label class="vsch-label" :for="`f-${uid}-${def.key}`">{{ def.label }}</label>
        <input
          :id="`f-${uid}-${def.key}`"
          class="vsch-input"
          type="text"
          :placeholder="def.placeholder"
          :value="(modelValue[def.key] as string | undefined) ?? ''"
          @input="set(def.key, ($event.target as HTMLInputElement).value)"
        />
      </template>
    </div>
    <button
      v-if="hasValues()"
      type="button"
      class="vsch-btn vsch-btn--ghost vsch-btn--sm vsch-filters__clear"
      @click="emit('clear')"
    >
      {{ t('clearFilters') }}
    </button>
  </div>
</template>
