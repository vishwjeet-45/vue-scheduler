<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useLabels } from '../core/labels'
import type { SchedulerValidationErrors } from '../types/api'
import type { SchedulerEventDraft } from '../types/events'
import type { SchedulerResource } from '../types/resources'
import type {
  SchedulerCategoryDefinition,
  SchedulerEventFormConfig,
  SchedulerFormField,
  SchedulerStatusDefinition,
} from '../types/scheduler'
import { addDaysToDateString, addMinutesToInputValue, toInputValue } from '../utils/date'
import { validateEventDraft } from '../utils/validation'
import SchedulerDialog from './SchedulerDialog.vue'

/**
 * Create/edit dialog. Emits `save` with a draft whose dates are wall-clock
 * strings in the calendar timezone (`YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`).
 * Field-level errors from the API can be passed back through `errors`.
 */
const props = withDefaults(
  defineProps<{
    open: boolean
    mode: 'create' | 'edit'
    draft: SchedulerEventDraft | null
    form?: SchedulerEventFormConfig
    statuses?: readonly SchedulerStatusDefinition[]
    categories?: readonly SchedulerCategoryDefinition[]
    resources?: readonly SchedulerResource[]
    /** Server-side validation errors (field → messages). */
    errors?: SchedulerValidationErrors | null
    saving?: boolean
    defaultDuration?: number
  }>(),
  {
    form: () => ({
      fields: ['title', 'start', 'end', 'allDay', 'description'],
      required: ['title', 'start'],
    }),
    statuses: () => [],
    categories: () => [],
    resources: () => [],
    errors: null,
    saving: false,
    defaultDuration: 60,
  },
)
const emit = defineEmits<{ save: [draft: SchedulerEventDraft]; cancel: [] }>()
const { t, messages } = useLabels()
const uid = Math.random().toString(36).slice(2, 8)

const state = reactive({
  title: '',
  allDay: false,
  start: '',
  end: '',
  description: '',
  location: '',
  status: '',
  category: '',
  resourceId: '',
  color: '',
})
const clientErrors = ref<SchedulerValidationErrors>({})

function load() {
  const d = props.draft
  clientErrors.value = {}
  if (!d) return
  const allDay = Boolean(d.allDay)
  state.title = d.title ?? ''
  state.allDay = allDay
  state.start = toInputValue(d.start, allDay)
  // All-day ends are exclusive internally but shown inclusive to people.
  const end = toInputValue(d.end ?? null, allDay)
  state.end = allDay && end ? addDaysToDateString(end, -1) : end
  state.description = d.description ?? ''
  state.location = d.location ?? ''
  state.status = d.status ?? ''
  state.category = d.category ?? ''
  state.resourceId = d.resourceId ?? d.resourceIds?.[0] ?? ''
  state.color = d.backgroundColor ?? ''
}
watch(
  () => [props.open, props.draft],
  () => props.open && load(),
  { immediate: true },
)

watch(
  () => state.allDay,
  (allDay, was) => {
    if (allDay === was) return
    if (allDay) {
      state.start = state.start.slice(0, 10)
      state.end = state.end.slice(0, 10)
    } else {
      state.start = state.start ? `${state.start.slice(0, 10)}T09:00` : ''
      state.end = state.start ? addMinutesToInputValue(state.start, props.defaultDuration) : ''
    }
  },
)

const has = (field: SchedulerFormField) => props.form.fields.includes(field)
const isRequired = (field: SchedulerFormField) => props.form.required.includes(field)
const errorsFor = (field: string) => [
  ...(clientErrors.value[field] ?? []),
  ...(props.errors?.[field] ?? []),
]
const fieldId = (field: string) => `vsch-${uid}-${field}`

const unknownServerErrors = computed(() => {
  const known = new Set<string>([
    'title',
    'start',
    'end',
    'allDay',
    'description',
    'location',
    'status',
    'category',
    'resource',
    'resourceId',
    'color',
  ])
  return Object.entries(props.errors ?? {})
    .filter(([k]) => !known.has(k))
    .flatMap(([, v]) => v)
})

