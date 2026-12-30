import type { SchedulerEvent, SchedulerEventDraft, SchedulerRecurrence } from '../types/events'
import type { SchedulerResource } from '../types/resources'
import type { SchedulerExtraColumn } from '../types/scheduler'
import type { SchedulerCell } from '../utils/csv'
import { addDaysToDateString } from '../utils/date'
import { getEventCategories, getEventField, getEventResourceIds } from '../utils/event'
import { dayFromString, dayFromYmd, dayToString, dowOf, wallPointOf } from './days'
import { formatHours } from './hours'
import type { EventInstance } from './normalize'
import type { Zone } from './zone'

/** Columns of exported files and of the import template. */
export const TRANSFER_COLUMNS = [
  'title',
  'resource',
  'date',
  'start',
  'end',
  'status',
  'category',
  'location',
  'description',
  'repeat',
  'repeatUntil',
] as const
export type TransferColumn = (typeof TRANSFER_COLUMNS)[number]
export type TransferLabels = Record<TransferColumn | 'hours', string>

/** English names always work, whatever language the scheduler is shown in. */
const ALIASES: Record<TransferColumn, string[]> = {
  title: ['title', 'name', 'participant', 'client', 'customer', 'event'],
  resource: ['resource', 'assigned to', 'worker', 'staff', 'employee'],
  date: ['date', 'day'],
  start: ['start', 'start time', 'from'],
  end: ['end', 'end time', 'finish', 'to'],
  status: ['status'],
  category: ['category'],
  location: ['location', 'address'],
  description: ['description', 'note', 'notes'],
  repeat: ['repeat'],
  repeatUntil: ['repeat until', 'until'],
}

