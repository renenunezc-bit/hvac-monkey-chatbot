import { Plus } from 'lucide-react'
import { useState } from 'react'
import { SPECIES } from '../data/species'
import { gallonsFor, inchesFor } from '../engine/water'
import type { ObsKind } from '../engine/types'
import { can, useCloud } from '../lib/cloud'
import { save } from '../lib/db'
import { useT } from '../lib/prefs'
import { useData, type FieldView } from '../lib/store'
import { Btn, Grid, Note, Num, Sel, Seg, Sheet, toast, Txt } from './kit'

export function FieldPicker() {
  const { views, active, setActive } = useData(), { t } = useT()
  if (!active) return null
  return <Sel label={t('Field')} value={active.field.id} onChange={setActive} options={views.map((v) => [v.field.id, v.field.name || t('Unnamed field')])} />
}
export function NoFields() {
  const { t } = useT()
  return <div className="rounded-2xl bg-card p-8 text-center ring-1 ring-line"><h1 className="mb-2 text-xl font-bold">{t('No fields yet')}</h1><p className="mb-5 text-soft">{t('Add your first field to get daily watering advice.')}</p><Btn icon={Plus} onClick={() => (location.hash = '#/fields/new')}>{t('Add field')}</Btn></div>
}
/** Where each number comes from: measured, modeled, sensor or estimate. */
export function WeatherSource({ v }: { v: FieldView }) {
  const { t } = useT(), { wx } = v
  if (v.wxState === 'nolocation') return <Note tone="warn">{t('This field has no location. Add one to load weather.')} <a className="font-semibold underline" href={`#/fields/${v.field.id}/map`}>{t('Set location')}</a></Note>
  if (v.wxState === 'loading') return <p className="text-[14px] text-soft">{t('Loading weather')}</p>
  if (!wx) return <Note tone="warn">{t('Weather could not be loaded. No weather numbers are shown until a connection works.')}</Note>
  const age = (Date.now() - Date.parse(wx.fetchedAt)) / 36e5, when = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(wx.fetchedAt))
  return <div className="space-y-2">{age > 6 && <Note tone="warn">{t('Weather is {n} hours old. Reconnect to update it.', { n: Math.round(age) })}</Note>}<p className="text-[14px] text-soft">{t('Updated {d}. Source: {s}.', { d: when, s: wx.sources.join(', ') })}</p></div>
}
export const OBS: [ObsKind, string][] = [['none', 'No germination'], ['sprouts', 'First sprouts'], ['uneven', 'Uneven germination'], ['dry', 'Dry seedbed'], ['standing', 'Standing water'], ['washout', 'Seed washout'], ['muddy', 'Muddy conditions'], ['healthy', 'Healthy seedlings'], ['fungus', 'Fungal growth'], ['mowed', 'Mowed']]
export type LogKind = 'water' | 'moisture' | 'observe' | 'rate' | 'expense'

