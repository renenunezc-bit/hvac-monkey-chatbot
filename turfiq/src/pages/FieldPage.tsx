import { Copy, MapPin, Plus, Search, Trash2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { SOILS } from '../engine/soils'
import { SPECIES } from '../data/species'
import { nozzleNames, sprinkler, SPRINKLERS } from '../data/sprinklers'
import { calcStation, catchCan } from '../engine/hydraulics'
import { diffDays } from '../engine/dates'
import type { Field, GameEvent, HeadGroup, Station } from '../engine/types'
import { remove, removeField, save, uid } from '../lib/db'
import { blankField } from '../lib/demo'
import { useT } from '../lib/prefs'
import { useData } from '../lib/store'
import { geocode } from '../lib/weather'
import { Btn, Card, Check, confirmThen, go, Grid, Note, Num, Rows, Seg, Sel, Sheet, Tag, toast, Txt } from '../ui/kit'
import { LogSheet, OBS, speciesOptions, useRole, type LogKind } from '../ui/shared'
const MapEditor = lazy(() => import('../ui/MapEditor'))

export default function FieldPage({ id, tab = 'overview' }: { id: string; tab?: string }) {
  const { views, setActive } = useData(), { t } = useT(), role = useRole(), isNew = id === 'new'
  const v = views.find((x) => x.field.id === id), [f, setF] = useState<Field | null>(isNew ? blankField({ assumptions: [] }) : v?.field ?? null), [dirty, setDirty] = useState(false), [log, setLog] = useState<LogKind | null>(null)
  useEffect(() => { if (!dirty && v) setF(v.field) }, [v?.field, dirty]) // eslint-disable-line
  useEffect(() => { if (v) setActive(v.field.id) }, [v?.field.id]) // eslint-disable-line
  if (!f) return <p className="py-10 text-center">{t('Field not found.')} <a className="font-semibold underline" href="#/fields">{t('My Fields')}</a></p>
  /** Editing a value also clears its "assumed" flag. */
  const set = (p: Partial<Field>, ...keys: string[]) => { setDirty(true); setF((x) => ({ ...x!, ...p, assumptions: x!.assumptions.filter((a) => !Object.keys(p).includes(a) && !keys.includes(a)) })) }
  const sys = f.irrigation, setSys = (p: Partial<typeof sys>, ...keys: string[]) => set({ irrigation: { ...sys, ...p } }, ...keys)
  const as = (k: string) => f.assumptions.includes(k)
  const submit = async () => {
    if (!f.name.trim() || !(f.sqft > 0)) { toast(t('Enter a name and an area first.')); go(`#/fields/${id}/profile`); return }
    await save('field', f); setDirty(false); toast(t('Saved')); if (isNew) go(`#/fields/${f.id}`)
  }
  const T = isNew && tab === 'overview' ? 'profile' : tab
  return <div className="space-y-4">
    <div className="flex items-center gap-3"><h1 className="flex-1 text-2xl font-bold">{f.name || t('New field')}</h1>{!isNew && role.log && <Btn small onClick={() => setLog('water')}>{t('Log')}</Btn>}</div>
    <Seg label={t('Field sections')} value={T} onChange={(x) => go(`#/fields/${id}/${x}`)} options={[...(isNew ? [] : [['overview', t('Overview')] as [string, string]]), ['profile', t('Profile')], ['map', t('Map')], ['irrigation', t('Irrigation')], ['soil', t('Soil test')], ['events', t('Events')]]} />
    {!role.edit && T !== 'overview' && <Note>{t('Your role can view this page but not change it.')}</Note>}
    <fieldset disabled={!role.edit && T !== 'overview'} className="min-w-0 space-y-4">
      {T === 'overview' && v && <Overview v={v} onLog={setLog} />}
      {T === 'profile' && <Card title={t('Profile')}><div className="space-y-4">
        {f.assumptions.length > 0 && <Note tone="warn">{t('Values marked Assumed are starting points. Change them, or confirm them as they are.')} <button type="button" className="font-semibold underline" onClick={() => { setDirty(true); setF({ ...f, assumptions: [] }) }}>{t('Confirm all')}</button></Note>}
        <Txt label={t('Field name')} value={f.name} onChange={(name) => set({ name })} />
        <Grid>
          <Num label={t('Area')} unit="sqft" value={f.sqft || undefined} onChange={(n) => set({ sqft: n ?? 0 })} d={0} hint={f.sqft ? t('{a} acres', { a: (f.sqft / 43560).toFixed(2) }) : undefined} />
          <Sel label={t('Main use')} value={f.use} onChange={(use) => set({ use })} options={[['athletic', t('Athletic field')], ['lawn', t('Lawn')], ['commercial', t('Commercial landscape')]]} />
          <Num label={t('Length')} unit="ft" value={f.length} onChange={(length) => set({ length, ...(length && f.width && !f.boundary ? { sqft: length * f.width } : {}) })} />
          <Num label={t('Width')} unit="ft" value={f.width} onChange={(width) => set({ width, ...(width && f.length && !f.boundary ? { sqft: width * f.length } : {}) })} />
          <Sel label={t('Grass species')} assumed={as('species')} value={f.species} onChange={(species) => set({ species })} options={speciesOptions(t)} />
          <Sel label={t('Overseeded with')} value={f.overseed ?? ('' as any)} onChange={(x) => set({ overseed: x || undefined })} options={[['' as any, t('Not overseeded')], ...speciesOptions(t, (s) => s.season === 'cool')]} />
          <Sel label={t('Soil type')} assumed={as('soil')} value={f.soil} onChange={(soil) => set({ soil })} options={Object.entries(SOILS).map(([k, s]) => [k as Field['soil'], t(s.name)])} />
          <Sel label={t('Sun')} value={f.sun} onChange={(sun) => set({ sun })} options={[['full', t('Full sun')], ['partial', t('Partial shade')], ['shade', t('Mostly shade')]]} />
          <Sel label={t('Drainage')} assumed={as('drainage')} value={f.drainage} onChange={(drainage) => set({ drainage })} options={[['good', t('Good')], ['fair', t('Fair')], ['poor', t('Poor, water stands')]]} />
          <Num label={t('Slope (%)')} assumed={as('slopePct')} value={f.slopePct} onChange={(n) => set({ slopePct: n ?? 0 })} />
          <Sel label={t('Compaction')} assumed={as('compaction')} value={f.compaction} onChange={(compaction) => set({ compaction })} options={[['low', t('Low')], ['moderate', t('Moderate')], ['high', t('High')]]} />
          <Sel label={t('Traffic')} value={f.traffic} onChange={(traffic) => set({ traffic })} options={[['low', t('Low')], ['moderate', t('Moderate')], ['high', t('High')]]} />
          <Num label={t('Mowing height')} unit="in" value={f.mowHeight} onChange={(mowHeight) => set({ mowHeight })} hint={t('Usual range {a} to {b}', { a: { q: SPECIES[f.species].mow[0], u: 'in', d: 2 }, b: { q: SPECIES[f.species].mow[1], u: 'in', d: 2 } })} />
          <Num label={t('Root depth')} unit="in" value={f.rootDepth} onChange={(rootDepth) => set({ rootDepth: rootDepth || undefined })} hint={t('Leave blank to use {d} for this grass.', { d: { q: SPECIES[f.species].root, u: 'in', d: 0 } })} />
          <Num label={t('Yearly nitrogen target (lb per 1,000 sq ft)')} value={f.annualN} onChange={(annualN) => set({ annualN })} hint={t('Usual range {a} to {b}', { a: SPECIES[f.species].annualN[0], b: SPECIES[f.species].annualN[1] })} />
          <Sel label={t('Wanted color')} value={f.color ?? 'medium'} onChange={(color) => set({ color })} options={[['light', t('Lighter, less feeding')], ['medium', t('Medium green')], ['dark', t('Dark green')]]} />
          <Num label={t('Crop coefficient override')} value={f.kcOverride} onChange={(kcOverride) => set({ kcOverride: kcOverride || undefined })} hint={t('Leave blank to use the UC monthly values.')} />
        </Grid>
        <Txt area label={t('Notes')} value={f.notes} onChange={(notes) => set({ notes })} />
      </div></Card>}
      {T === 'map' && <Card title={t('Location and boundary')} icon={MapPin}><Place f={f} set={set} /><Suspense fallback={null}><MapEditor locked={!role.edit} lat={f.lat} lon={f.lon} boundary={f.boundary} onChange={(b, area) => { const c = b.reduce((a, p) => [a[0] + p[0] / b.length, a[1] + p[1] / b.length], [0, 0]); set({ boundary: b, sqft: Math.round(area), lat: c[0], lon: c[1] }, 'location'); toast(t('Area updated. Save to keep it.')) }} /></Suspense></Card>}
      {T === 'irrigation' && <IrrigationTab f={f} setSys={setSys} as={as} />}
      {T === 'soil' && <Card title={t('Soil test results')}><p className="mb-4 text-soft">{t('Copy these from your lab report. Blank values are treated as unknown.')}</p><Grid>
        <Txt type="date" label={t('Test date')} value={f.soilTest.date} onChange={(d) => set({ soilTest: { ...f.soilTest, date: d } })} /><Txt label={t('Lab')} value={f.soilTest.lab} onChange={(d) => set({ soilTest: { ...f.soilTest, lab: d } })} />
        <Num label={t('pH')} value={f.soilTest.ph} onChange={(n) => set({ soilTest: { ...f.soilTest, ph: n } })} /><Num label={t('Olsen phosphorus (ppm)')} value={f.soilTest.olsenP} onChange={(n) => set({ soilTest: { ...f.soilTest, olsenP: n } })} />
        <Num label={t('Potassium (ppm)')} value={f.soilTest.k} onChange={(n) => set({ soilTest: { ...f.soilTest, k: n } })} /><Num label={t('Salinity, ECe (dS/m)')} value={f.soilTest.ec} onChange={(n) => set({ soilTest: { ...f.soilTest, ec: n } })} />
        <Num label={t('Iron (ppm)')} value={f.soilTest.iron} onChange={(n) => set({ soilTest: { ...f.soilTest, iron: n } })} /><Num label={t('Organic matter (%)')} value={f.soilTest.om} onChange={(n) => set({ soilTest: { ...f.soilTest, om: n } })} />
      </Grid></Card>}
      {T === 'events' && <Events f={f} set={set} />}
    </fieldset>
    {!isNew && T === 'profile' && role.edit && <div className="flex flex-wrap gap-2"><Btn kind="alt" icon={Copy} onClick={async () => { const n = { ...f, id: uid(), name: t('{f} copy', { f: f.name }), demo: false }; await save('field', n); go(`#/fields/${n.id}/profile`) }}>{t('Duplicate')}</Btn><Btn kind="danger" icon={Trash2} onClick={() => confirmThen(t('Delete {f} and all of its logs? This cannot be undone.', { f: f.name }), t('Delete'), async () => { setDirty(false); go('#/fields'); await removeField(f.id) })}>{t('Delete field')}</Btn></div>}
    {(dirty || isNew) && role.edit && T !== 'overview' && <div className="sticky bottom-20 z-20 flex gap-3 rounded-2xl bg-card p-3 shadow-lg ring-1 ring-line md:bottom-4"><Btn kind="alt" className="flex-1" onClick={() => { setDirty(false); if (isNew) go('#/fields'); else setF(v!.field) }}>{t('Cancel')}</Btn><Btn className="flex-1" onClick={submit}>{t('Save field')}</Btn></div>}
    {log && v && <LogSheet v={v} start={log} onClose={() => setLog(null)} />}
  </div>
}

function Overview({ v, onLog }: { v: import('../lib/store').FieldView; onLog: (k: LogKind) => void }) {
  const { t, r, u, date } = useT(), role = useRole(), f = v.field, L = v.logs
  const items = [
    ...L.irrigation.map((x) => ({ id: x.id, date: x.date, a: x.kind === 'applied' ? t('Watered') : t('Skipped watering'), b: u(x.gallons, 'gal'), n: x.note, by: x.by })), ...L.moisture.map((x) => ({ id: x.id, date: x.date, a: t('Soil moisture reading'), b: u(x.pct, 'pct'), n: undefined, by: undefined })),
    ...L.observations.map((x) => ({ id: x.id, date: x.date, a: t(OBS.find((o) => o[0] === x.kind)![1]), b: '', n: x.note, by: x.by })), ...L.fert.map((x) => ({ id: x.id, date: x.date, a: x.product, b: `${x.n.toFixed(2)} lb N`, n: undefined, by: x.by })),
    ...L.assessments.map((x) => ({ id: x.id, date: x.date, a: t('Field rating'), b: `${x.density + x.color + x.coverage + x.weeds} / 20`, n: x.note, by: x.by })), ...L.expenses.map((x) => ({ id: x.id, date: x.date, a: t(x.category[0].toUpperCase() + x.category.slice(1)), b: u(x.amount, 'usd'), n: x.note, by: undefined })),
    ...L.tasks.filter((x) => x.done).map((x) => ({ id: x.id, date: x.done!, a: r(x.title), b: t('Done'), n: x.note, by: x.by })),
  ].sort((a, b) => b.date.localeCompare(a.date))
  return <>
    <Card title={t(v.rec.verdict)} action={<a className="font-semibold text-turfink underline underline-offset-4" href="#/irrigation">{t('Open schedule')}</a>}><p>{r(v.rec.why)}</p></Card>
    {v.alerts.slice(0, 5).map((a) => <Note key={a.id} tone={a.level === 'info' ? 'info' : a.level}>{r(a.msg)}</Note>)}
    <Card title={t('Details')}><Rows rows={[[t('Area'), u(f.sqft, 'sqft')], [t('Grass species'), t(SPECIES[f.species].name)], [t('Overseeded with'), f.overseed ? t(SPECIES[f.overseed].name) : t('Not overseeded')], [t('Soil type'), t(SOILS[f.soil].name)], [t('Location'), f.locationName ?? '--'], [t('Stations'), f.irrigation.stations.length], [t('Sprinkler heads'), f.irrigation.stations.reduce((s, x) => s + x.heads.reduce((a, h) => a + h.count, 0), 0)]]} />{f.assumptions.length > 0 && <p className="mt-3"><Tag tone="warn">{t('{n} assumed values', { n: f.assumptions.length })}</Tag> <a className="font-semibold underline" href={`#/fields/${f.id}/profile`}>{t('Review')}</a></p>}</Card>
    <Card title={t('History')} action={role.log && <Btn small kind="alt" icon={Plus} onClick={() => onLog('observe')}>{t('Add')}</Btn>}>{items.length ? <ul className="divide-y divide-line">{items.slice(0, 60).map((x) => <li key={x.id} className="flex items-center gap-3 py-2"><span className="w-16 shrink-0 text-[14px] text-soft">{date(x.date)}</span><span className="min-w-0 flex-1"><b className="font-semibold">{x.a}</b>{(x.n || x.by) && <span className="block text-[14px] text-soft">{[x.n, x.by].filter(Boolean).join(' - ')}</span>}</span><span className="tabular-nums">{x.b}</span>{role.edit && <button className="grid size-10 place-items-center text-soft" aria-label={t('Delete entry')} onClick={() => confirmThen(t('Delete this entry?'), t('Delete'), () => remove(x.id))}><Trash2 size={17} /></button>}</li>)}</ul> : <p className="text-soft">{t('Nothing logged yet. Logging water and soil checks makes the advice more accurate.')}</p>}</Card>
  </>
}
function Place({ f, set }: { f: Field; set: (p: Partial<Field>, ...k: string[]) => void }) {
  const { t } = useT(), [q, setQ] = useState(''), [res, setRes] = useState<Awaited<ReturnType<typeof geocode>> | null>(null), [err, setErr] = useState('')
  const find = async () => { setErr(''); try { setRes(await geocode(q)) } catch { setErr(t('Place search needs a connection.')) } }
  return <div className="mb-4 space-y-3">
    {f.assumptions.includes('location') && <Note tone="warn">{t('Location is assumed to be Modesto. Set the real one below.')}</Note>}
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); find() }}><div className="flex-1"><Txt label={t('Search city or ZIP')} value={q} onChange={setQ} /></div><Btn type="submit" kind="alt" icon={Search} label={t('Search')} disabled={!q.trim()} /></form>
    {err && <p className="text-crit">{err}</p>}{res && (res.length ? <ul className="divide-y divide-line rounded-xl ring-1 ring-line">{res.map((x, i) => <li key={i}><button type="button" className="min-h-11 w-full px-3 py-2 text-left font-medium" onClick={() => { set({ lat: x.latitude, lon: x.longitude, locationName: [x.name, x.admin1].filter(Boolean).join(', ') }, 'location'); setRes(null) }}>{[x.name, x.admin1, x.country_code].filter(Boolean).join(', ')}</button></li>)}</ul> : <p>{t('No places found.')}</p>)}
    <Grid><Num label={t('Latitude')} min={null} d={6} value={f.lat} onChange={(lat) => set({ lat }, 'location')} /><Num label={t('Longitude')} min={null} d={6} value={f.lon} onChange={(lon) => set({ lon }, 'location')} /></Grid>
  </div>
}
function Events({ f, set }: { f: Field; set: (p: Partial<Field>) => void }) {
  const { t, date } = useT(), [e, setE] = useState<GameEvent>({ id: '', date: '', name: '', kind: 'game' })
  const K = { game: t('Game'), practice: t('Practice'), tournament: t('Tournament'), event: t('Event') }
  return <Card title={t('Games, practices and events')}><p className="mb-4 text-soft">{t('Maintenance is planned around these dates, including recovery time.')}</p>
    {f.events.length > 0 && <ul className="mb-4 divide-y divide-line">{[...f.events].sort((a, b) => a.date.localeCompare(b.date)).map((x) => <li key={x.id} className="flex items-center gap-3 py-2"><span className="flex-1"><b className="font-semibold">{x.name}</b><span className="block text-[14px] text-soft">{K[x.kind]}, {date(x.date)}{x.end && x.end > x.date ? ` - ${date(x.end)}` : ''}</span></span><button type="button" className="grid size-11 place-items-center text-soft" aria-label={t('Delete')} onClick={() => set({ events: f.events.filter((y) => y.id !== x.id) })}><Trash2 size={18} /></button></li>)}</ul>}
    <div className="space-y-3"><Txt label={t('Name')} value={e.name} onChange={(name) => setE({ ...e, name })} /><Grid><Sel label={t('Type')} value={e.kind} onChange={(kind) => setE({ ...e, kind })} options={Object.entries(K) as [GameEvent['kind'], string][]} /><span className="hidden sm:block" /><Txt type="date" label={t('Start date')} value={e.date} onChange={(d) => setE({ ...e, date: d })} /><Txt type="date" label={t('End date (optional)')} value={e.end} onChange={(end) => setE({ ...e, end })} /></Grid><Btn kind="alt" icon={Plus} disabled={!e.name || !e.date} onClick={() => { set({ events: [...f.events, { ...e, id: uid(), end: e.end || undefined }] }); setE({ id: '', date: '', name: '', kind: e.kind }) }}>{t('Add event')}</Btn></div></Card>
}

