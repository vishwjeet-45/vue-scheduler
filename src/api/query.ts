import type { SchedulerQueryParams } from '../types/api'

/** Serialise query params. Arrays repeat the key (`a=1&a=2`); null/undefined are skipped. */
export function buildQueryString(params: SchedulerQueryParams | undefined): string {
  if (!params) return ''
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue
    if (Array.isArray(value)) value.forEach((item) => search.append(key, String(item)))
    else search.append(key, String(value))
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}

/** Join a base URL and a path without doubling or dropping slashes. Absolute URLs are kept as-is. */
export function joinUrl(baseURL: string | undefined, url: string): string {
  if (!baseURL || /^[a-z][a-z\d+\-.]*:\/\//i.test(url)) return url
  return `${baseURL.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`
}

/** Replace `:name` / `{name}` placeholders with URL-encoded values. */
export function interpolatePath(template: string, values: Record<string, string | number>): string {
  return template.replace(/:(\w+)|\{(\w+)\}/g, (match, colon?: string, brace?: string) => {
    const name = (colon ?? brace)!
    return name in values ? encodeURIComponent(String(values[name])) : match
  })
}
