/** A spreadsheet cell: text, or a number (Excel stores dates and times as numbers). */
export type SchedulerCell = string | number

/** Parse CSV text. Detects `,`, `;` and tab; supports quoted cells with line breaks. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '')
  const head = text.slice(0, text.search(/[\r\n]|$/))
  const delimiter = [',', ';', '\t'].reduce((best, d) =>
    head.split(d).length > head.split(best).length ? d : best,
  )
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endRow = () => {
    row.push(cell)
    rows.push(row)
    row = []
    cell = ''
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
    } else if (c === '"' && cell === '') quoted = true
    else if (c === delimiter) {
      row.push(cell)
      cell = ''
    } else if (c === '\n') endRow()
    else if (c === '\r') {
      if (text[i + 1] !== '\n') endRow()
    } else cell += c
  }
  if (cell !== '' || row.length) endRow()
  // Undo the formula guard of `toCsv`.
  return rows.map((r) => r.map((v) => (/^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v)))
}

/**
 * CSV with a byte-order mark, so Excel reads it as UTF-8. Text that a
 * spreadsheet would run as a formula is prefixed with an apostrophe.
 */
export function toCsv(rows: ReadonlyArray<readonly SchedulerCell[]>): string {
  const escape = (value: SchedulerCell) => {
    let text = String(value)
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
    return /[",;\t\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  return `\uFEFF${rows.map((r) => r.map(escape).join(',')).join('\r\n')}\r\n`
}
