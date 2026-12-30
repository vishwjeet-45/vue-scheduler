import { describe, expect, it } from 'vitest'
import {
  parseDateCell,
  parseTimeCell,
  rowsToDrafts,
  templateRows,
  type ImportOptions,
} from '../../src/engine/transfer'
import { dayFromString } from '../../src/engine/days'
import { parseCsv, toCsv } from '../../src/utils/csv'
import { readXlsx, writeXlsx } from '../../src/utils/xlsx'

const labels = {
  title: 'Title',
  resource: 'Assigned to',
  date: 'Date',
  start: 'Start',
  end: 'End',
  status: 'Status',
  category: 'Category',
  location: 'Location',
  description: 'Description',
  repeat: 'Repeat',
  repeatUntil: 'Repeat until',
  hours: 'Hours',
}
const options: ImportOptions = {
  labels,
  resources: [
    { id: 'w1', title: 'Asha' },
    { id: 'w2', title: 'Ben' },
    { id: 'w3', title: 'Sam' },
    { id: 'w4', title: 'Sam' },
    { id: 'w5', title: 'Liam', available: false },
  ],
  extraColumns: [{ field: 'phone', label: 'Phone', example: '0400 000 000' }],
  statuses: [{ value: 'ok', label: 'Confirmed' }],
  categories: [],
  required: [],
  text: {
    noColumns: 'no columns',
    badDate: 'bad date',
    badTime: 'bad time',
    badRepeat: 'bad repeat',
    required: (f) => `${f} required`,
    unknownResource: (n) => `unknown ${n}`,
    unavailable: (n) => `unavailable ${n}`,
  },
}

describe('CSV', () => {
  it('round-trips quotes, line breaks, umlauts and formula-like text', () => {
    const rows = [
      ['a', 'b;c', 'say "hi"'],
      ['line\nbreak', '=1+1', 'Zoë, हिन्दी'],
      ['-5', '', '@x'],
    ]
    const csv = toCsv(rows)
    expect(csv).toContain("'=1+1")
    expect(parseCsv(csv)).toEqual(rows)
  })
  it('detects semicolons and tabs', () => {
    expect(parseCsv('a;b\r\n1,5;2')).toEqual([
      ['a', 'b'],
      ['1,5', '2'],
    ])
    expect(parseCsv('a\tb\n1\t2\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })
})

it('xlsx round-trips text and numbers', async () => {
  const rows = [
    ['Name', 'Hours'],
    ['Zoë <&> "हिन्दी"', 7.5],
    ['=SUM(A1)', 0],
  ]
  expect(await readXlsx(writeXlsx(rows).buffer)).toEqual(rows)
  await expect(readXlsx(new TextEncoder().encode('PK not a zip').buffer)).rejects.toThrow()
})

describe('cells', () => {
  it('reads dates', () => {
    expect(parseDateCell('2026-12-31')).toBe('2026-12-31')
    expect(parseDateCell('31/12/2026')).toBe('2026-12-31')
    expect(parseDateCell('1.2.27')).toBe('2027-02-01')
    expect(parseDateCell(46387)).toBe('2026-12-31')
    expect(parseDateCell('31/02/2026')).toBeNull()
    expect(parseDateCell('12/31/2026')).toBeNull()
    expect(parseDateCell('soon')).toBeNull()
  })
  it('reads times', () => {
    const cases: Array<[string | number, number | null]> = [
      ['17:00', 1020],
      ['9:05:00', 545],
      ['5:30 pm', 1050],
      ['12 AM', 0],
      ['12pm', 720],
      [0.375, 540],
      [46387.5, 720],
      ['25:00', null],
      ['17', null],
      ['', null],
    ]
    for (const [cell, minutes] of cases) expect(parseTimeCell(cell), String(cell)).toBe(minutes)
  })
})

describe('rowsToDrafts', () => {
  const head = ['Participant', 'Worker', 'Date', 'Start', 'End', 'Status', 'Repeat', 'Phone']
  const run = (rows: Array<Array<string | number>>, patch: Partial<ImportOptions> = {}) =>
    rowsToDrafts([head, ...rows], { ...options, ...patch })

  it('builds events, using the chosen worker for rows without one', () => {
    const { drafts, problems } = run(
      [
        ['Mary', 'asha', '2027-01-04', '17:00', '19:00', 'confirmed', '', '123'],
        ['Tom', '', 46387, 0.75, 0.25],
        [],
        ['Trip', 'Asha; Ben', '2027-01-04', '', ''],
        ['Weekly', 'w2', '2027-01-04', '9:00', '10:00', '', 'Fortnightly'],
      ],
      { fallbackResourceId: 'w2' },
    )
    expect(problems).toEqual([])
    expect(drafts.map((d) => d.row)).toEqual([2, 3, 5, 6])
    expect(drafts[0]!.draft).toEqual({
      title: 'Mary',
      start: '2027-01-04T17:00:00',
      end: '2027-01-04T19:00:00',
      allDay: false,
      resourceId: 'w1',
      status: 'ok',
      extendedProps: { phone: '123' },
    })
    // Overnight.
    expect(drafts[1]!.draft).toMatchObject({
      start: '2026-12-31T18:00:00',
      end: '2027-01-01T06:00:00',
      resourceId: 'w2',
    })
    expect(drafts[2]!.draft).toMatchObject({ allDay: true, resourceIds: ['w1', 'w2'] })
    expect(drafts[3]!.draft.recurrence).toMatchObject({ interval: 2, daysOfWeek: [1] })
  })
  it('explains every row it cannot use', () => {
    const { drafts, problems } = run(
      [
        ['A', 'Nobody', '2027-01-04', '9:00', '10:00'],
        ['B', 'Sam', '2027-01-04', '9:00', '10:00'],
        ['C', 'Liam', '2027-01-04', '9:00', '10:00'],
        ['D', '', 'x', '9:00', '10:00'],
        ['E', '', '2027-01-04', '9:00', ''],
        ['', '', '2027-01-04', '9:00', '10:00'],
        ['G', '', '2027-01-04', '9:00', '10:00', '', 'yearly'],
      ],
      { required: ['title'] },
    )
    expect(drafts).toEqual([])
    expect(problems.map((p) => `${p.row} ${p.message}`)).toEqual([
      '2 unknown Nobody',
      '3 unknown Sam',
      '4 unavailable Liam',
      '5 bad date',
      '6 bad time',
      '7 Title required',
      '8 bad repeat',
    ])
    expect(rowsToDrafts([['x']], options).problems).toEqual([{ row: 0, message: 'no columns' }])
  })
  it('imports its own example file completely', () => {
    const rows = templateRows(dayFromString('2027-01-01')!, {
      labels,
      extraColumns: options.extraColumns,
      resourceTitles: ['Asha', 'Ben'],
      status: 'Confirmed',
    })
    const { drafts, problems } = rowsToDrafts(parseCsv(toCsv(rows)), options)
    expect(problems).toEqual([])
    expect(drafts).toHaveLength(3)
    expect(drafts[1]!.draft.resourceId).toBeUndefined()
    expect(drafts[2]!.draft.recurrence).toBeDefined()
  })
})
