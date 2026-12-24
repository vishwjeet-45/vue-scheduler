import { computed, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import type { SchedulerBreakpoint } from '../types/scheduler'

/**
 * Container-based breakpoint. Uses the scheduler's own width (not the window),
 * so it adapts correctly inside sidebars, dashboards and split panes.
 */
export function useSchedulerBreakpoint(
  el: Ref<HTMLElement | null>,
  breakpoints: () => { mobile: number; tablet: number },
) {
  const width = ref(typeof window !== 'undefined' ? window.innerWidth : 1280)
  let observer: ResizeObserver | null = null
  const onResize = () => {
    if (el.value) width.value = el.value.clientWidth || width.value
  }
  onMounted(() => {
    onResize()
    if (typeof ResizeObserver !== 'undefined' && el.value) {
      observer = new ResizeObserver((entries) => {
        const entry = entries[0]
        if (entry) width.value = Math.round(entry.contentRect.width) || width.value
      })
      observer.observe(el.value)
    } else window.addEventListener('resize', onResize)
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    window.removeEventListener('resize', onResize)
  })
  const breakpoint = computed<SchedulerBreakpoint>(() => {
    const b = breakpoints()
    return width.value < b.mobile ? 'mobile' : width.value < b.tablet ? 'tablet' : 'desktop'
  })
  return { width, breakpoint }
}
