import type { SchedulerCell } from './csv'

/** Minimal .xlsx reader and writer (first sheet, plain values), so no dependency is needed. */

const MAX_UNPACKED = 40 * 1024 * 1024

let crcTable: Uint32Array | undefined
function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c
    }
  }
  let crc = ~0
  for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  return ~crc >>> 0
}

/** Uncompressed zip archive. */
function zip(files: Array<[name: string, content: string]>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder()
  const entries = files.map(([name, content]) => {
    const data = encoder.encode(content)
    return { name: encoder.encode(name), data, crc: crc32(data), offset: 0 }
  })
  const size = entries.reduce((s, e) => s + 76 + 2 * e.name.length + e.data.length, 22)
  const out = new Uint8Array(size)
  const view = new DataView(out.buffer)
  let p = 0
  const header = (e: (typeof entries)[number], central: boolean) => {
    view.setUint32(p, central ? 0x02014b50 : 0x04034b50, true)
    p += 4
    if (central) {
      view.setUint16(p, 20, true)
      p += 2
    }
    view.setUint16(p, 20, true) // version needed
    view.setUint16(p + 2, 0x0800, true) // UTF-8 names
    view.setUint16(p + 8, 0x21, true) // date: 1980-01-01
    view.setUint32(p + 10, e.crc, true)
    view.setUint32(p + 14, e.data.length, true)
    view.setUint32(p + 18, e.data.length, true)
    view.setUint16(p + 22, e.name.length, true)
    p += 26
    if (central) {
      view.setUint32(p + 10, e.offset, true)
      p += 14
    }
    out.set(e.name, p)
    p += e.name.length
  }
  for (const e of entries) {
    e.offset = p
    header(e, false)
    out.set(e.data, p)
    p += e.data.length
  }
  const start = p
  for (const e of entries) header(e, true)
  const length = p - start
  view.setUint32(p, 0x06054b50, true)
  view.setUint16(p + 8, entries.length, true)
  view.setUint16(p + 10, entries.length, true)
  view.setUint32(p + 12, length, true)
  view.setUint32(p + 16, start, true)
  return out
}

