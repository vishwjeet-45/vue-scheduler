<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useLabels } from '../core/labels'
import type { SchedulerSelectOption } from '../types/scheduler'
import SchedulerIcon from './SchedulerIcon.vue'

/**
 * Searchable dropdown (combobox) used for every select in the scheduler. Also
 * exported, so custom `#eventForm` slots can offer the same search:
 * `<SchedulerSelect v-model="workerId" :options="workers" />`.
 */
const props = withDefaults(
  defineProps<{
    modelValue: string
    options: readonly SchedulerSelectOption[]
    /** Text shown when nothing is selected. */
    placeholder?: string
    /** Accessible name, when there is no `<label for>` pointing at `id`. */
    label?: string
    id?: string
    invalid?: boolean
    disabled?: boolean
    /** Show the search box. */
    searchable?: boolean
    size?: 'sm' | 'md'
  }>(),
  {
    placeholder: '',
    label: undefined,
    id: undefined,
    searchable: true,
    size: 'md',
  },
)
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const { t } = useLabels()
const uid = Math.random().toString(36).slice(2, 9)
const listId = `vsch-select-${uid}`

const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const popup = ref<HTMLElement | null>(null)
const open = ref(false)
const query = ref('')
const active = ref(-1)

const selected = computed(() => props.options.find((o) => o.value === props.modelValue))
const filtered = computed(() => {
  const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return props.options
  return props.options.filter((o) => {
    const text = `${o.label} ${o.hint ?? ''}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
})

function firstEnabled(from: number, step: 1 | -1): number {
  for (let i = from; i >= 0 && i < filtered.value.length; i += step)
    if (!filtered.value[i]!.disabled) return i
  return -1
}

async function show() {
  if (props.disabled || open.value) return
  query.value = ''
  open.value = true
  const current = props.options.findIndex((o) => o.value === props.modelValue && !o.disabled)
  active.value = current >= 0 ? current : firstEnabled(0, 1)
  await nextTick()
  popup.value?.querySelector<HTMLElement>('[data-vsch-select-focus]')?.focus()
  popup.value?.scrollIntoView?.({ block: 'nearest' })
  scrollToActive()
}

function hide(refocus = false) {
  open.value = false
  if (refocus) trigger.value?.focus()
}

function choose(option: SchedulerSelectOption | undefined) {
  if (!option || option.disabled) return
  hide(true)
  if (option.value !== props.modelValue) emit('update:modelValue', option.value)
}

function scrollToActive() {
  popup.value?.querySelector('.is-active')?.scrollIntoView?.({ block: 'nearest' })
}

async function move(step: 1 | -1) {
  const next = firstEnabled(active.value + step, step)
  if (next >= 0) active.value = next
  await nextTick()
  scrollToActive()
}

function onSearch(e: Event) {
  query.value = (e.target as HTMLInputElement).value
  active.value = firstEnabled(0, 1)
}

function onTriggerKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    void show()
  }
}

function onPopupKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') void move(1)
  else if (e.key === 'ArrowUp') void move(-1)
  else if (e.key === 'Enter') choose(filtered.value[active.value])
  // preventDefault keeps a surrounding dialog open.
  else if (e.key === 'Escape') hide(true)
  else return
  e.preventDefault()
  e.stopPropagation()
}

function onFocusOut(e: FocusEvent) {
  if (!root.value?.contains(e.relatedTarget as Node | null)) hide()
}
</script>

<template>
  <div
    ref="root"
    class="vsch-combo"
    :class="{ 'is-open': open }"
    data-vsch-no-drag
    @focusout="onFocusOut"
  >
    <button
      :id="id"
      ref="trigger"
      type="button"
      class="vsch-input vsch-combo__trigger"
      :class="{ 'vsch-input--sm': size === 'sm' }"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-label="label ? `${label}: ${selected?.label ?? placeholder}` : undefined"
      :aria-invalid="invalid || undefined"
      :disabled="disabled"
      :data-value="modelValue"
      @click="open ? hide() : show()"
      @keydown="onTriggerKeydown"
    >
      <span
        v-if="selected?.color"
        class="vsch-swatch"
        :style="{ background: selected.color }"
        aria-hidden="true"
      />
      <span class="vsch-combo__value" :class="{ 'is-placeholder': !selected }">{{
        selected?.label ?? placeholder
      }}</span>
      <SchedulerIcon name="chevronDown" :size="14" />
    </button>

    <div v-if="open" ref="popup" class="vsch-combo__popup" @keydown="onPopupKeydown">
      <input
        v-if="searchable"
        class="vsch-input vsch-input--sm"
        type="text"
        role="combobox"
        autocomplete="off"
        data-vsch-select-focus
        aria-expanded="true"
        aria-autocomplete="list"
        :aria-controls="listId"
        :aria-activedescendant="active >= 0 ? `${listId}-${active}` : undefined"
        :aria-label="t('search')"
        :placeholder="t('selectSearchPlaceholder')"
        :value="query"
        @input="onSearch"
      />
      <!-- mousedown.prevent keeps focus (and the popup) while an option is clicked -->
      <ul
        :id="listId"
        class="vsch-combo__list"
        role="listbox"
        :aria-label="label"
        :tabindex="searchable ? undefined : -1"
        :data-vsch-select-focus="searchable ? undefined : ''"
        :aria-activedescendant="!searchable && active >= 0 ? `${listId}-${active}` : undefined"
        @mousedown.prevent
      >
        <li
          v-for="(option, i) in filtered"
          :id="`${listId}-${i}`"
          :key="option.value"
          class="vsch-combo__option"
          :class="{ 'is-active': i === active, 'is-selected': option.value === modelValue }"
          role="option"
          :data-value="option.value"
          :aria-selected="option.value === modelValue"
          :aria-disabled="option.disabled || undefined"
          @mousemove="!option.disabled && (active = i)"
          @click="choose(option)"
        >
          <span
            v-if="option.color"
            class="vsch-swatch"
            :style="{ background: option.color }"
            aria-hidden="true"
          />
          <span class="vsch-combo__label">{{ option.label }}</span>
          <span v-if="option.hint" class="vsch-combo__hint">{{ option.hint }}</span>
        </li>
      </ul>
      <p v-if="!filtered.length" class="vsch-combo__empty" role="status">{{ t('noMatches') }}</p>
    </div>
  </div>
</template>
