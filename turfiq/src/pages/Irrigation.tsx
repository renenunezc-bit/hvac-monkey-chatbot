import { CalendarOff, Droplets, PiggyBank } from 'lucide-react'
import { useState } from 'react'
import { SOILS } from '../engine/soils'
import { absencePlan } from '../engine/absence'
import { addDays } from '../engine/dates'
import { monthly, usage } from '../engine/tracking'
import { cycleSoak, DEFAULT_EFFICIENCY, gallonsFor, runtimeMin, runtimeMultiplier, soilStore } from '../engine/water'
import type { Field } from '../engine/types'
import { controllerStatement } from '../integrations/devices'
import { save } from '../lib/db'
import { useT } from '../lib/prefs'
import { useData, type FieldView } from '../lib/store'
import { Chart } from '../ui/charts'
import { Bar, Btn, Card, go, Grid, Note, Num, Rows, Seg, Sel, Stat, Table, Tag, toast, Txt } from '../ui/kit'
import { FieldPicker, LogSheet, NoFields, useRole, WeatherSource } from '../ui/shared'
import { VerdictPanel } from './Dashboard'

export default function Irrigation({ tab = 'schedule' }: { tab?: string }) {
  const { t } = useT(), { active: v } = useData()
  if (!v) return <NoFields />
  return <div className="space-y-4"><h1 className="text-2xl font-bold">{t('Irrigation')}</h1><FieldPicker />
    <Seg label={t('Irrigation')} value={tab} onChange={(x) => go('#/irrigation/' + x)} options={[['schedule', t('Schedule')], ['calculator', t('Calculator')], ['away', t('Away mode')], ['usage', t('Water and cost')]]} />
    {tab === 'calculator' ? <Calculator key={v.field.id} v={v} /> : tab === 'away' ? <Away key={v.field.id} v={v} /> : tab === 'usage' ? <Usage v={v} /> : <Schedule v={v} />}</div>
}