export function LogSheet({ v, start, onClose }: { v: FieldView; start: LogKind; onClose: () => void }) {
  const { t, u } = useT(), { org } = useData(), f = v.field, [k, setK] = useState<LogKind>(start), [date, setDate] = useState(v.today), [by, setBy] = useState(org.preparedBy ?? ''), [note, setNote] = useState('')
  const [how, setHow] = useState<'gal' | 'min' | 'depth'>(v.rec.totalMinutes ? 'min' : 'gal'), [amt, setAmt] = useState<number | undefined>(how === 'min' && v.rec.waters ? v.rec.totalMinutes ?? undefined : undefined), [skip, setSkip] = useState(false)
  const [feel, setFeel] = useState('50'), [pct, setPct] = useState<number>(), [ob, setOb] = useState<ObsKind>(), [r, setR] = useState({ density: 3, color: 3, coverage: 3, weeds: 3 }), [cat, setCat] = useState<'seed' | 'fertilizer' | 'labor' | 'equipment' | 'repair' | 'other'>('labor'), [cost, setCost] = useState<number>()
  const gpmRuns = v.rec.runs.filter((x) => x.calc.gpm && x.plan), gpm = gpmRuns.length ? gpmRuns.reduce((s, x) => s + x.calc.gpm! * x.plan!.minutes, 0) / gpmRuns.reduce((s, x) => s + x.plan!.minutes, 0) : null
  const gallons = amt == null ? null : how === 'gal' ? amt : how === 'depth' ? gallonsFor(amt, f.sqft) : gpm ? amt * gpm : null
  const base = { fieldId: f.id, date, note: note || undefined, by: by || undefined }
  const ok = date <= v.today && (k === 'water' ? skip || (gallons != null && gallons > 0) : k === 'moisture' ? feel !== 'pct' || (pct != null && pct <= 100) : k === 'observe' ? !!ob : k === 'expense' ? cost != null : true)
  const submit = async () => {
    if (k === 'water') await save('irrigation', skip ? { ...base, id: '', kind: 'skipped', gallons: Math.round(v.rec.gallons || 0) } : { ...base, id: '', kind: 'applied', gallons: Math.round(gallons!), minutes: how === 'min' ? amt : undefined })
    if (k === 'moisture') await save('moisture', { ...base, id: '', pct: feel === 'pct' ? pct! : Number(feel), source: feel === 'pct' ? 'probe' : 'feel' })
    if (k === 'observe') await save('observation', { ...base, id: '', kind: ob })
    if (k === 'rate') await save('assessment', { ...base, id: '', ...r })
    if (k === 'expense') await save('expense', { ...base, id: '', category: cat, amount: cost })
    toast(t('Saved')); onClose()
  }
  const score = (key: keyof typeof r, label: string, lo: string, hi: string) => <fieldset><legend className="mb-1 font-semibold">{t(label)}</legend><div className="flex gap-2">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={r[key] === n} onClick={() => setR({ ...r, [key]: n })} className={`num min-h-12 flex-1 rounded-xl text-xl ${r[key] === n ? 'bg-forest text-white dark:bg-turf' : 'bg-sunk'}`}>{n}</button>)}</div><div className="mt-1 flex justify-between text-[13px] text-soft"><span>{t(lo)}</span><span>{t(hi)}</span></div></fieldset>
  return <Sheet title={t('Log for {f}', { f: f.name })} onClose={onClose}><div className="space-y-4">
    <Seg label={t('What to log')} value={k} onChange={setK} options={[['water', t('Water')], ['moisture', t('Moisture')], ['observe', t('Observation')], ['rate', t('Rating')], ['expense', t('Expense')]]} />
    {k === 'water' && <>
      <Seg label={t('Watered or skipped')} value={skip ? 's' : 'a'} onChange={(x) => setSkip(x === 's')} options={[['a', t('Water applied')], ['s', t('Skipped (water saved)')]]} />
      {skip ? <Note>{t('Counts {g} as saved, the amount a full watering would use now.', { g: { q: v.rec.gallons, u: 'gal' } })}</Note> : <Grid><Sel label={t('Measured as')} value={how} onChange={(x) => { setHow(x); setAmt(undefined) }} options={[['min', t('Total minutes, all stations')], ['gal', t('Gallons (meter)')], ['depth', t('Depth')]]} /><Num label={t('Amount')} unit={how === 'gal' ? 'gal' : how === 'depth' ? 'in' : 'min'} value={amt} onChange={setAmt} /></Grid>}
      {!skip && how === 'min' && !gpm && <Note tone="warn">{t('Enter station flow first, or log gallons or depth instead.')}</Note>}
      {!skip && gallons != null && <p className="text-soft">{u(gallons, 'gal')} = {u(inchesFor(gallons, f.sqft), 'in', 2)}</p>}
    </>}
    {k === 'moisture' && <><Sel label={t('Soil at 3 to 4 inches')} value={feel} onChange={setFeel} options={[['5', t('Dry, crumbly, no cool feel')], ['30', t('Slightly moist, will not form a ball')], ['50', t('Moist, forms a weak ball')], ['85', t('Wet, forms a firm ball')], ['100', t('Saturated, water squeezes out')], ['pct', t('Enter a probe or sensor reading')]]} />{feel === 'pct' && <Num label={t('Available water (%)')} value={pct} onChange={setPct} hint={t('0 is wilting point and 100 is field capacity.')} />}</>}
    {k === 'observe' && <div className="grid grid-cols-2 gap-2">{OBS.map(([id, l]) => <button key={id} type="button" aria-pressed={ob === id} onClick={() => setOb(id)} className={`min-h-12 rounded-xl px-3 text-left font-semibold ${ob === id ? 'bg-forest text-white dark:bg-turf' : 'bg-sunk'}`}>{t(l)}</button>)}</div>}
    {k === 'rate' && <>{score('density', 'Density', 'Thin', 'Dense')}{score('color', 'Color', 'Pale', 'Dark green')}{score('coverage', 'Coverage', 'Bare spots', 'Full')}{score('weeds', 'Weeds', 'Many', 'None')}</>}
    {k === 'expense' && <Grid><Sel label={t('Category')} value={cat} onChange={setCat} options={[['seed', t('Seed')], ['fertilizer', t('Fertilizer')], ['labor', t('Labor')], ['equipment', t('Equipment')], ['repair', t('Repair')], ['other', t('Other')]]} /><Num label={t('Cost ($)')} value={cost} onChange={setCost} /></Grid>}
    <Grid><Txt label={t('Date')} type="date" value={date} onChange={setDate} /><Txt label={t('Employee')} value={by} onChange={setBy} list="people" /></Grid>
    <Txt label={t('Note')} value={note} onChange={setNote} />
    <Btn className="w-full" disabled={!ok} onClick={submit}>{t('Save')}</Btn>
  </div></Sheet>
}
export function useRole() { const c = useCloud(); return { edit: can(c.role, 'edit'), log: can(c.role, 'log'), admin: can(c.role, 'admin') } }
export function speciesOptions(tr: (s: string) => string, filter: (s: (typeof SPECIES)[keyof typeof SPECIES]) => boolean = () => true) { return Object.values(SPECIES).filter(filter).map((s) => [s.id, tr(s.name)] as [typeof s.id, string]) }