const BASIS: Record<string, string> = { chart: 'From the manufacturer chart', estimated: 'Estimated from the chart by pressure', matched: 'From the published matched rate', user: 'Entered by you', none: 'No flow figure' }
function IrrigationTab({ f, setSys, as }: { f: Field; setSys: (p: Partial<Field['irrigation']>, ...k: string[]) => void; as: (k: string) => boolean }) {
  const { t, r, u, date } = useT(), sys = f.irrigation, [cc, setCc] = useState<string | null>(null), c = sys.confirmed
  const setS = (id: string, p: Partial<Station>) => setSys({ stations: sys.stations.map((s) => (s.id === id ? { ...s, ...p } : s)) })
  const setH = (s: Station, hid: string, p: Partial<HeadGroup>) => setS(s.id, { heads: s.heads.map((h) => (h.id === hid ? { ...h, ...p } : h)) })
  const add = () => { const last = sys.stations.at(-1); setSys({ stations: [...sys.stations, last ? { ...last, id: uid(), name: `${t('Station')} ${sys.stations.length + 1}`, measuredPR: undefined, measuredDU: undefined, catchDate: undefined, heads: last.heads.map((h) => ({ ...h, id: uid() })) } : { id: uid(), name: `${t('Station')} 1`, spacing: 30, rowSpacing: 30, heads: [{ id: uid(), model: 'rb5000', nozzle: '3.0', count: 4, arc: 180 }] }] }) }
  const st = sys.stations.find((s) => s.id === cc)
  return <>
    <Card title={t('Water supply')}><Grid>
      <Num label={t('Operating pressure')} unit="psi" value={sys.psi} onChange={(psi) => setSys({ psi, confirmed: { ...c, pressure: false } }, 'psi')} hint={t('Read with a gauge at a running head, not at the meter.')} />
      <Num label={t('Available flow')} unit="gpm" value={sys.gpmAvailable} onChange={(gpmAvailable) => setSys({ gpmAvailable, confirmed: { ...c, flow: false } })} hint={t('Time a bucket or read the meter for one minute.')} />
      <Sel label={t('Pipe size (inches)')} value={String(sys.pipeSizeIn ?? '')} onChange={(x) => setSys({ pipeSizeIn: x ? Number(x) : undefined })} options={[['', t('Unknown')], ...['0.75', '1', '1.25', '1.5', '2', '2.5', '3'].map((x) => [x, x] as [string, string])]} />
      <Num label={t('Irrigation efficiency (%)')} value={sys.efficiency ? sys.efficiency * 100 : undefined} onChange={(n) => setSys({ efficiency: n ? Math.min(100, n) / 100 : undefined })} hint={t('Leave blank to assume 75%. Not used on stations with a catch-can test.')} />
      <Txt type="time" label={t('Finish watering by')} value={sys.windowEnd ?? '06:00'} onChange={(windowEnd) => setSys({ windowEnd })} />
    </Grid></Card>
    <Card title={t('Confirm before run times are final')}>
      <Check label={t('Pressure was measured at the heads')} checked={c.pressure} onChange={(x) => sys.psi ? setSys({ confirmed: { ...c, pressure: x } }) : toast(t('Enter the pressure first.'))} />
      <Check label={t('Available flow was measured')} checked={c.flow} onChange={(x) => sys.gpmAvailable ? setSys({ confirmed: { ...c, flow: x } }) : toast(t('Enter the flow first.'))} />
      <Check label={t('Arcs below match the field')} checked={c.arcs} onChange={(x) => setSys({ confirmed: { ...c, arcs: x } }, 'arcs')} />
      <Check label={t('Precipitation rates look right or were tested')} checked={c.pr} onChange={(x) => setSys({ confirmed: { ...c, pr: x } })} />
    </Card>
    {sys.stations.map((s) => { const k = calcStation(s, sys, f); return <Card key={s.id} title={s.name} action={<button type="button" className="grid size-11 place-items-center text-soft" aria-label={t('Delete station')} onClick={() => confirmThen(t('Delete {f}?', { f: s.name }), t('Delete'), () => setSys({ stations: sys.stations.filter((x) => x.id !== s.id) }))}><Trash2 size={18} /></button>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-sunk p-3 text-center"><div><div className="num text-2xl">{u(k.gpm, 'gpm', 1)}</div><div className="text-[13px] text-soft">{t('Flow')}</div></div><div><div className="num text-2xl">{u(k.pr, 'inhr', 2)}</div><div className="text-[13px] text-soft">{t('Precipitation rate')}</div></div><div><div className="num text-2xl">{k.du != null ? u(k.du * 100, 'pct') : '--'}</div><div className="text-[13px] text-soft">{t('Uniformity')}</div></div></div>
        {k.problems.map((p, i) => <Note key={i} tone={p.level}>{r(p.msg)}</Note>)}
        <Grid><Txt label={t('Station name')} value={s.name} onChange={(name) => setS(s.id, { name })} /><Num label={t('Area this station covers (optional)')} unit="sqft" value={s.areaSqFt} onChange={(areaSqFt) => setS(s.id, { areaSqFt: areaSqFt || undefined })} /><Num label={t('Spacing between heads')} unit="ft" value={s.spacing} onChange={(n) => setS(s.id, { spacing: n ?? 0 })} /><Num label={t('Spacing between rows')} unit="ft" value={s.rowSpacing} onChange={(n) => setS(s.id, { rowSpacing: n ?? 0 })} /></Grid>
        {s.heads.map((h, i) => { const sp = sprinkler(h.model), perf = k.heads[i], names = nozzleNames(sp); return <div key={h.id} className="rounded-xl p-3 ring-1 ring-line">
          <div className="mb-3 flex items-center justify-between"><h3 className="font-bold">{t('Head group {n}', { n: i + 1 })}</h3>{s.heads.length > 1 && <button type="button" className="min-h-10 px-2 font-semibold text-crit" onClick={() => setS(s.id, { heads: s.heads.filter((x) => x.id !== h.id) })}>{t('Remove')}</button>}</div>
          <Grid>
            <Sel label={t('Sprinkler model')} value={h.model} onChange={(model) => { const n = nozzleNames(sprinkler(model)); setH(s, h.id, { model, nozzle: n[0] ?? '', gpm: undefined, radius: undefined, arc: sprinkler(model).fixedArc?.[n[0]] ?? h.arc }) }} options={SPRINKLERS.map((x) => [x.id, t(x.name)])} />
            {names.length ? <Sel label={t('Nozzle')} value={names.includes(h.nozzle) ? h.nozzle : 'other'} onChange={(nozzle) => setH(s, h.id, { nozzle: nozzle === 'other' ? '' : nozzle, gpm: undefined, arc: sp.fixedArc?.[nozzle] ?? h.arc })} options={[...names.map((x) => [x, x] as [string, string]), ['other', t('Not listed, enter flow')]]} /> : <Txt label={t('Nozzle')} value={h.nozzle} onChange={(nozzle) => setH(s, h.id, { nozzle })} />}
            <Num label={t('Heads in this group')} value={h.count} onChange={(n) => setH(s, h.id, { count: Math.round(n ?? 0) })} />
            <Num label={t('Arc (degrees)')} assumed={as('arcs')} value={h.arc} onChange={(n) => { if ((n ?? 0) <= 360) setH(s, h.id, { arc: n ?? 0 }) }} />
            <Num label={t('Pressure here, if different')} unit="psi" value={h.psi} onChange={(n) => setH(s, h.id, { psi: n || undefined })} />
            <Num label={t('Flow per head, if measured')} unit="gpm" value={h.gpm} onChange={(n) => setH(s, h.id, { gpm: n || undefined })} />
            <Num label={t('Radius, if measured')} unit="ft" value={h.radius} onChange={(n) => setH(s, h.id, { radius: n || undefined })} />
          </Grid>
          <p className="mt-3 text-[14px] text-soft">{perf.gpm != null && <><b className="text-ink">{u(perf.gpm, 'gpm', 2)}</b>, {u(perf.radius, 'ft')}. </>}{t(BASIS[perf.basis])}{sys.psi == null && h.psi == null && perf.basis === 'estimated' ? ' ' + t('at {p}, because no pressure is entered', { p: { q: sp.bestPsi, u: 'psi' } }) : ''}. {sp.url && <a href={sp.url} target="_blank" rel="noreferrer" className="underline">{t('Source')}</a>}{sp.note && <span className="block">{t(sp.note)}</span>}</p>
        </div> })}
        <div className="flex flex-wrap gap-2"><Btn small kind="alt" icon={Plus} onClick={() => setS(s.id, { heads: [...s.heads, { ...s.heads.at(-1)!, id: uid(), count: 1 }] })}>{t('Add head group')}</Btn><Btn small kind="water" onClick={() => setCc(s.id)}>{t('Catch-can test')}</Btn>{s.measuredPR && <Btn small kind="ghost" onClick={() => setS(s.id, { measuredPR: undefined, measuredDU: undefined, catchDate: undefined })}>{t('Remove test')}</Btn>}</div>
        {s.measuredPR && <p className="text-[14px] text-soft">{t('Using your catch-can test{d}.', { d: s.catchDate ? ` (${date(s.catchDate)})` : '' })}{s.catchDate && diffDays(s.catchDate, new Date().toISOString().slice(0, 10)) > 400 ? ' ' + t('It is over a year old. Retest soon.') : ''}</p>}
      </div></Card> })}
    <Btn icon={Plus} className="w-full" kind="alt" onClick={add}>{t('Add station')}</Btn>
    {st && <CatchCan name={st.name} onClose={() => setCc(null)} onUse={(pr, du) => { setS(st.id, { measuredPR: pr, measuredDU: du, catchDate: new Date().toLocaleDateString('en-CA') }); setCc(null); toast(t('Test added. Save to keep it.')) }} />}
  </>
}
function CatchCan({ name, onClose, onUse }: { name: string; onClose: () => void; onUse: (pr: number, du: number) => void }) {
  const { t, u } = useT(), [txt, setTxt] = useState(''), [mins, setMins] = useState<number>(), [dia, setDia] = useState<number>()
  const v = txt.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite), res = mins && dia ? catchCan(v, Math.PI * (dia / 2) ** 2, mins) : null
  return <Sheet title={t('Catch-can test: {s}', { s: name })} onClose={onClose}><div className="space-y-4">
    <ol className="list-decimal space-y-1 pl-5 text-soft"><li>{t('Set out at least 16 identical straight-sided cans in a grid.')}</li><li>{t('Run the station long enough to collect a measurable amount.')}</li><li>{t('Measure each can in milliliters and enter the numbers.')}</li></ol>
    <Grid><Num label={t('Run time (minutes)')} value={mins} onChange={setMins} /><Num label={t('Can opening diameter')} unit="in" d={3} value={dia} onChange={setDia} /></Grid>
    <Txt area label={t('Milliliters in each can')} value={txt} onChange={setTxt} hint={t('Separate with spaces or commas. {n} cans entered.', { n: v.length })} />
    {res ? <><Rows rows={[[t('Precipitation rate'), u(res.pr, 'inhr', 2)], [t('Uniformity (lowest quarter)'), u(res.du * 100, 'pct')]]} />{res.n < 16 && <Note tone="warn">{t('Fewer than 16 cans gives a rough result.')}</Note>}<Btn className="w-full" onClick={() => onUse(res.pr, res.du)}>{t('Use this result')}</Btn></> : <p className="text-soft">{t('Enter run time, diameter and at least 4 cans.')}</p>}
  </div></Sheet>
}
