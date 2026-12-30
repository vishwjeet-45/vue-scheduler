import type { SchedulerCell } from './csv'
import { escapeXml } from './xlsx'

/** Offer data as a file download. */
export function downloadFile(name: string, data: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Print a table through a hidden frame, so the page itself stays as it is. */
export function printTable(title: string, rows: ReadonlyArray<readonly SchedulerCell[]>): void {
  const [head = [], ...body] = rows
  const line = (cells: readonly SchedulerCell[], tag: 'th' | 'td') =>
    `<tr>${cells.map((c) => `<${tag}>${escapeXml(String(c))}</${tag}>`).join('')}</tr>`
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.setAttribute('data-vsch-print', '')
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0'
  frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeXml(title)}</title><style>
body{font:12px system-ui,sans-serif;color:#000}h1{font-size:16px}table{width:100%;border-collapse:collapse}
th,td{border:1px solid #999;padding:4px 6px;text-align:start;vertical-align:top}thead{display:table-header-group}tr{break-inside:avoid}
</style></head><body><h1>${escapeXml(title)}</h1><table><thead>${line(head, 'th')}</thead><tbody>${body.map((r) => line(r, 'td')).join('')}</tbody></table></body></html>`
  frame.onload = () => {
    const view = frame.contentWindow
    if (!view) return frame.remove()
    view.onafterprint = () => setTimeout(() => frame.remove(), 0)
    view.focus()
    view.print()
  }
  document.body.append(frame)
}