function Schedule({ v }: { v: FieldView }) {
  const { t, r, u, clock, date } = useT(), { rec, field: f } = v, [log, setLog] = useState(false), p = rec.program, role = useRole()
  const problems = rec.runs.flatMap((x) => x.calc.problems.filter((y) => y.level !== 'info').map((y) => ({ s: x.calc.station.name, ...y })))
  const uniq = [...new Map(problems.map((x) => [r(x.msg), x])).values()]
  return <>
    <VerdictPanel v={v} />
    {uniq.map((x, i) => <Note key={i} tone={x.level}><b>{problems.filter((y) => r(y.msg) === r(x.msg)).map((y) => y.s).join(', ')}:</b> {r(x.msg)}</Note>)}
    {p && rec.totalMinutes != null ? <Card title={t('Settings for your irrigation clock')} icon={Droplets} action={rec.final ? <Tag tone="ok">{t('Final')}</Tag> : <Tag tone="warn">{t('Provisional')}</Tag>}>
      {!rec.waters && <Note className="mb-3">{t('Not needed today. These are the settings to use at the next watering.')}</Note>}
      <div className="grid gap-4 sm:grid-cols-[1fr_1.2fr]"><div className="rounded-xl bg-sunk p-4"><div className="text-[14px] font-semibold text-soft">{t('Program {p}', { p: p.name })}</div>
        <ol className="mt-2 space-y-1">{p.starts.map((s, i) => <li key={i} className="flex items-baseline justify-between"><span className="text-soft">{t('Start {n}', { n: i + 1 })}</span><span className="num text-2xl">{clock(s)}</span></li>)}</ol>
        <div className="mt-2 border-t border-line pt-2 text-[15px]">{p.everyDays === 1 ? t('Every day') : t('Every {n} days (interval)', { n: p.everyDays })}</div></div>
        <Table head={[t('Station'), t('Minutes per start'), t('Total'), t('Gallons')]} rows={rec.runs.map((x, i) => [x.calc.station.name, <b className="num text-xl">{p.rows[i].minutes}</b>, p.rows[i].minutes * p.starts.length, x.calc.gpm ? u(x.calc.gpm * p.rows[i].minutes * p.starts.length, 'gal') : '--'])} /></div>
      {p.starts.length > 1 && !rec.stage && <p className="mt-3 text-[15px] text-soft">{t('Water is split into {n} cycles so it soaks in instead of running off. Each area rests at least {m} minutes between cycles.', { n: p.starts.length, m: Math.max(...rec.runs.map((x) => x.plan?.soak ?? 0)) })}</p>}
      {rec.stage && <p className="mt-3 text-[15px] text-soft">{t('Target')}: {r(rec.stage.moisture)}.</p>}
      <p className="mt-3 text-[15px] text-soft">{t(controllerStatement(null))}</p>{role.log && <Btn className="mt-4" onClick={() => setLog(true)}>{t('Log water')}</Btn>}
    </Card> : <Card title={t('Settings for your irrigation clock')}><p className="mb-3">{f.irrigation.stations.length ? t('One or more stations have no flow figure, so run times cannot be calculated.') : t('Add your stations and sprinklers to get minutes for each station.')}</p><Btn onClick={() => go(`#/fields/${f.id}/irrigation`)}>{t('Set up irrigation')}</Btn></Card>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label={t('Water needed now')} value={u(rec.net, 'in', 2)} sub={t('{g} with losses', { g: { q: rec.gross, u: 'in', d: 2 } })} /><Stat label={t('Total gallons')} value={u(rec.gallons, 'gal')} /><Stat label={t('This week')} value={u(rec.weeklyGross, 'in', 2)} sub={rec.weeklyGross != null ? u(gallonsFor(rec.weeklyGross, f.sqft), 'gal') : ''} /><Stat label={t('This month, estimate')} value={u(rec.monthlyGallons, 'gal')} sub={rec.monthlyBasis === 'normals' ? t('From CIMIS zone 12 averages') : rec.monthlyBasis ? t('From this week’s forecast') : ''} /></div>
    <Card title={t('How this was calculated')}><Rows rows={[[t('Reference ET (ETo)'), u(rec.etoToday, 'in', 2)], [t('Turf coefficient (Kc)'), rec.kc.toFixed(2)], [t('Turf ET = ETo × Kc'), u(rec.etc, 'in', 2)], [t('Root-zone storage'), rec.balance ? u(rec.balance.taw, 'in', 2) : '--'], [t('Used so far'), rec.balance ? u(rec.balance.depletion, 'in', 2) : '--'], [t('Watering point (half used)'), rec.balance ? u(rec.balance.raw, 'in', 2) : '--'], [t('Useful rain, next 48 hours'), u(rec.rain48, 'in', 2)], [t('Soil intake rate'), u(soilStore(f).intake, 'inhr', 2)], [t('Watering frequency'), rec.intervalDays ? t('Days between waterings: {n}', { n: rec.intervalDays }) : '--']]} />
      <ul className="mt-3 list-disc space-y-1 pl-5 text-[14px] text-soft">{rec.assumptions.map((a, i) => <li key={i}>{r(a)}</li>)}</ul></Card>
    {rec.balance && rec.balance.days.length > 1 && <Card title={t('Root-zone water, last {n} days', { n: rec.balance.days.length })}><Chart kind="line" title={t('Share of storage still available')} max={100} fmt={(n) => u(n, 'pct')} labels={rec.balance.days.map((d) => date(d.date, { month: 'numeric', day: 'numeric' }))} series={[{ name: t('Available water'), color: 1, values: rec.balance.days.map((d) => (1 - d.depletion / rec.balance!.taw) * 100) }]} /></Card>}
    <WeatherSource v={v} />{log && <LogSheet v={v} start="water" onClose={() => setLog(false)} />}
  </>
}

function Calculator({ v }: { v: FieldView }) {
  const { t, u } = useT(), f = v.field, first = v.rec.runs[0]?.calc, s = soilStore(f)
  const [eto, setEto] = useState<number | undefined>(v.rec.etoToday ?? undefined), [days, setDays] = useState<number | undefined>(v.rec.intervalDays ?? 3), [kc, setKc] = useState<number | undefined>(+v.rec.kc.toFixed(2)), [rain, setRain] = useState<number | undefined>(0), [area, setArea] = useState<number | undefined>(f.sqft), [pr, setPr] = useState<number | undefined>(first?.pr ? +first.pr.toFixed(2) : undefined)
  const [loss, setLoss] = useState<'eff' | 'du'>(first?.prBasis === 'catchcan' ? 'du' : 'eff'), [eff, setEff] = useState<number | undefined>((f.irrigation.efficiency ?? DEFAULT_EFFICIENCY) * 100), [du, setDu] = useState<number | undefined>(first?.du ? Math.round(first.du * 100) : 70), [soil, setSoil] = useState<Field['soil']>(f.soil)
  const ok = eto != null && kc != null && days != null && area, need = ok ? Math.max(0, eto * kc * days - (rain ?? 0)) : null
  const gross = need == null ? null : need * (loss === 'eff' ? 100 / Math.max(10, eff ?? 75) : runtimeMultiplier((du ?? 70) / 100)), mins = gross != null && pr ? runtimeMin(gross, pr) : null
  const intake = SOILS[soil].intake * (s.intake / SOILS[f.soil].intake), plan = mins && pr ? cycleSoak(Math.max(1, Math.round(mins)), pr, intake, SOILS[soil].asa[0]) : null
  return <><Card title={t('Irrigation calculator')}><p className="mb-4 text-soft">{t('Starts with this field’s numbers. Changes here do not alter the field.')}</p><Grid>
    <Num label={t('Reference ET per day')} unit="in" d={3} value={eto} onChange={setEto} /><Num label={t('Turf coefficient (Kc)')} value={kc} onChange={setKc} /><Num label={t('Days since last watering')} value={days} onChange={setDays} /><Num label={t('Effective rainfall in that time')} unit="in" value={rain} onChange={setRain} /><Num label={t('Area')} unit="sqft" d={0} value={area} onChange={setArea} /><Num label={t('Precipitation rate')} unit="inhr" value={pr} onChange={setPr} />
    <Sel label={t('Losses')} value={loss} onChange={setLoss} options={[['eff', t('Use irrigation efficiency')], ['du', t('Use catch-can uniformity')]]} hint={t('Only one is applied, so losses are not counted twice.')} />{loss === 'eff' ? <Num label={t('Efficiency (%)')} value={eff} onChange={setEff} /> : <Num label={t('Uniformity, DU (%)')} value={du} onChange={setDu} />}
    <Sel label={t('Soil type')} value={soil} onChange={setSoil} options={Object.entries(SOILS).map(([k, x]) => [k as Field['soil'], t(x.name)])} /></Grid></Card>
    <Card title={t('Result')}><Rows rows={[[t('Net water required'), u(need, 'in', 2)], [t('Applied depth with losses'), u(gross, 'in', 2)], [t('Total gallons'), gross != null && area ? u(gallonsFor(gross, area), 'gal') : '--'], [t('Run time per station'), plan ? <b className="num text-3xl">{plan.minutes} min</b> : '--'], [t('Cycles'), plan ? t('{n} of {m} minutes', { n: plan.cycles, m: plan.perCycle }) : '--'], [t('Soak between cycles'), plan?.soak ? `${plan.soak} min` : t('Not needed')]]} />
      <div className="mt-4 rounded-xl bg-sunk p-3 text-[14px] leading-relaxed"><p>{t('Turf ET = reference ET × turf coefficient')}</p><p>{t('Gallons = inches × square feet × 0.623')}</p><p>{t('Minutes = applied inches ÷ precipitation rate × 60')}</p></div></Card></>
}

function Away({ v }: { v: FieldView }) {
  const { t, r, u, date } = useT(), { absences } = useData(), role = useRole(), saved = absences.filter((a) => a.fieldId === v.field.id && a.end >= v.today).sort((a, b) => a.start.localeCompare(b.start))[0]
  const [a, setA] = useState<string>(saved?.start ?? addDays(v.today, 1)), [b, setB] = useState<string>(saved?.end ?? addDays(v.today, 4))
  const p = a && b ? absencePlan(v.field, v.wx, v.logs, v.est, a < v.today ? v.today : a, b, v.today) : null, L = { low: t('Low'), medium: t('Medium'), high: t('High') }, TN = { low: 'ok', medium: 'warn', high: 'critical' } as const
  return <><Card title={t('When will staff be away?')} icon={CalendarOff}><Grid><Txt type="date" label={t('First day away')} value={a} onChange={setA} /><Txt type="date" label={t('Last day away')} value={b} onChange={setB} /></Grid>
    {role.edit && <Btn small kind="alt" className="mt-3" disabled={!p} onClick={async () => { await save('absence', { id: saved?.id ?? '', fieldId: v.field.id, start: a, end: b }); toast(t('Saved')) }}>{t('Save these dates')}</Btn>}<p className="mt-2 text-[14px] text-soft">{t('The plan is recalculated each time weather updates. Turn on alerts in Settings to hear about changes.')}</p></Card>
    {b < a && <Note tone="warn">{t('The last day must be after the first day.')}</Note>}
    {!v.wx && <WeatherSource v={v} />}
    {p && <><section className="stripes rounded-3xl bg-forest p-5 text-white sm:p-7"><h2 className="text-[clamp(1.6rem,6vw,2.4rem)] font-bold leading-tight">{r(p.headline)}</h2>{p.resume && <p className="mt-3 text-lg">{t('Plan to turn it back on: {d}', { d: { q: p.resume, u: 'date' } })}</p>}<ul className="mt-4 space-y-1.5 border-t border-white/25 pt-4">{p.reasons.map((x, i) => <li key={i}>{r(x)}</li>)}</ul></section>
      <div className="flex flex-wrap gap-3"><span>{t('Risk of drying out')}: <Tag tone={TN[p.dryRisk]}>{L[p.dryRisk]}</Tag></span><span>{t('Risk of too much water')}: <Tag tone={TN[p.wetRisk]}>{L[p.wetRisk]}</Tag></span></div>
      <Card title={t('Day by day')}><ul className="divide-y divide-line">{p.days.map((d) => <li key={d.date} className="py-2.5"><div className="flex items-center gap-3"><b className="w-24 shrink-0">{date(d.date, { weekday: 'short', month: 'short', day: 'numeric' })}</b><Tag tone={d.action === 'run' ? 'info' : d.action === 'inspect' ? 'warn' : undefined}>{d.action === 'run' ? (p.scale < 1 && p.scale > 0 ? t('Run at {p}', { p: { q: p.scale * 100, u: 'pct' } }) : t('Run')) : d.action === 'inspect' ? t('Inspect on site') : t('Off')}</Tag><span className="ml-auto text-[14px] text-soft">{d.known ? <>{t('Rain')} {u(d.rain, 'in', 2)}, {u(d.tmin, 'F')} {t('low')}</> : t('Beyond forecast')}</span></div>{d.known && <div className="mt-2"><Bar tone={d.storage < 40 ? 'warn' : 'water'} pct={d.storage} label={t('Moisture if irrigation stays off')} /></div>}</li>)}</ul><p className="mt-2 text-[14px] text-soft">{t('Bars show moisture if irrigation stays off.')}</p></Card>
      <Note>{t(controllerStatement(null))}</Note></>}
  </>
}

function Usage({ v }: { v: FieldView }) {
  const { t, u, date } = useT(), f = v.field, x = usage(f, v.logs, v.today), m12 = monthly(v.logs, v.today), role = useRole(), { views, org } = useData(), rate = f.waterRate ?? org.waterRate
  const setRate = (p: Partial<NonNullable<Field['waterRate']>>) => save('field', { ...f, waterRate: { price: rate?.price ?? 0, unit: rate?.unit ?? 'ccf', ...p } }), [log, setLog] = useState(false), lab = m12.map((k) => date(k.key + '-15', { month: 'short' }))
  return <>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label={t('Today')} value={u(x.day, 'gal')} /><Stat label={t('Last 7 days')} value={u(x.week, 'gal')} /><Stat label={t('Last 30 days')} value={u(x.month, 'gal')} /><Stat label={t('Last 12 months')} value={u(x.year, 'gal')} sub={x.water != null ? u(x.water, 'usd') : t('Enter a water rate')} /></div>
    <p className="text-[14px] text-soft">{t('Totals come only from water you log.')}</p>
    <div className="flex flex-wrap gap-2">{role.log && <Btn onClick={() => setLog(true)}>{t('Log water or cost')}</Btn>}</div>
    <Card title={t('Saved by skipping')} icon={PiggyBank}><div className="num text-4xl">{u(x.saved, 'gal')}</div><p className="text-soft">{x.savedCost != null ? t('Worth about {c} in 12 months', { c: { q: x.savedCost, u: 'usd' } }) : t('Log a skipped watering to count savings.')}</p></Card>
    <Card title={t('Water and turf condition')}><div className="space-y-6"><Chart title={t('Water applied each month')} labels={lab} fmt={(n) => u(n, 'gal')} series={[{ name: t('Water'), color: 1, values: m12.map((k) => k.gallons || null) }]} /><Chart kind="line" title={t('Average field rating (0 to 100)')} max={100} labels={lab} fmt={(n) => String(Math.round(n))} series={[{ name: t('Rating'), color: 'turf', values: m12.map((k) => k.rating) }]} /></div></Card>
    <Card title={t('Local water rate')}><fieldset disabled={!role.edit}><Grid><Num label={t('Price ($)')} value={rate?.price} onChange={(price) => setRate({ price: price ?? 0 })} /><Sel label={t('Per')} value={rate?.unit ?? 'ccf'} onChange={(unit) => setRate({ unit })} options={[['ccf', t('CCF (748 gallons)')], ['kgal', t('1,000 gallons')], ['gal', t('Gallon')], ['m3', t('Cubic meter')]]} /></Grid></fieldset></Card>
    <Card title={t('Costs, last 12 months')}><Rows rows={[[t('Water'), x.water == null ? '--' : u(x.water, 'usd')], [t('Fertilizer'), u(x.fert, 'usd')], [t('Seed'), u(x.seed, 'usd')], [t('Labor, equipment and repairs'), u(x.other, 'usd')], [t('Total for this field'), u(x.total, 'usd')], [t('Cost per 1,000 sq ft'), u(x.perSqft * 1000, 'usd')], [t('Cost per sq ft'), u(x.perSqft, 'usd', 4)]]} /></Card>
    {views.length > 1 && <Card title={t('All fields')}><Table head={[t('Field'), t('Gallons'), t('Cost'), t('Per 1,000 sq ft')]} rows={views.map((y) => { const z = usage(y.field, y.logs, y.today); return [y.field.name, u(z.year, 'gal'), u(z.total, 'usd', 0), u(z.perSqft * 1000, 'usd')] })} /></Card>}
    {log && <LogSheet v={v} start="water" onClose={() => setLog(false)} />}
  </>
}
