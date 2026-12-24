<script setup lang="ts">
import { useLabels } from '../core/labels'
import SchedulerIcon from './SchedulerIcon.vue'

/**
 * Sidebar shell. Renders one `section-<name>` slot per section, in order.
 * In `overlay` mode it becomes a drawer (mobile/tablet).
 */
withDefaults(
  defineProps<{
    sections: string[]
    sectionTitles?: Record<string, string>
    position?: 'left' | 'right'
    open?: boolean
    overlay?: boolean
  }>(),
  { sectionTitles: () => ({}), position: 'left', open: true, overlay: false },
)
const emit = defineEmits<{ close: [] }>()
const { t } = useLabels()
</script>

<template>
  <div
    v-if="overlay && open"
    class="vsch-sidebar-backdrop"
    aria-hidden="true"
    @click="emit('close')"
  />
  <aside
    v-show="open"
    class="vsch-sidebar"
    :class="[`vsch-sidebar--${position}`, { 'vsch-sidebar--overlay': overlay }]"
    :aria-label="t('filters')"
    @keydown.escape="overlay && emit('close')"
  >
    <div v-if="overlay" class="vsch-sidebar__close">
      <button
        type="button"
        class="vsch-btn vsch-btn--icon vsch-btn--ghost"
        :aria-label="t('closeSidebar')"
        @click="emit('close')"
      >
        <SchedulerIcon name="close" />
      </button>
    </div>
    <slot name="top" />
    <template v-for="section in sections" :key="section">
      <section
        v-if="$slots[`section-${section}`]"
        class="vsch-sidebar__section"
        :data-section="section"
      >
        <h3 v-if="sectionTitles[section]" class="vsch-sidebar__title">
          {{ sectionTitles[section] }}
        </h3>
        <slot :name="`section-${section}`" />
      </section>
    </template>
    <slot />
  </aside>
</template>
