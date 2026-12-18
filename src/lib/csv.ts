/** RFC 4180 CSV. Prefixes formula-trigger chars to block spreadsheet injection. BOM so Excel reads UTF-8. */
const cell = (v: unknown) => {
  let s = Array.isArray(v) ? v.join('; ') : String(v ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// `sep=,` forces Excel to split on commas even when the OS list separator is ";" (e.g. Indonesian locale).
export const toCsv = (headers: string[], rows: unknown[][]) =>
  '\uFEFFsep=,\r\n' + [headers, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')

export function download(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
