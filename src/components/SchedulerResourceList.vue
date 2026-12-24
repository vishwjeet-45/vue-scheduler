<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLabels } from '../core/labels'
import type { SchedulerResource } from '../types/resources'
import { getPath } from '../utils/helpers'

/** Selectable resource list with search and grouping. Empty selection = all resources. */
const props = withDefaults(
  defineProps<{
    resources: readonly SchedulerResource[]
    modelValue: string[]
    searchable?: boolean
    showAvatars?: boolean
    groupBy?: string
    counts?: Record<string, number>
  }>(),
  { searchable: true, showAvatars: true, groupBy: 'group', counts: () => ({}) },
)
const emit = defineEmits<{ 'update:modelValue': [ids: string[]] }>()
const { t } = useLabels()
const query = ref('')

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return q ? props.resources.filter((r) => r.title.toLowerCase().includes(q)) : props.resources
})
const groups = computed(() => {
  const map = new Map<string, SchedulerResource[]>()
  for (const r of filtered.value) {
    const raw = getPath(r, props.groupBy) ?? getPath(r.extendedProps, props.groupBy)
    const name = raw === undefined || raw === null ? '' : String(raw)
    if (!map.has(name)) map.set(name, [])
    map.get(name)!.push(r)
  }
  return [...map.entries()]
})
const allSelected = computed(() => props.modelValue.length === 0)

function toggle(id: string, checked: boolean) {
  const base = allSelected.value ? props.resources.map((r) => r.id) : props.modelValue
  const next = checked ? [...new Set([...base, id])] : base.filter((x) => x !== id)
  emit('update:modelValue', next.length === props.resources.length ? [] : next)
}
const isChecked = (id: string) => allSelected.value || props.modelValue.includes(id)
</script>

<template>
  <div class="vsch-resources">
    <input
      v-if="searchable && resources.length > 5"
      v-model="query"
      class="vsch-input vsch-input--sm"
      type="search"
      :placeholder="t('resourceSearchPlaceholder')"
      :aria-label="t('resourceSearchPlaceholder')"
    />
    <label class="vsch-check vsch-check--strong">
      <input type="checkbox" :checked="allSelected" @change="emit('update:modelValue', [])" />
      <span>{{ t('allResources') }}</span>
    </label>
    <div v-for="[group, items] in groups" :key="group" class="vsch-resources__group">
      <div v-if="group" class="vsch-resources__group-name">{{ group }}</div>
      <label
        v-for="r in items"
        :key="r.id"
        class="vsch-check"
        :class="{ 'is-unavailable': r.available === false }"
      >
        <input
          type="checkbox"
          :checked="isChecked(r.id)"
          @change="toggle(r.id, ($event.target as HTMLInputElement).checked)"
        />
        <img
          v-if="showAvatars && r.avatar"
          class="vsch-avatar vsch-avatar--sm"
          :src="r.avatar"
          alt=""
        />
        <span v-else class="vsch-swatch" :style="{ background: r.color }" aria-hidden="true" />
        <span class="vsch-resources__title">{{ r.title }}</span>
        <span v-if="counts[r.id]" class="vsch-count vsch-count--muted">{{ counts[r.id] }}</span>
      </label>
    </div>
  </div>
</template>
