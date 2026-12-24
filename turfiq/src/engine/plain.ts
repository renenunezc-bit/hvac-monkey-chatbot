import type { Msg, Qty } from './msg'

export type Lang = 'en'
export type Units = 'us' | 'metric'
const nf = (lang: Lang, n: number, d: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d }).format(n)
/** label, factor, offset, decimals */
export const UNIT: Record<string, { us: [string, number]; metric: [string, number, number?, number?] }> = {
  in: { us: ['in', 2], metric: ['mm', 0, 25.4] }, gal: { us: ['gal', 0], metric: ['L', 0, 3.78541] }, F: { us: ['°F', 0], metric: ['°C', 0] }, mph: { us: ['mph', 0], metric: ['km/h', 0, 1.60934] },
  sqft: { us: ['sq ft', 0], metric: ['m²', 0, 0.092903] }, lb: { us: ['lb', 1], metric: ['kg', 1, 0.453592] }, lbk: { us: ['lb/1,000 sq ft', 2], metric: ['kg/100 m²', 2, 0.488243] }, psi: { us: ['PSI', 0], metric: ['bar', 1, 0.0689476] },
  gpm: { us: ['GPM', 2], metric: ['L/min', 1, 3.78541] }, inhr: { us: ['in/hr', 2], metric: ['mm/hr', 1, 25.4] }, ft: { us: ['ft', 0], metric: ['m', 1, 0.3048] },
}
export function toUnit(n: number, u: string, units: Units) {
  if (units === 'us' || !UNIT[u]) return n
  if (u === 'F') return ((n - 32) * 5) / 9
  return n * (UNIT[u].metric[2] ?? 1)
}
export function fromUnit(n: number, u: string, units: Units) {
  if (units === 'us' || !UNIT[u]) return n
  if (u === 'F') return (n * 9) / 5 + 32
  return n / (UNIT[u].metric[2] ?? 1)
}
export const unitLabel = (u: string, units: Units) => UNIT[u]?.[units]?.[0] ?? ''
export function fmtQty(x: Qty, lang: Lang, units: Units): string {
  if (x.u === 'date') return fmtDate(String(x.q), lang)
  const n = Number(x.q)
  if (!Number.isFinite(n)) return '--'
  if (x.u === 'pct') return `${nf(lang, n, x.d ?? 0)}%`
  if (x.u === 'usd') return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: x.d ?? 2 }).format(n)
  if (x.u === 'min') return `${nf(lang, n, x.d ?? 0)} min`
  if (x.u === 'n' || x.u === 'hm') return x.u === 'hm' ? String(x.q) : nf(lang, n, x.d ?? 0)
  const d = units === 'us' ? x.d ?? UNIT[x.u].us[1] : UNIT[x.u].metric[1]
  const v = toUnit(n, x.u, units), lab = unitLabel(x.u, units)
  return lab.startsWith('°') ? `${nf(lang, v, d)}${lab}` : `${nf(lang, v, units === 'metric' && x.u === 'in' && v < 10 ? 1 : d)} ${lab}`
}
export function fmtDate(d: string, lang: Lang, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' }).format(new Date(d.slice(0, 10) + 'T12:00:00Z'))
}
export function render(x: Msg, lang: Lang, units: Units): string {
  return x.t.replace(/\{(\w+)\}/g, (_, k) => {
    const v = x.v?.[k]
    if (v == null) return ''
    if (typeof v !== 'object') return String(v)
    return 't' in v ? render(v, lang, units) : fmtQty(v, lang, units)
  })
}
export const renderPlain = render
