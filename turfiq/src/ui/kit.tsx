import { AlertTriangle, CheckCircle2, ChevronDown, Info, OctagonAlert, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { fromUnit, toUnit, unitLabel } from '../engine/plain'
import { round } from '../engine/dates'
import { useT } from '../lib/prefs'

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')
export { cx }
export const go = (h: string) => { location.hash = h }

export function Card({ title, icon: I, action, children, className }: { title?: ReactNode; icon?: LucideIcon; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={cx('min-w-0 rounded-2xl bg-card p-4 ring-1 ring-line sm:p-5', className)}>
    {(title || action) && <div className="mb-3 flex items-center gap-2">{I && <I size={20} className="shrink-0 text-turfink" aria-hidden />}<h2 className="min-w-0 flex-1 text-lg font-bold leading-tight">{title}</h2>{action}</div>}
    {children}
  </section>
}
export function Btn({ children, onClick, kind = 'main', icon: I, small, disabled, type = 'button', className, label }: { children?: ReactNode; onClick?: () => void; kind?: 'main' | 'alt' | 'ghost' | 'danger' | 'water'; icon?: LucideIcon; small?: boolean; disabled?: boolean; type?: 'button' | 'submit'; className?: string; label?: string }) {
  const k = { main: 'bg-forest text-white dark:bg-turf dark:text-[#06140b]', alt: 'bg-card text-ink ring-[1.5px] ring-line', ghost: 'text-turfink underline-offset-4 hover:underline', danger: 'bg-critbg text-crit', water: 'bg-[#1769c2] text-white' }[kind]
  return <button type={type} onClick={onClick} disabled={disabled} aria-label={label} className={cx('inline-flex items-center justify-center gap-2 rounded-xl font-semibold disabled:opacity-50', small ? 'min-h-10 px-3 text-[15px]' : 'min-h-12 px-4', k, className)}>{I && <I size={small ? 17 : 20} aria-hidden className="shrink-0" />}{children}</button>
}
const TONE = { info: ['bg-waterbg text-ink', 'text-water', Info], warn: ['bg-warnbg text-ink', 'text-warn', AlertTriangle], critical: ['bg-critbg text-ink', 'text-crit', OctagonAlert], ok: ['bg-turfbg text-ink', 'text-turfink', CheckCircle2] } as const
export type Tone = keyof typeof TONE
export function Note({ tone = 'info', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  const [box, ic, I] = TONE[tone]
  return <div className={cx('flex gap-2.5 rounded-xl px-3 py-2.5 text-[15px]', box, className)} role={tone === 'critical' ? 'alert' : undefined}><I size={19} className={cx('mt-0.5 shrink-0', ic)} aria-hidden /><div className="min-w-0 flex-1">{children}</div></div>
}
export function Tag({ children, tone }: { children: ReactNode; tone?: Tone }) {
  return <span className={cx('inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[13px] font-semibold', tone ? TONE[tone][0].replace('text-ink', '') + ' ' + TONE[tone][1] : 'bg-sunk text-soft')}>{children}</span>
}
export function Stat({ label, value, sub, icon: I, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; icon?: LucideIcon; tone?: 'water' | 'warn' }) {
  return <div className="min-w-0 rounded-2xl bg-card p-3.5 ring-1 ring-line"><div className="flex items-start gap-1.5 text-[14px] font-medium leading-tight text-soft">{I && <I size={16} aria-hidden className={cx('mt-px shrink-0', tone === 'water' ? 'text-water' : tone === 'warn' ? 'text-warn' : 'text-turfink')} />}<span>{label}</span></div><div className="num mt-1 text-[1.9rem] leading-none">{value}</div>{sub && <div className="mt-1.5 text-[13px] leading-snug text-soft">{sub}</div>}</div>
}
export function Bar({ pct, label, tone = 'turf' }: { pct: number; label: string; tone?: 'turf' | 'water' | 'warn' }) {
  const c = { turf: 'bg-turf', water: 'bg-[var(--c1)]', warn: 'bg-[var(--c2)]' }[tone], b = { turf: 'bg-turfbg', water: 'bg-waterbg', warn: 'bg-warnbg' }[tone]
  return <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className={cx('h-3.5 overflow-hidden rounded-full', b)}><div className={cx('h-full rounded-full', c)} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>
}
export function Rows({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return <dl className="divide-y divide-line">{rows.map(([a, b], i) => <div key={i} className="flex items-baseline justify-between gap-4 py-2"><dt className="text-[15px] text-soft">{a}</dt><dd className="text-right font-semibold">{b}</dd></div>)}</dl>
}
export function Table({ head, rows, caption }: { head: ReactNode[]; rows: ReactNode[][]; caption?: string }) {
  return <div className="-mx-1 overflow-x-auto px-1"><table className="w-full text-[15px]">{caption && <caption className="sr-only">{caption}</caption>}<thead><tr>{head.map((h, i) => <th key={i} scope="col" className={cx('border-b-2 border-line px-2 py-2 align-bottom text-[13px] font-semibold text-soft first:pl-0', i ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line last:border-0">{r.map((c, j) => <td key={j} className={cx('px-2 py-2 first:pl-0', j ? 'text-right tabular-nums' : 'text-left font-medium')}>{c}</td>)}</tr>)}</tbody></table></div>
}
/* ---- form controls ---- */
export function Label({ label, hint, children, assumed }: { label: string; hint?: string; children: (id: string) => ReactNode; assumed?: boolean }) {
  const id = useId(), { t } = useT()
  return <div className="min-w-0"><label htmlFor={id} className="mb-1 flex flex-wrap items-center gap-x-2 text-[15px] font-semibold leading-tight">{label}{assumed && <Tag tone="warn">{t('Assumed')}</Tag>}</label>{children(id)}{hint && <p className="mt-1 text-[13px] leading-snug text-soft">{hint}</p>}</div>
}
/** Number box. Stored in US units, shown in the user's units. */
export function Num({ label, value, onChange, unit, hint, assumed, step, min = 0, d }: { label: string; value: number | null | undefined; onChange: (n: number | undefined) => void; unit?: string; hint?: string; assumed?: boolean; step?: number; min?: number | null; d?: number }) {
  const { units } = useT(), lab = unit ? unitLabel(unit, units) || unit : ''
  const shown = value == null ? '' : String(round(unit ? toUnit(value, unit, units) : value, d ?? 3))
  const [txt, setTxt] = useState(shown), focus = useRef(false)
  useEffect(() => { if (!focus.current) setTxt(shown) }, [shown])
  return <Label label={label + (lab ? ` (${lab})` : '')} hint={hint} assumed={assumed}>{(id) => <input id={id} className="inp" inputMode="decimal" value={txt} step={step} onFocus={() => (focus.current = true)} onBlur={() => { focus.current = false; setTxt(shown) }}
    onChange={(e) => { const s = e.target.value.replace(',', '.'); if (!/^-?\d*\.?\d*$/.test(s)) return; setTxt(s); if (s === '') return onChange(undefined); const n = Number(s); if (Number.isFinite(n) && s !== '-' && s !== '.' && (min == null || n >= min)) onChange(unit ? fromUnit(n, unit, units) : n) }} />}</Label>
}
export function Txt({ label, value, onChange, type = 'text', hint, assumed, area, ...rest }: { label: string; value: string | undefined; onChange: (s: string) => void; type?: string; hint?: string; assumed?: boolean; area?: boolean; required?: boolean; autoComplete?: string; list?: string; min?: string; minLength?: number }) {
  return <Label label={label} hint={hint} assumed={assumed}>{(id) => area ? <textarea id={id} className="inp" value={value ?? ''} onChange={(e) => onChange(e.target.value)} /> : <input id={id} type={type} className="inp" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />}</Label>
}
export function Sel<V extends string | number>({ label, value, onChange, options, hint, assumed }: { label: string; value: V | undefined; onChange: (v: V) => void; options: [V, string][]; hint?: string; assumed?: boolean }) {
  return <Label label={label} hint={hint} assumed={assumed}>{(id) => <div className="relative"><select id={id} className="inp appearance-none pr-10" value={value ?? ''} onChange={(e) => onChange((typeof options[0]?.[0] === 'number' ? Number(e.target.value) : e.target.value) as V)}>{(value == null || value === '') && !options.some((o) => (o[0] as unknown) === '') && <option value="" disabled>--</option>}{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><ChevronDown size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-soft" aria-hidden /></div>}</Label>
}
export function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (b: boolean) => void; hint?: string }) {
  return <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5"><input type="checkbox" className="mt-0.5 size-6 shrink-0 accent-[var(--turf)]" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span><span className="font-medium">{label}</span>{hint && <span className="block text-[13px] text-soft">{hint}</span>}</span></label>
}
export function Seg<V extends string>({ value, onChange, options, label }: { value: V; onChange: (v: V) => void; options: [V, string][]; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { const b = box.current, on = b?.querySelector<HTMLElement>('[aria-pressed=true]'); if (b && on) b.scrollLeft = on.offsetLeft - (b.clientWidth - on.offsetWidth) / 2 }, [value])
  return <div ref={box} role="group" aria-label={label} className="scroll relative flex gap-1 overflow-x-auto rounded-xl bg-sunk p-1">{options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={cx('min-h-10 flex-1 whitespace-nowrap rounded-lg px-3 text-[15px] font-semibold', v === value ? 'bg-card text-ink shadow-sm' : 'text-soft')}>{l}</button>)}</div>
}
export const Grid = ({ children }: { children: ReactNode }) => <div className="grid gap-4 sm:grid-cols-2">{children}</div>

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), { t } = useT()
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal() }, [])
  return <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close() }} aria-label={title} className="m-0 mx-auto mt-auto max-h-[92dvh] w-full max-w-xl overflow-hidden rounded-t-3xl bg-card p-0 text-ink backdrop:bg-black/50 sm:mb-auto sm:rounded-3xl">
    <div className="flex max-h-[92dvh] flex-col"><div className="flex items-center gap-2 border-b border-line px-5 py-3"><h2 className="flex-1 text-xl font-bold">{title}</h2><button className="grid size-11 place-items-center rounded-full bg-sunk" onClick={() => ref.current?.close()} aria-label={t('Close')}><X size={20} /></button></div><div className="overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div></div>
  </dialog>
}
/* ---- toast + confirm ---- */
type Ask = { text: string; yes: string; run: () => void }
let toastTxt: string | null = null, ask: Ask | null = null; const subs = new Set<() => void>(); let tm = 0
const ping = () => subs.forEach((f) => f())
export const toast = (s: string) => { toastTxt = s; clearTimeout(tm); tm = window.setTimeout(() => { toastTxt = null; ping() }, 3200); ping() }
export const confirmThen = (text: string, yes: string, run: () => void) => { ask = { text, yes, run }; ping() }
export function Overlays() {
  const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
  const s = useSyncExternalStore(sub, () => toastTxt), a = useSyncExternalStore(sub, () => ask), { t } = useT()
  return <>
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">{s && <div className="rounded-xl bg-ink px-4 py-3 font-semibold text-bg shadow-lg">{s}</div>}</div>
    {a && <Sheet title={t('Please confirm')} onClose={() => { ask = null; ping() }}><p className="mb-5">{a.text}</p><div className="flex gap-3"><Btn kind="alt" className="flex-1" onClick={() => { ask = null; ping() }}>{t('Cancel')}</Btn><Btn kind="danger" className="flex-1" onClick={() => { a.run(); ask = null; ping() }}>{a.yes}</Btn></div></Sheet>}
  </>
}
