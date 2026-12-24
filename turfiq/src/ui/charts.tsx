import { useId, useRef, useState } from 'react'
import { useT } from '../lib/prefs'
import { Table } from './kit'

export interface Series { name: string; color: 1 | 2 | 'turf'; values: (number | null)[] }
const col = (c: Series['color']) => (c === 'turf' ? 'var(--turf)' : `var(--c${c})`)
const nice = (m: number) => { if (m <= 0) return 1; const p = 10 ** Math.floor(Math.log10(m)), f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p }

/** One-axis bar or line chart with hover/tap readout, legend for 2+ series and a table view. */
export function Chart({ title, labels, series, kind = 'bar', fmt, max, mark, height = 170 }: { title: string; labels: string[]; series: Series[]; kind?: 'bar' | 'line'; fmt: (n: number) => string; max?: number; mark?: number; height?: number }) {
  const [hi, setHi] = useState<number | null>(null), [table, setTable] = useState(false), ref = useRef<SVGSVGElement>(null), id = useId(), { t } = useT()
  const W = 640, L = 58, R = 10, T = 10, B = 26, n = labels.length, iw = W - L - R, ih = height - T - B
  const top = max ?? nice(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))) * 1.05), y = (v: number) => T + ih - (v / top) * ih, band = iw / n, x = (i: number) => L + band * (i + 0.5)
  const bw = Math.min(24, (band * 0.72 - 2 * (series.length - 1)) / series.length), every = Math.ceil(n / 7)
  const pick = (e: React.PointerEvent) => { const b = ref.current!.getBoundingClientRect(); const i = Math.floor((((e.clientX - b.left) / b.width) * W - L) / band); setHi(i >= 0 && i < n ? i : null) }
  const empty = series.every((s) => s.values.every((v) => v == null))
  return <figure className="min-w-0" aria-labelledby={id}>
    <figcaption id={id} className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1"><span className="font-semibold">{title}</span>
      {series.length > 1 && series.map((s) => <span key={s.name} className="flex items-center gap-1.5 text-[14px] text-soft"><i className="size-3 rounded-sm" style={{ background: col(s.color) }} />{s.name}</span>)}
      <button className="ml-auto min-h-9 text-[14px] font-semibold text-turfink underline underline-offset-4" onClick={() => setTable(!table)}>{table ? t('Show chart') : t('Show table')}</button></figcaption>
    {empty ? <p className="rounded-xl bg-sunk px-3 py-6 text-center text-soft">{t('No data yet')}</p> : table ? <Table caption={title} head={['', ...series.map((s) => s.name)]} rows={labels.map((l, i) => [l, ...series.map((s) => (s.values[i] == null ? '--' : fmt(s.values[i]!)))])} /> : <>
      <p className="h-6 text-[14px] text-soft" aria-live="off">{hi != null && <><b className="text-ink">{labels[hi]}</b>{series.map((s) => <span key={s.name} className="ml-3">{series.length > 1 && s.name + ' '}<b className="text-ink">{s.values[hi] == null ? '--' : fmt(s.values[hi]!)}</b></span>)}</>}</p>
      <svg ref={ref} viewBox={`0 0 ${W} ${height}`} className="w-full touch-pan-y" role="img" aria-label={title} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHi(null)}>
        {[0, 0.5, 1].map((f) => <g key={f}><line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} stroke="var(--line)" /><text x={L - 8} y={y(top * f) + 5} textAnchor="end" fontSize="15" fill="var(--soft)">{fmt(top * f)}</text></g>)}
        {hi != null && <rect x={L + band * hi} y={T} width={band} height={ih} fill="var(--ink)" opacity=".06" />}
        {mark != null && mark >= 0 && mark < n && <line x1={L + band * mark} x2={L + band * mark} y1={T} y2={T + ih} stroke="var(--soft)" strokeWidth="1.5" strokeDasharray="6 4" />}
        {kind === 'bar' ? series.map((s, k) => s.values.map((v, i) => { if (!v) return null; const h = Math.max(1, (v / top) * ih), r = Math.min(4, h, bw / 2), x0 = x(i) - (series.length * bw + (series.length - 1) * 2) / 2 + k * (bw + 2), y0 = T + ih - h; return <path key={s.name + i} d={`M${x0} ${T + ih}V${y0 + r}Q${x0} ${y0} ${x0 + r} ${y0}H${x0 + bw - r}Q${x0 + bw} ${y0} ${x0 + bw} ${y0 + r}V${T + ih}Z`} fill={col(s.color)} /> }))
          : series.map((s) => { let pen = false; const d = s.values.map((v, i) => { if (v == null) { pen = false; return '' } const c = `${pen ? 'L' : 'M'}${x(i)} ${y(v)}`; pen = true; return c }).join(''); return <g key={s.name}><path d={d} fill="none" stroke={col(s.color)} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />{s.values.map((v, i) => v != null && (hi === i || (s.values[i - 1] == null && s.values[i + 1] == null)) && <circle key={i} cx={x(i)} cy={y(v)} r="5" fill={col(s.color)} stroke="var(--card)" strokeWidth="2" />)}</g> })}
        {labels.map((l, i) => i % every === 0 && <text key={i} x={x(i)} y={height - 6} textAnchor="middle" fontSize="15" fill="var(--soft)">{l}</text>)}
      </svg></>}
  </figure>
}
