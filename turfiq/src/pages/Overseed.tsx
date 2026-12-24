import { useState } from 'react'
import { SPECIES } from '../data/species'
import { diffDays } from '../engine/dates'
import { stageAdvice, stagePlan, STAGE_NAMES, type StageNo } from '../engine/establish'
import { bermudaOverseedPlan } from '../engine/seed'
import { planRuns } from '../engine/recommend'
import type { Field, ObsKind, SeedingInfo } from '../engine/types'
import { save } from '../lib/db'
import { useT } from '../lib/prefs'
import type { FieldView } from '../lib/store'
import { Bar, Btn, Card, cx, Grid, Note, Num, Rows, Sel, Tag, toast, Txt } from '../ui/kit'
import { OBS, speciesOptions, useRole, WeatherSource } from '../ui/shared'

export default function Overseed({ v }: { v: FieldView }) {
  const { t, r, u, date, clock } = useT(), f = v.field, role = useRole(), [edit, setEdit] = useState(!f.seeding?.date), est = v.est, [open, setOpen] = useState<StageNo | null>(null)
  const day = v.wx?.daily.find((d) => d.date === v.today), warm = SPECIES[f.species].season === 'warm'
  const report = async (k: ObsKind) => { await save('observation', { id: '', fieldId: f.id, date: v.today, kind: k }); toast(t('Reported. Plan updated.')) }
  const w = bermudaOverseedPlan(v.today, day?.soil ?? null, f.lat)
  return <>
    {edit ? <SeedForm f={f} today={v.today} onDone={() => setEdit(false)} /> : <Card title={t('Your seeding')} action={role.edit && <Btn small kind="alt" onClick={() => setEdit(true)}>{t('Edit')}</Btn>}><Rows rows={[[t('Seed'), `${t(SPECIES[f.seeding!.species].name)}${f.seeding!.variety ? ', ' + f.seeding!.variety : ''}`], [t('Date seeded'), <>{date(f.seeding!.date!)} {f.assumptions.includes('seedDate') && <Tag tone="warn">{t('Assumed')}</Tag>}</>], [t('Rate'), f.seeding!.rate ? t('{n} lb per 1,000 sq ft', { n: f.seeding!.rate }) : '--'], [t('Days since seeding'), Math.max(0, diffDays(f.seeding!.date!, v.today))]]} /></Card>}
    {est && !edit && <>
      <section className="stripes rounded-3xl bg-forest p-5 text-white sm:p-7"><p className="font-semibold text-white/85">{t('Stage {n} of 6', { n: est.stage })}</p><h2 className="num text-[clamp(2.2rem,9vw,3.6rem)] leading-none">{t(STAGE_NAMES[est.stage - 1])}</h2>
        <div className="mt-5"><Bar pct={est.estPct} label={t('Germination progress')} /></div>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2"><span><b className="num text-3xl">{u(est.estPct, 'pct')}</b> {est.observed === 'sprouts' ? t('sprouted, observed') : t('estimated progress')}</span>{est.observed !== 'sprouts' && <span><b className="num text-3xl">{est.daysLeft ?? '--'}</b> {t('days left, estimated')}</span>}</div>
        <p className="mt-3 text-white/90">{est.observed === 'sprouts' ? t('Sprouts observed on {d}.', { d: { q: est.observedDate!, u: 'date' } }) : est.window ? t('Estimated germination window: {a} to {b}.', { a: { q: est.window.from, u: 'date' }, b: { q: est.window.to, u: 'date' } }) : t('No date can be estimated yet.')} {est.established && t('Established around {d}.', { d: { q: est.established, u: 'date' } })}</p></section>
      {est.warnings.map((x, i) => <Note key={i} tone="warn">{r(x)}</Note>)}
      {role.log && <Card title={t('What do you see today?')}><p className="mb-3 text-soft">{t('Your report overrides the estimate and changes the water plan.')}</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{OBS.map(([k, l]) => { const on = v.logs.observations.some((o) => o.kind === k && o.date === v.today); return <button key={k} aria-pressed={on} onClick={() => !on && report(k)} className={cx('min-h-12 rounded-xl px-3 py-2 text-left font-semibold leading-tight', on ? 'bg-forest text-white dark:bg-turf' : 'bg-sunk')}>{t(l)}</button> })}</div></Card>}
      <Card title={t('Establishment program')}><ol className="space-y-2">{([1, 2, 3, 4, 5, 6] as StageNo[]).map((n) => {
        const now = n === est.stage, show = open == null ? now : open === n, a = stageAdvice(f, n), p = day?.eto != null && n < 6 ? stagePlan(f, n, day.eto, day.wind ?? 0, now ? v.logs : { ...v.logs, observations: [] }, v.today, day.sunrise?.slice(11, 16), day.sunset?.slice(11, 16)) : null, runs = p ? planRuns(f, p.netPerDay, { split: p.cyclesPerDay }).runs : []
        return <li key={n} className={cx('rounded-xl ring-1', now ? 'ring-2 ring-turf' : 'ring-line')}><button className="flex min-h-13 w-full items-center gap-3 px-3 py-2.5 text-left" aria-expanded={show} onClick={() => setOpen(show ? (0 as StageNo) : n)}><span className={cx('num grid size-8 shrink-0 place-items-center rounded-full text-lg', n <= est.stage ? 'bg-forest text-white dark:bg-turf' : 'bg-sunk')}>{n}</span><b className="flex-1">{t(STAGE_NAMES[n - 1])}</b>{now && <Tag tone="ok">{t('Now')}</Tag>}</button>
          {show && <div className="border-t border-line px-3 pb-3"><Rows rows={[
            [t('Watering'), p ? (p.everyDays === 1 ? t('Times a day: {n}', { n: p.cyclesPerDay }) : t('Every {n} days', { n: p.everyDays })) : n === 6 ? t('Follow the daily recommendation') : '--'],
            [t('Minutes per station'), runs.length && runs.every((x) => x.plan) ? [...new Set(runs.map((x) => x.plan!.perCycle))].join(' / ') + ' min' : '--'], [t('Start times'), p ? p.starts.map(clock).join(', ') : '--'],
            [t('Seedbed moisture'), p ? r(p.moisture) : t('Water when about half of root-zone storage is used')], [t('Fertilizer'), r(a.fert)], [t('Mowing'), r(a.mow)], [t('Traffic'), r(a.traffic)], [t('Watch for'), r(a.problems)]]} />{p && <p className="mt-2 text-[13px] text-soft">{t('Water figures use today’s evaporation of {e} and change daily.', { e: { q: day!.eto!, u: 'in', d: 2 } })}{!v.rec.final && ' ' + t('Minutes are provisional until pressure, flow, arcs and precipitation rate are confirmed.')}</p>}</div>}</li> })}</ol></Card></>}
    {!edit && f.seeding?.date && !est && <Note>{t('This grass is not grown from seed, so there is no germination plan.')}</Note>}
    <WeatherSource v={v} />
    {warm && <Card title={t('Winter overseeding of bermudagrass')}><Note tone={w.status === 'ideal' ? 'ok' : w.status === 'off' ? 'info' : 'warn'}>{r(w.headline)}{w.why.map((x, i) => <span key={i} className="block">{r(x)}</span>)}</Note><h3 className="mb-1 mt-4 font-bold">{t('Fall steps')}</h3><ol className="list-decimal space-y-1 pl-5">{w.steps.map((x, i) => <li key={i}>{r(x)}</li>)}</ol><h3 className="mb-1 mt-4 font-bold">{t('Spring transition back to bermudagrass')}</h3><ol className="list-decimal space-y-1 pl-5">{w.spring.map((x, i) => <li key={i}>{r(x)}</li>)}</ol></Card>}
  </>
}
function SeedForm({ f, today, onDone }: { f: Field; today: string; onDone: () => void }) {
  const { t } = useT(), [s, setS] = useState<SeedingInfo>(f.seeding ?? { species: 'prg', date: today, seedbed: 'surface' }), role = useRole()
  if (!role.edit) return null
  return <Card title={t('Seeding details')}><div className="space-y-4"><Grid>
    <Txt type="date" label={t('Date seeded')} assumed={f.assumptions.includes('seedDate')} value={s.date} onChange={(d) => setS({ ...s, date: d })} /><Sel label={t('Seed species')} assumed={f.assumptions.includes('seedSpecies')} value={s.species} onChange={(species) => setS({ ...s, species })} options={speciesOptions(t, (x) => !!x.germDays)} />
    <Txt label={t('Seed variety')} value={s.variety} onChange={(variety) => setS({ ...s, variety })} /><Num label={t('Seeding rate (lb per 1,000 sq ft)')} value={s.rate} onChange={(rate) => setS({ ...s, rate })} />
    <Sel label={t('Seedbed preparation')} value={s.seedbed ?? 'surface'} onChange={(seedbed) => setS({ ...s, seedbed })} options={[['surface', t('Broadcast on the surface')], ['verticut', t('Verticut, then broadcast')], ['topdressed', t('Topdressed')], ['slit', t('Slit seeded')]]} /><Txt label={t('Fertilizer applied')} value={s.fertilizer} onChange={(fertilizer) => setS({ ...s, fertilizer })} />
    <Txt label={t('Expected use')} value={s.use} onChange={(use) => setS({ ...s, use })} /></Grid><p className="text-[14px] text-soft">{t('Existing turf, area, soil, drainage and sprinklers come from the field profile.')}</p>
    <div className="flex gap-3">{f.seeding && <Btn kind="alt" onClick={onDone}>{t('Cancel')}</Btn>}<Btn className="flex-1" disabled={!s.date} onClick={async () => { await save('field', { ...f, seeding: s, assumptions: f.assumptions.filter((a) => a !== 'seedDate' && a !== 'seedSpecies') }); toast(t('Saved')); onDone() }}>{t('Create plan')}</Btn></div>
    {f.seeding && <Btn kind="ghost" onClick={async () => { await save('field', { ...f, seeding: undefined }); toast(t('Seeding cleared')) }}>{t('End this seeding program')}</Btn>}</div></Card>
}
