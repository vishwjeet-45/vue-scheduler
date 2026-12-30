<script setup lang="ts">
import { ref, watch } from 'vue'
import { useLabels } from '../core/labels'
import type { ImportProblem } from '../engine/transfer'
import type { SchedulerEventDraft } from '../types/events'
import type { SchedulerSelectOption } from '../types/scheduler'
import { parseCsv, type SchedulerCell } from '../utils/csv'
import { readXlsx } from '../utils/xlsx'
import SchedulerDialog from './SchedulerDialog.vue'
import SchedulerSelect from './SchedulerSelect.vue'

/** Import dialog: choose a CSV / Excel file, check the rows, then import the valid ones. */
const props = defineProps<{
  open: boolean
  resources: SchedulerSelectOption[]
  /** Preselected resource for rows without one. */
  resourceId: string
  saving: boolean
  check: (
    rows: SchedulerCell[][],
    resourceId: string,
  ) => { drafts: SchedulerEventDraft[]; problems: ImportProblem[] }
}>()
const emit = defineEmits<{
  close: []
  import: [drafts: SchedulerEventDraft[], skipped: number]
  example: [format: 'csv' | 'xlsx']
}>()
const { t } = useLabels()

const MAX_ROWS = 2000
const MAX_MB = 5
const SHOWN = 50

const resource = ref('')
const rows = ref<SchedulerCell[][] | null>(null)
const error = ref('')
const reading = ref(false)
const result = ref<ReturnType<typeof props.check> | null>(null)
let latest = 0

watch(
  () => props.open,
  (open) => {
    if (!open) return
    resource.value = props.resourceId
    rows.value = null
    result.value = null
    error.value = ''
  },
  { immediate: true },
)
watch([rows, resource], () => {
  result.value = rows.value && props.check(rows.value, resource.value)
})

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  const request = ++latest
  rows.value = null
  error.value = ''
  if (!file) return
  const tooLarge = () => (error.value = t('importTooLarge', { rows: MAX_ROWS, size: MAX_MB }))
  if (file.size > MAX_MB * 1024 * 1024) return tooLarge()
  reading.value = true
  try {
    const data = await file.arrayBuffer()
    // Every .xlsx is a zip archive, which starts with "PK".
    const head = new Uint8Array(data, 0, Math.min(2, data.byteLength))
    const excel = head[0] === 0x50 && head[1] === 0x4b
    // An old .xls or another binary file is not text.
    const table = excel
      ? await readXlsx(data)
      : parseCsv(new TextDecoder('utf-8', { fatal: true }).decode(data))
    if (request !== latest) return
    if (table.length > MAX_ROWS + 1) tooLarge()
    else rows.value = table
  } catch {
    if (request === latest) error.value = t('importFailed')
  } finally {
    if (request === latest) reading.value = false
  }
}
</script>

<template>
  <SchedulerDialog
    :open="open"
    :title="t('import')"
    :close-label="t('close')"
    :dismissible="!saving"
    @close="!saving && emit('close')"
  >
    <div class="vsch-form vsch-import">
      <p class="vsch-import__hint">{{ t('importHint') }}</p>
      <div class="vsch-import__examples">
        <button
          type="button"
          class="vsch-btn"
          data-action="example-csv"
          @click="emit('example', 'csv')"
        >
          {{ t('exampleCsv') }}
        </button>
        <button
          type="button"
          class="vsch-btn"
          data-action="example-xlsx"
          @click="emit('example', 'xlsx')"
        >
          {{ t('exampleExcel') }}
        </button>
      </div>
      <div v-if="resources.length > 1" class="vsch-field">
        <label class="vsch-label" for="vsch-import-resource">{{ t('importResource') }}</label>
        <SchedulerSelect id="vsch-import-resource" v-model="resource" :options="resources" />
      </div>
      <div class="vsch-field">
        <label class="vsch-label" for="vsch-import-file">{{ t('importFile') }}</label>
        <input
          id="vsch-import-file"
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          :disabled="saving"
          @change="onFile"
        />
      </div>
      <p v-if="error" class="vsch-alert vsch-alert--danger" role="alert">{{ error }}</p>
      <div v-if="result" role="status">
        <p class="vsch-import__ready">{{ t('importReady', { count: result.drafts.length }) }}</p>
        <template v-if="result.problems.length">
          <p>{{ t('importProblems', { count: result.problems.length }) }}</p>
          <ul class="vsch-import__problems">
            <li v-for="(p, i) in result.problems.slice(0, SHOWN)" :key="i">
              <b v-if="p.row">{{ t('importRow', { row: p.row }) }}:</b> {{ p.message }}
            </li>
            <li v-if="result.problems.length > SHOWN">
              {{ t('moreEvents', { count: result.problems.length - SHOWN }) }}
            </li>
          </ul>
        </template>
      </div>
    </div>
    <template #footer>
      <span class="vsch-spacer" />
      <button type="button" class="vsch-btn" :disabled="saving" @click="emit('close')">
        {{ t('cancel') }}
      </button>
      <button
        type="button"
        class="vsch-btn vsch-btn--primary"
        data-action="confirm-import"
        :disabled="saving || reading || !result?.drafts.length"
        :aria-busy="saving"
        @click="result && emit('import', result.drafts, result.problems.length)"
      >
        {{ saving ? t('saving') : t('import') }}
      </button>
    </template>
  </SchedulerDialog>
</template>
