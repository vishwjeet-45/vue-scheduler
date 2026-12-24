<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import SchedulerIcon from './SchedulerIcon.vue'

/** Open dialogs, topmost last. Only the topmost one reacts to Escape and keeps focus. */
const openStack: symbol[] = []

/**
 * Accessible modal dialog: `role="dialog"`, `aria-modal`, focus trap, Escape
 * to close, focus restored to the previously focused element on close.
 */
const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    /** `alertdialog` for confirmations. */
    role?: 'dialog' | 'alertdialog'
    size?: 'sm' | 'md' | 'lg'
    closeLabel?: string
    /** Close when clicking the backdrop. */
    dismissible?: boolean
  }>(),
  { role: 'dialog', size: 'md', closeLabel: 'Close', dismissible: true },
)
const emit = defineEmits<{ close: [] }>()

const panel = ref<HTMLElement | null>(null)
const titleId = `vsch-dialog-${Math.random().toString(36).slice(2, 9)}`
let restoreFocus: HTMLElement | null = null
const token = Symbol('dialog')
const isTop = () => openStack[openStack.length - 1] === token

// Escape closes the topmost dialog even when focus has left it (e.g. after a
// re-render removed the focused element).
function onDocumentKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isTop() && !e.defaultPrevented) {
    e.preventDefault()
    emit('close')
  }
}
function activate() {
  if (!openStack.includes(token)) openStack.push(token)
  document.addEventListener('keydown', onDocumentKeydown)
}
function deactivate() {
  const i = openStack.indexOf(token)
  if (i >= 0) openStack.splice(i, 1)
  document.removeEventListener('keydown', onDocumentKeydown)
}

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

function focusables(): HTMLElement[] {
  return panel.value ? [...panel.value.querySelectorAll<HTMLElement>(FOCUSABLE)] : []
}

watch(
  () => props.open,
  async (open) => {
    if (typeof document === 'undefined') return
    if (open) {
      activate()
      restoreFocus = (document.activeElement as HTMLElement | null) ?? null
      await nextTick()
      const first =
        panel.value?.querySelector<HTMLElement>('[autofocus]') ?? focusables()[0] ?? panel.value
      first?.focus()
    } else {
      deactivate()
      if (restoreFocus && document.contains(restoreFocus)) restoreFocus.focus()
      restoreFocus = null
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  deactivate()
  if (props.open && restoreFocus && document.contains(restoreFocus)) restoreFocus.focus()
})

function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'Tab') return
  const items = focusables()
  if (!items.length) {
    e.preventDefault()
    return
  }
  const first = items[0]!
  const last = items[items.length - 1]!
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}
</script>

<template>
  <Transition name="vsch-fade">
    <div v-if="open" class="vsch-dialog" @keydown="onKeydown">
      <div class="vsch-dialog__backdrop" aria-hidden="true" @click="dismissible && emit('close')" />
      <div
        ref="panel"
        class="vsch-dialog__panel"
        :class="`vsch-dialog__panel--${size}`"
        :role="role"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
      >
        <header class="vsch-dialog__header">
          <h2 :id="titleId" class="vsch-dialog__title">
            <slot name="title">{{ title }}</slot>
          </h2>
          <button
            type="button"
            class="vsch-btn vsch-btn--icon vsch-btn--ghost"
            :aria-label="closeLabel"
            @click="emit('close')"
          >
            <SchedulerIcon name="close" />
          </button>
        </header>
        <div class="vsch-dialog__body"><slot /></div>
        <footer v-if="$slots.footer" class="vsch-dialog__footer"><slot name="footer" /></footer>
      </div>
    </div>
  </Transition>
</template>
