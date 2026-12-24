import { ref } from 'vue'

export function useLog(limit = 30) {
  const entries = ref<Array<{ id: number; name: string; detail: string }>>([])
  let id = 0
  function log(name: string, detail = '') {
    entries.value = [{ id: ++id, name, detail }, ...entries.value].slice(0, limit)
  }
  return { entries, log }
}