/** Excel's day 0 as days before 1970-01-01. */
const EXCEL_EPOCH = 25569
const pad = (n: number) => String(n).padStart(2, '0')
const time = (minutes: number) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`
const normal = (value: SchedulerCell | undefined) =>
  String(value ?? '')
    .trim()
    .toLowerCase()

/** `YYYY-MM-DD` from ISO text, day-first text (`31/12/2026`) or an Excel date. */
export function parseDateCell(cell: SchedulerCell): string | null {
  if (typeof cell === 'number')
    return cell >= 1 ? dayToString(Math.floor(cell) - EXCEL_EPOCH) : null
  const text = cell.trim()
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(text)
  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(text)
  const parts = iso ? [iso[1], iso[2], iso[3]] : dmy ? [dmy[3], dmy[2], dmy[1]] : null
  if (!parts) return null
  const [year, month, day] = parts.map(Number) as [number, number, number]
  const result = dayToString(dayFromYmd(year < 100 ? 2000 + year : year, month - 1, day))
  // 31/02 would silently become 3 March.
  return Number(result.slice(5, 7)) === month && Number(result.slice(8, 10)) === day ? result : null
}

/** Minutes since midnight from `17:00`, `5:30 pm`, `5pm` or an Excel time. */
export function parseTimeCell(cell: SchedulerCell): number | null {
  if (typeof cell === 'number')
    return cell >= 0 ? Math.round((cell - Math.floor(cell)) * 1440) % 1440 : null
  const m = /^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(?:([ap])\.?m\.?)?$/i.exec(cell.trim())
  if (!m || (m[2] === undefined && !m[3])) return null
  let hour = Number(m[1])
  const minute = Number(m[2] ?? 0)
  if (m[3]) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0)
  }
  return hour < 24 && minute < 60 ? hour * 60 + minute : null
}

const REPEATS: Record<string, Pick<SchedulerRecurrence, 'frequency' | 'interval'>> = {
  daily: { frequency: 'daily' },
  weekly: { frequency: 'weekly' },
  fortnightly: { frequency: 'weekly', interval: 2 },
  '2 weeks': { frequency: 'weekly', interval: 2 },
  monthly: { frequency: 'monthly' },
}

export interface ImportOptions {
  resources: readonly SchedulerResource[]
  labels: TransferLabels
  extraColumns: readonly SchedulerExtraColumn[]
  statuses: ReadonlyArray<{ value: string; label: string }>
  categories: ReadonlyArray<{ value: string; label: string }>
  /** Resource of rows that name none. */
  fallbackResourceId?: string
  required: readonly string[]
  text: {
    noColumns: string
    badDate: string
    badTime: string
    badRepeat: string
    required: (field: string) => string
    unknownResource: (name: string) => string
    unavailable: (name: string) => string
  }
}
export interface ImportProblem {
  /** Row number as shown in the spreadsheet; 0 = the whole file. */
  row: number
  message: string
}

/** Turn spreadsheet rows into event drafts with floating wall-clock times. */
export function rowsToDrafts(rows: readonly SchedulerCell[][], o: ImportOptions) {
  const drafts: Array<{ row: number; draft: SchedulerEventDraft }> = []
  const problems: ImportProblem[] = []
  const headIndex = rows.findIndex((r) => r.some((c) => normal(c)))
  const head = (rows[headIndex] ?? []).map(normal)
  const column = {} as Record<TransferColumn, number>
  for (const key of TRANSFER_COLUMNS)
    column[key] = head.findIndex((h) => h === normal(o.labels[key]) || ALIASES[key].includes(h))
  const extras = o.extraColumns.map((c) => ({
    ...c,
    index: head.findIndex((h) => h === normal(c.label)),
  }))
  if (column.date < 0) return { drafts, problems: [{ row: 0, message: o.text.noColumns }] }

  const findResources = (cell: SchedulerCell): string[] | string => {
    const find = (name: string) => {
      const byTitle = o.resources.filter((r) => normal(r.title) === normal(name))
      // Two workers with the same name can only be told apart by id.
      return (
        o.resources.find((r) => r.id === name.trim()) ?? (byTitle.length === 1 ? byTitle[0] : null)
      )
    }
    const text = String(cell)
    const whole = find(text)
    const names = whole ? [text] : text.split(';').filter((n) => n.trim())
    const ids: string[] = []
    for (const name of names) {
      const resource = find(name)
      if (!resource) return o.text.unknownResource(name.trim())
      if (resource.available === false) return o.text.unavailable(resource.title)
      ids.push(resource.id)
    }
    return ids
  }
  const optionValue = (list: ImportOptions['statuses'], text: string) =>
    list.find((s) => normal(s.value) === normal(text) || normal(s.label) === normal(text))?.value ??
    text

  rows.forEach((cells, index) => {
    if (index <= headIndex || !cells.some((c) => normal(c))) return
    const row = index + 1
    const cell = (key: TransferColumn): SchedulerCell => cells[column[key]] ?? ''
    const text = (key: TransferColumn) => String(cell(key)).trim() || undefined
    const fail = (message: string) => void problems.push({ row, message })

    const date = parseDateCell(cell('date'))
    if (!date) return fail(o.text.badDate)
    const allDay = !text('start') && !text('end')
    const from = allDay ? 0 : parseTimeCell(cell('start'))
    const until = allDay ? 0 : parseTimeCell(cell('end'))
    if (from === null || until === null) return fail(o.text.badTime)
    const title = text('title') ?? ''
    if (!title && o.required.includes('title')) return fail(o.text.required(o.labels.title))

    let ids: string[] = o.fallbackResourceId ? [o.fallbackResourceId] : []
    if (text('resource')) {
      const found = findResources(cell('resource'))
      if (typeof found === 'string') return fail(found)
      ids = found
    }
    if (!ids.length && o.required.includes('resource'))
      return fail(o.text.required(o.labels.resource))

    const draft: SchedulerEventDraft = allDay
      ? { title, start: date, end: addDaysToDateString(date, 1), allDay: true }
      : {
          title,
          start: `${date}T${time(from)}:00`,
          // An end before the start means the next day.
          end: `${until <= from ? addDaysToDateString(date, 1) : date}T${time(until)}:00`,
          allDay: false,
        }
    if (ids.length > 1) draft.resourceIds = ids
    else if (ids.length) draft.resourceId = ids[0]
    if (text('status')) draft.status = optionValue(o.statuses, text('status')!)
    if (text('category')) draft.category = optionValue(o.categories, text('category')!)
    if (text('location')) draft.location = text('location')
    if (text('description')) draft.description = text('description')

    if (text('repeat')) {
      const rule = REPEATS[normal(cell('repeat'))]
      const last = text('repeatUntil') ? parseDateCell(cell('repeatUntil')) : undefined
      if (!rule) return fail(o.text.badRepeat)
      if (last === null || (last && last < date)) return fail(o.text.badDate)
      draft.recurrence = {
        ...rule,
        daysOfWeek: rule.frequency === 'weekly' ? [dowOf(dayFromString(date)!)] : [],
        startRecur: date,
        ...(last ? { endRecur: addDaysToDateString(last, 1) } : {}),
        ...(allDay ? {} : { startTime: time(from), endTime: time(until) }),
      }
    }
    for (const extra of extras) {
      const value = extra.index >= 0 ? String(cells[extra.index] ?? '').trim() : ''
      if (value) draft.extendedProps = { ...draft.extendedProps, [extra.field]: value }
    }
    drafts.push({ row, draft })
  })
  return { drafts, problems }
}

/** One row per occurrence, so an exported repeat lists its real dates. */
export function instancesToRows(
  instances: readonly EventInstance[],
  o: {
    zone: Zone
    labels: TransferLabels
    extraColumns: readonly SchedulerExtraColumn[]
    resourceTitle: (id: string) => string
    statusLabel: (value: string) => string
    categoryLabel: (value: string) => string
  },
): SchedulerCell[][] {
  const columns = TRANSFER_COLUMNS.filter((c) => c !== 'repeat' && c !== 'repeatUntil')
  const rows: SchedulerCell[][] = [
    [...columns.map((c) => o.labels[c]), o.labels.hours, ...o.extraColumns.map((c) => c.label)],
  ]
  const sorted = instances
    .filter(({ event: e }) => e.display !== 'background' && e.display !== 'inverse-background')
    .sort((a, b) => a.start - b.start)
  const clock = (ms: number) => time(Math.floor(wallPointOf(ms, o.zone).minute))
  for (const inst of sorted) {
    const e: SchedulerEvent = inst.event
    rows.push([
      e.title,
      getEventResourceIds(e).map(o.resourceTitle).join('; '),
      dayToString(inst.startDay),
      inst.allDay ? '' : clock(inst.start),
      inst.allDay ? '' : clock(inst.end),
      e.status ? o.statusLabel(e.status) : '',
      getEventCategories(e).map(o.categoryLabel).join('; '),
      e.location ?? '',
      e.description ?? '',
      inst.allDay ? '' : Number(formatHours((inst.end - inst.start) / 3_600_000)),
      ...o.extraColumns.map((c) => String(getEventField(e, c.field) ?? '')),
    ])
  }
  return rows
}

/** Example file: the header plus rows showing a normal, an unassigned and a repeating booking. */
export function templateRows(
  day: number,
  o: {
    labels: TransferLabels
    extraColumns: readonly SchedulerExtraColumn[]
    resourceTitles: readonly string[]
    status?: string
    category?: string
  },
): SchedulerCell[][] {
  const [first = '', second = first] = o.resourceTitles
  const row = (values: Partial<Record<TransferColumn, string>>) => [
    ...TRANSFER_COLUMNS.map((c) => values[c] ?? ''),
    ...o.extraColumns.map((c) => c.example ?? ''),
  ]
  const common = { status: o.status, category: o.category }
  return [
    [...TRANSFER_COLUMNS.map((c) => o.labels[c]), ...o.extraColumns.map((c) => c.label)],
    row({
      ...common,
      title: 'Mary Smith',
      resource: first,
      date: dayToString(day + 1),
      start: '09:00',
      end: '11:00',
      location: '1 Example St',
      description: 'Morning support',
    }),
    row({
      ...common,
      title: 'John Brown',
      date: dayToString(day + 2),
      start: '13:00',
      end: '15:30',
      description: 'Nobody assigned yet',
    }),
    row({
      ...common,
      title: 'Anna Lee',
      resource: second,
      date: dayToString(day + 3),
      start: '17:00',
      end: '19:00',
      repeat: 'weekly',
      repeatUntil: dayToString(day + 87),
    }),
  ]
}