function buildDraft(): SchedulerEventDraft {
  const base: SchedulerEventDraft = { ...(props.draft ?? { title: '', start: '' }) }
  const draft: SchedulerEventDraft = {
    ...base,
    title: state.title.trim(),
    allDay: state.allDay,
    start: state.start,
    end: state.end ? (state.allDay ? addDaysToDateString(state.end, 1) : state.end) : null,
  }
  if (has('description')) draft.description = state.description || undefined
  if (has('location')) draft.location = state.location || undefined
  if (has('status')) draft.status = state.status || undefined
  if (has('category')) draft.category = state.category || undefined
  if (has('resource')) {
    draft.resourceId = state.resourceId || undefined
    if (state.resourceId) delete draft.resourceIds
  }
  if (has('color')) draft.backgroundColor = state.color || undefined
  return draft
}

function submit() {
  const draft = buildDraft()
  // Validate the inclusive end people typed, not the exclusive stored one.
  const check = { ...draft, end: state.end || null }
  clientErrors.value = validateEventDraft(check, props.form, messages.value)
  if (Object.keys(clientErrors.value).length) {
    const first = Object.keys(clientErrors.value)[0]
    document.getElementById(fieldId(first === 'resource' ? 'resource' : first!))?.focus()
    return
  }
  emit('save', draft)
}

const startType = computed(() => (state.allDay ? 'date' : 'datetime-local'))
</script>