export function escapeXml(text: string): string {
  return (
    text
      // Characters XML 1.0 does not allow at all.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  )
}

function columnName(index: number): string {
  let name = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  return name
}

/** Workbook with one sheet; the first row is a bold header. */
export function writeXlsx(rows: ReadonlyArray<readonly SchedulerCell[]>): Uint8Array<ArrayBuffer> {
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const pkg = 'http://schemas.openxmlformats.org/package/2006'
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  const widths = (rows[0] ?? []).map((_, c) =>
    Math.min(40, Math.max(10, ...rows.slice(0, 200).map((r) => String(r[c] ?? '').length + 2))),
  )
  const cell = (value: SchedulerCell, r: number, c: number) => {
    const ref = `r="${columnName(c)}${r + 1}"${r === 0 ? ' s="1"' : ''}`
    return typeof value === 'number'
      ? `<c ${ref}><v>${value}</v></c>`
      : value === ''
        ? ''
        : `<c ${ref} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`
  }
  const sheet = rows
    .map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cell(v, r, c)).join('')}</row>`)
    .join('')
  const cols = widths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('')
  const font = (bold: string) => `<font>${bold}<sz val="11"/><name val="Calibri"/></font>`
  return zip([
    [
      '[Content_Types].xml',
      `${xml}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`,
    ],
    [
      '_rels/.rels',
      `${xml}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      'xl/workbook.xml',
      `${xml}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Schedule" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `${xml}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    ],
    [
      'xl/styles.xml',
      `${xml}<styleSheet xmlns="${main}"><fonts count="2">${font('')}${font('<b/>')}</fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ],
    [
      'xl/worksheets/sheet1.xml',
      `${xml}<worksheet xmlns="${main}">${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${sheet}</sheetData></worksheet>`,
    ],
  ])
}

async function inflate(data: Uint8Array<ArrayBuffer>, budget: number): Promise<Uint8Array> {
  const stream = new DecompressionStream('deflate-raw')
  const writer = stream.writable.getWriter()
  // Errors surface through the reader below.
  void writer.write(data).catch(() => undefined)
  void writer.close().catch(() => undefined)
  const reader = stream.readable.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > budget) {
      void reader.cancel().catch(() => undefined)
      throw new Error('The file is too large.')
    }
    chunks.push(value)
  }
  const out = new Uint8Array(size)
  let p = 0
  for (const chunk of chunks) {
    out.set(chunk, p)
    p += chunk.length
  }
  return out
}

/** Reader for the entries of a zip archive. */
function unzip(bytes: Uint8Array<ArrayBuffer>) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = bytes.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('Not an .xlsx file.')
  const entries = new Map<string, { method: number; size: number; offset: number }>()
  const decoder = new TextDecoder()
  let p = view.getUint32(end + 16, true)
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const nameLength = view.getUint16(p + 28, true)
    entries.set(decoder.decode(bytes.subarray(p + 46, p + 46 + nameLength)), {
      method: view.getUint16(p + 10, true),
      size: view.getUint32(p + 20, true),
      offset: view.getUint32(p + 42, true),
    })
    p += 46 + nameLength + view.getUint16(p + 30, true) + view.getUint16(p + 32, true)
  }
  let budget = MAX_UNPACKED
  return async (name: string): Promise<Document | null> => {
    const e = entries.get(name)
    if (!e) return null
    const start =
      e.offset + 30 + view.getUint16(e.offset + 26, true) + view.getUint16(e.offset + 28, true)
    const raw = bytes.slice(start, start + e.size)
    if (e.method !== 0 && e.method !== 8) throw new Error('Not an .xlsx file.')
    const data = e.method === 8 ? await inflate(raw, budget) : raw
    budget -= data.length
    if (budget < 0) throw new Error('The file is too large.')
    return new DOMParser().parseFromString(decoder.decode(data), 'application/xml')
  }
}

const all = (node: Document | Element, name: string) => [...node.getElementsByTagNameNS('*', name)]
/** Text of an item, without phonetic hints. */
const textOf = (node: Element) =>
  all(node, 't')
    .filter((t) => t.parentElement?.localName !== 'rPh')
    .map((t) => t.textContent ?? '')
    .join('')

/** Rows of the first sheet. Dates stay Excel serial numbers of the 1900 system. */
export async function readXlsx(input: ArrayBuffer): Promise<SchedulerCell[][]> {
  const read = unzip(new Uint8Array(input))
  const workbook = await read('xl/workbook.xml')
  if (!workbook) throw new Error('Not an .xlsx file.')
  const relId = [...(all(workbook, 'sheet')[0]?.attributes ?? [])].find(
    (a) => a.localName === 'id',
  )?.value
  const rels = await read('xl/_rels/workbook.xml.rels')
  const target =
    rels &&
    all(rels, 'Relationship')
      .find((r) => r.getAttribute('Id') === relId)
      ?.getAttribute('Target')
  const path = target
    ? target.startsWith('/')
      ? target.slice(1)
      : `xl/${target}`
    : 'xl/worksheets/sheet1.xml'
  const sheet = await read(path)
  if (!sheet) throw new Error('Not an .xlsx file.')
  const sharedDoc = await read('xl/sharedStrings.xml')
  const shared = sharedDoc ? all(sharedDoc, 'si').map(textOf) : []
  const flag = all(workbook, 'workbookPr')[0]?.getAttribute('date1904')
  // Old Mac workbooks count days from 1904. Only day-sized numbers are dates.
  const shift = (n: number) => ((flag === '1' || flag === 'true') && n >= 1 ? n + 1462 : n)

  const rows: SchedulerCell[][] = []
  for (const row of all(sheet, 'row')) {
    const cells: SchedulerCell[] = []
    for (const c of all(row, 'c')) {
      let column = cells.length
      const letters = /^[A-Z]{1,3}/.exec(c.getAttribute('r') ?? '')?.[0]
      if (letters) {
        column = 0
        for (const l of letters) column = column * 26 + l.charCodeAt(0) - 64
        column--
      }
      const type = c.getAttribute('t')
      const value = all(c, 'v')[0]?.textContent ?? ''
      while (cells.length < column) cells.push('')
      cells[column] =
        type === 's'
          ? (shared[Number(value)] ?? '')
          : type === 'inlineStr'
            ? textOf(c)
            : (type === null || type === 'n') && value !== ''
              ? shift(Number(value))
              : value
    }
    rows.push(cells)
  }
  return rows
}