<template>
  <SchedulerDialog
    :open="open"
    :title="mode === 'create' ? t('createEvent') : t('editEvent')"
    :close-label="t('close')"
    :dismissible="!saving"
    @close="emit('cancel')"
  >
    <form class="vsch-form" novalidate @submit.prevent="submit">
      <p
        v-if="unknownServerErrors.length || (errors && Object.keys(errors).length)"
        class="vsch-alert vsch-alert--danger"
        role="alert"
      >
        {{ t('validationFailed') }}
        <template v-for="(msg, i) in unknownServerErrors" :key="i"><br />{{ msg }}</template>
      </p>

      <div v-if="has('title')" class="vsch-field">
        <label class="vsch-label" :for="fieldId('title')"
          >{{ t('fieldTitle') }}<span v-if="isRequired('title')" aria-hidden="true"> *</span></label
        >
        <input
          :id="fieldId('title')"
          v-model="state.title"
          class="vsch-input"
          type="text"
          autofocus
          :required="isRequired('title')"
          :aria-invalid="errorsFor('title').length > 0"
          :aria-describedby="errorsFor('title').length ? `${fieldId('title')}-err` : undefined"
        />
        <p
          v-if="errorsFor('title').length"
          :id="`${fieldId('title')}-err`"
          class="vsch-field__error"
        >
          {{ errorsFor('title').join(' ') }}
        </p>
      </div>

      <label v-if="has('allDay')" class="vsch-check">
        <input v-model="state.allDay" type="checkbox" />
        <span>{{ t('fieldAllDay') }}</span>
      </label>

      <div class="vsch-form__row">
        <div v-if="has('start')" class="vsch-field">
          <label class="vsch-label" :for="fieldId('start')"
            >{{ t('fieldStart')
            }}<span v-if="isRequired('start')" aria-hidden="true"> *</span></label
          >
          <input
            :id="fieldId('start')"
            v-model="state.start"
            class="vsch-input"
            :type="startType"
            :aria-invalid="errorsFor('start').length > 0"
            :aria-describedby="errorsFor('start').length ? `${fieldId('start')}-err` : undefined"
          />
          <p
            v-if="errorsFor('start').length"
            :id="`${fieldId('start')}-err`"
            class="vsch-field__error"
          >
            {{ errorsFor('start').join(' ') }}
          </p>
        </div>
        <div v-if="has('end')" class="vsch-field">
          <label class="vsch-label" :for="fieldId('end')"
            >{{ t('fieldEnd') }}<span v-if="isRequired('end')" aria-hidden="true"> *</span></label
          >
          <input
            :id="fieldId('end')"
            v-model="state.end"
            class="vsch-input"
            :type="startType"
            :aria-invalid="errorsFor('end').length > 0"
            :aria-describedby="errorsFor('end').length ? `${fieldId('end')}-err` : undefined"
          />
          <p v-if="errorsFor('end').length" :id="`${fieldId('end')}-err`" class="vsch-field__error">
            {{ errorsFor('end').join(' ') }}
          </p>
        </div>
      </div>

      <div class="vsch-form__row">
        <div v-if="has('status') && statuses.length" class="vsch-field">
          <label class="vsch-label" :for="fieldId('status')">{{ t('fieldStatus') }}</label>
          <select
            :id="fieldId('status')"
            v-model="state.status"
            class="vsch-input vsch-select"
            :aria-invalid="errorsFor('status').length > 0"
          >
            <option value="">{{ t('noneOption') }}</option>
            <option v-for="s in statuses" :key="s.value" :value="s.value">{{ s.label }}</option>
          </select>
          <p v-if="errorsFor('status').length" class="vsch-field__error">
            {{ errorsFor('status').join(' ') }}
          </p>
        </div>
        <div v-if="has('category') && categories.length" class="vsch-field">
          <label class="vsch-label" :for="fieldId('category')">{{ t('fieldCategory') }}</label>
          <select :id="fieldId('category')" v-model="state.category" class="vsch-input vsch-select">
            <option value="">{{ t('noneOption') }}</option>
            <option v-for="c in categories" :key="c.value" :value="c.value">{{ c.label }}</option>
          </select>
        </div>
      </div>

      <div v-if="has('resource') && resources.length" class="vsch-field">
        <label class="vsch-label" :for="fieldId('resource')"
          >{{ t('fieldResource')
          }}<span v-if="isRequired('resource')" aria-hidden="true"> *</span></label
        >
        <select
          :id="fieldId('resource')"
          v-model="state.resourceId"
          class="vsch-input vsch-select"
          :aria-invalid="errorsFor('resource').length + errorsFor('resourceId').length > 0"
        >
          <option value="">{{ t('noneOption') }}</option>
          <option
            v-for="r in resources"
            :key="r.id"
            :value="r.id"
            :disabled="r.available === false"
          >
            {{ r.title }}
          </option>
        </select>
        <p
          v-if="errorsFor('resource').length || errorsFor('resourceId').length"
          class="vsch-field__error"
        >
          {{ [...errorsFor('resource'), ...errorsFor('resourceId')].join(' ') }}
        </p>
      </div>

      <div v-if="has('location')" class="vsch-field">
        <label class="vsch-label" :for="fieldId('location')">{{ t('fieldLocation') }}</label>
        <input
          :id="fieldId('location')"
          v-model="state.location"
          class="vsch-input"
          type="text"
          :aria-invalid="errorsFor('location').length > 0"
        />
        <p v-if="errorsFor('location').length" class="vsch-field__error">
          {{ errorsFor('location').join(' ') }}
        </p>
      </div>

      <div v-if="has('description')" class="vsch-field">
        <label class="vsch-label" :for="fieldId('description')">{{ t('fieldDescription') }}</label>
        <textarea
          :id="fieldId('description')"
          v-model="state.description"
          class="vsch-input vsch-textarea"
          rows="3"
        />
      </div>

      <div v-if="has('color')" class="vsch-field vsch-field--inline">
        <label class="vsch-label" :for="fieldId('color')">{{ t('fieldColor') }}</label>
        <input :id="fieldId('color')" v-model="state.color" class="vsch-color" type="color" />
        <button
          v-if="state.color"
          type="button"
          class="vsch-btn vsch-btn--ghost vsch-btn--sm"
          @click="state.color = ''"
        >
          {{ t('noneOption') }}
        </button>
      </div>

      <div class="vsch-form__actions">
        <button type="button" class="vsch-btn" :disabled="saving" @click="emit('cancel')">
          {{ t('cancel') }}
        </button>
        <button
          type="submit"
          class="vsch-btn vsch-btn--primary"
          data-action="save"
          :disabled="saving"
          :aria-busy="saving"
        >
          {{ saving ? t('saving') : t('save') }}
        </button>
      </div>
    </form>
  </SchedulerDialog>
</template>
