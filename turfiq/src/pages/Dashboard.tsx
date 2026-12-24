import { AlertTriangle, CalendarCheck, ChevronRight, Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Droplet, Droplets, FlaskConical, Heart, PencilLine, RefreshCw, Snowflake, Sprout, Sun, Thermometer, Timer, Waves, Wind } from 'lucide-react'
import { useState } from 'react'
import { annualPlan } from '../engine/calendar'
import { addDays, diffDays } from '../engine/dates'
import { STAGE_NAMES } from '../engine/establish'
import { fertAdvice } from '../engine/fert'
import type { Verdict } from '../engine/recommend'
import { save } from '../lib/db'
import { useT } from '../lib/prefs'
import { useData, type FieldView } from '../lib/store'
import { Bar, Btn, Card, cx, Note, Seg, Stat, Tag, toast } from '../ui/kit'
import { Chart } from '../ui/charts'
import { WeatherDetail } from '../ui/WeatherDetail'
import { FieldPicker, LogSheet, NoFields, useRole, WeatherSource, type LogKind } from '../ui/shared'

const LOOK: Record<Verdict, [string, typeof Droplets]> = { 'WATER TODAY': ['bg-[#14508f]', Droplets], 'REDUCE WATERING': ['bg-[#14508f]', Droplet], 'SKIP WATERING': ['bg-forest', Sprout], 'RAIN DELAY': ['bg-[#33424f]', CloudRain], 'CHECK SOIL MOISTURE': ['bg-[#8a3d00]', AlertTriangle], 'RESUME IRRIGATION': ['bg-[#1c6a32]', Droplets] }
export const WxIcon = ({ code, size = 24 }: { code: number | null; size?: number }) => { const c = code ?? 0, I = c >= 95 ? CloudLightning : c >= 71 && c <= 77 ? Snowflake : c >= 51 ? CloudRain : c >= 45 ? CloudFog : c === 3 ? Cloud : c >= 1 ? CloudSun : Sun; return <I size={size} aria-hidden className={c >= 51 ? 'text-water' : c >= 3 ? 'text-soft' : 'text-[var(--c2)]'} /> }
const DIR = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

export function VerdictPanel({ v, onLog }: { v: FieldView; onLog?: (k: LogKind) => void }) {
  const { t, r, u, clock } = useT(), { rec, field } = v, [bg, I] = LOOK[rec.verdict], role = useRole()
  const mins = rec.waters ? rec.totalMinutes : rec.verdict === 'CHECK SOIL MOISTURE' ? null : 0
  return <section aria-label={t('Recommendation today')} className={cx('stripes rounded-3xl p-5 text-white sm:p-7', bg)}>
    <div className="flex items-center gap-2 font-semibold text-white/90"><I size={22} aria-hidden />{t('Today at {f}', { f: field.name })}</div>
    <h1 className="num mt-2 text-[clamp(2.6rem,11vw,4.5rem)] uppercase leading-[.95]">{t(rec.verdict)}</h1>
    <p className="mt-3 max-w-[60ch] text-[1.08rem] leading-snug">{r(rec.why)}</p>
    <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-3 border-t border-white/25 pt-4">
      <div><div className="num text-5xl leading-none">{mins == null ? '--' : mins}<span className="ml-1 text-2xl">min</span></div><div className="mt-1 text-[14px] text-white/85">{rec.runs.length ? t('Total run time, {n} stations', { n: rec.runs.length }) : t('Add stations to get run times')}</div></div>
      {rec.waters && rec.totalMinutes != null && <div><div className="num text-3xl leading-none">{u(rec.gallons, 'gal')}</div><div className="mt-1 text-[14px] text-white/85">{t('{d} applied', { d: { q: rec.gross, u: 'in', d: 2 } })}</div></div>}
      {rec.waters && rec.program && <div><div className="num text-3xl leading-none">{clock(rec.program.starts[0])}</div><div className="mt-1 text-[14px] text-white/85">{rec.program.starts.length > 1 ? t('First of {n} starts', { n: rec.program.starts.length }) : t('Start time')}</div></div>}
    </div>
    {rec.waters && !rec.final && rec.runs.length > 0 && <p className="mt-4 rounded-xl bg-black/25 px-3 py-2 text-[15px]"><b>{t('Provisional run time.')}</b> {t('Confirm first:')} {rec.missing.map(r).join(', ')}. <a href={`#/fields/${field.id}/irrigation`} className="font-semibold underline">{t('Confirm now')}</a></p>}
    {onLog && role.log && <div className="mt-4 flex flex-wrap gap-2"><Btn small className="!bg-white !text-[#12382a]" icon={PencilLine} onClick={() => onLog('water')}>{t('Log water')}</Btn><Btn small className="!bg-white/15 !text-white !ring-0" onClick={() => onLog('observe')}>{t('Report conditions')}</Btn>
      {role.edit && rec.runs.length > 0 && <Btn small className="!bg-white/15 !text-white !ring-0" onClick={async () => { await save('field', { ...field, paused: field.paused ? undefined : { since: v.today, reason: '' } }); toast(t('Saved')) }}>{field.paused ? t('Mark clock as on') : t('Mark clock as off')}</Btn>}</div>}
    {field.paused && <p className="mt-3 text-[14px] text-white/85">{t('You marked this clock off on {d}. TurfIQ does not control it.', { d: { q: field.paused.since, u: 'date' } })}</p>}
  </section>
}

export default function Dashboard() {
  const { t, r, u, date } = useT(), { active: v, refresh, refreshing } = useData(), [log, setLog] = useState<LogKind | null>(null), [span, setSpan] = useState<'7' | '14'>('7')
  if (!v) return <NoFields />
  const { wx, rec, est, today, logs, health } = v, day = wx?.daily.find((d) => d.date === today), cur = wx?.current, ob = wx?.observed && Date.now() - Date.parse(wx.observed.time) < 3 * 36e5 ? wx.observed : null
  const next = (wx?.daily ?? []).filter((d) => d.date >= today).slice(0, Number(span)), fert = fertAdvice(v.field, wx, logs, today, est)
  const done = new Set(logs.tasks.filter((x) => x.done).map((x) => x.id)), tasks = [...annualPlan(v.field, today), ...logs.tasks.filter((x) => x.custom && !x.done)].filter((x) => !done.has(x.id) && diffDays(today, x.date) <= 30).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4)
  const chart = (wx?.daily ?? []).filter((d) => d.date >= addDays(today, -7) && d.date <= addDays(today, 7)), rain7 = next.slice(0, 7).reduce((s, d) => s + (d.precip ?? 0), 0)
  const temp = ob?.tempF ?? cur?.tempF, wind = ob?.wind ?? cur?.wind, dir = ob?.windDir ?? cur?.windDir, src = ob ? t('Measured') : t('Modeled')
  const fmtIn = (n: number) => u(n, 'in', 2)
  return <div className="space-y-4">
    <div className="flex items-end gap-2"><div className="flex-1"><FieldPicker /></div><Btn kind="alt" icon={RefreshCw} label={t('Refresh weather')} disabled={refreshing} onClick={refresh} /></div>
    <VerdictPanel v={v} onLog={setLog} />
    {v.alerts.filter((a) => a.level !== 'info').slice(0, 4).map((a) => <Note key={a.id} tone={a.level as 'warn'}>{r(a.msg)}</Note>)}
    <WeatherSource v={v} />
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat icon={Thermometer} label={t('Air temperature')} value={u(temp, 'F')} sub={wx ? src : ''} tone="warn" />
      <Stat icon={Thermometer} label={t('Soil temperature')} value={u(day?.soil ?? cur?.soil, 'F')} sub={day ? (day.soilEstimated ? t('Estimated from air') : t('Modeled, 2 in deep')) : ''} />
      <Stat icon={Droplet} label={t('Humidity')} value={u(ob?.rh ?? cur?.rh, 'pct')} sub={wx ? src : ''} tone="water" />
      <Stat icon={Wind} label={t('Wind')} value={u(wind, 'mph')} sub={dir != null ? t('From {d}. {s}', { d: t(DIR[Math.round(dir / 45) % 8]), s: src }) : ''} />
      <Stat icon={CloudRain} label={t('Rain right now')} value={u(ob?.precip1h ?? cur?.precip, 'in', 2)} sub={ob?.precip1h != null ? t('Measured, last hour') : wx ? t('Modeled') : ''} tone="water" />
      <Stat icon={CloudRain} label={t('Rain expected, 7 days')} value={wx ? u(rain7, 'in', 2) : '--'} sub={wx ? t('Forecast') : ''} tone="water" />
      <Stat icon={Waves} label={t('Evapotranspiration today')} value={u(day?.eto, 'in', 2)} sub={rec.etc != null ? t('Turf use {e}', { e: { q: rec.etc, u: 'in', d: 2 } }) : ''} tone="water" />
      <Stat icon={Droplets} label={t('Soil moisture')} value={rec.balance ? u(rec.balance.pct, 'pct') : '--'} sub={rec.balance ? (rec.balance.anchor === 'reading' ? t('Your reading, carried forward') : rec.balance.anchored ? t('Estimated balance') : t('Rough estimate, take a reading')) : ''} tone="water" />
      <Stat icon={Heart} label={t('Turf health score')} value={health.score ?? '--'} sub={health.score == null ? t('Rate the field to start') : health.complete ? t('Estimated, out of 100') : t('Partial data, out of 100')} />
      <Stat icon={Timer} label={t('Next watering')} value={rec.waters ? t('Today') : rec.nextDate ? date(rec.nextDate) : '--'} sub={rec.intervalDays ? t('Days between waterings: {n}', { n: rec.intervalDays }) : ''} tone="water" />
      <Stat icon={FlaskConical} label={t('Next fertilizer')} value={fert.nextDate ? (fert.go === 'go' ? t('Now') : date(fert.nextDate)) : '--'} sub={r(fert.programName)} />
      <Stat icon={Sprout} label={t('Germination')} value={est ? (est.observed === 'sprouts' ? t('Up') : u(est.estPct, 'pct')) : '--'} sub={est ? (est.observed === 'sprouts' ? t('Observed') : t('Estimated')) : t('No seeding on file')} />
    </div>
    {ob && <p className="text-[14px] text-soft">{t('Measured at {s}, {d} mi away.', { s: ob.station, d: ob.distanceMi.toFixed(1) })}</p>}
    {est && <Card title={t('Germination progress')} icon={Sprout} action={<a className="inline-flex min-h-10 items-center font-semibold text-turfink" href="#/care/overseed">{t('Open plan')}<ChevronRight size={18} aria-hidden /></a>}>
      <Bar pct={est.estPct} label={t('Germination progress')} /><div className="mt-2 flex flex-wrap items-center gap-2"><Tag tone={est.observed === 'sprouts' ? 'ok' : 'info'}>{est.observed === 'sprouts' ? t('Observed') : t('Estimated')}</Tag><span className="font-semibold">{t(STAGE_NAMES[est.stage - 1])}</span><span className="text-soft">{est.observed === 'sprouts' ? '' : est.daysLeft != null ? t('About {n} days to sprouting', { n: est.daysLeft }) : t('No date while soil is this cold')}</span></div>
      {est.warnings.slice(0, 1).map((w, i) => <Note key={i} tone="warn" className="mt-3">{r(w)}</Note>)}</Card>}
    {wx && <Card title={t('Forecast')} action={<Seg label={t('Forecast length')} value={span} onChange={setSpan} options={[['7', t('7 days')], ['14', t('14 days')]]} />}>
      <ul className="divide-y divide-line">{next.map((d) => <li key={d.date} className="flex items-center gap-3 py-2"><span className="w-20 shrink-0 font-semibold">{d.date === today ? t('Today') : date(d.date, { weekday: 'short', day: 'numeric' })}</span><WxIcon code={d.code} /><span className="w-24 shrink-0 tabular-nums"><b>{u(d.tmax, 'F')}</b> <span className="text-soft">{u(d.tmin, 'F')}</span></span><span className="ml-auto text-right text-[14px] tabular-nums"><span className={cx((d.prob ?? 0) >= 50 && 'font-semibold text-water')}>{u(d.precip, 'in', 2)} ({u(d.prob, 'pct')})</span><span className="block text-soft">ET {u(d.eto, 'in', 2)}</span></span></li>)}</ul>
    </Card>}
    {wx && <Card title={t('Water in and out')}><Chart title={t('Daily rain and reference ET')} fmt={fmtIn} labels={chart.map((d) => date(d.date, { month: 'numeric', day: 'numeric' }))} mark={chart.findIndex((d) => d.date === today)} series={[{ name: t('Rain'), color: 1, values: chart.map((d) => d.precip) }, { name: t('Reference ET'), color: 2, values: chart.map((d) => d.eto) }]} /><p className="mt-1 text-[14px] text-soft">{t('The dashed line marks today. Later bars are forecast.')}</p></Card>}
    <WeatherDetail v={v} />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={t('Maintenance reminders')} icon={CalendarCheck} action={<a className="inline-flex min-h-10 items-center font-semibold text-turfink" href="#/care/calendar">{t('Calendar')}<ChevronRight size={18} aria-hidden /></a>}>{tasks.length ? <ul className="divide-y divide-line">{tasks.map((x) => <li key={x.id} className="flex justify-between gap-3 py-2"><span className="font-medium">{r(x.title)}</span><span className="shrink-0 text-soft">{date(x.date)}</span></li>)}</ul> : <p className="text-soft">{t('Nothing due in the next 30 days.')}</p>}</Card>
      <Card title={t('Why this recommendation')}><ul className="space-y-1.5">{rec.reasons.map((x, i) => <li key={i}>{r(x)}</li>)}</ul><p className="mt-3 text-[14px] text-soft">{t('Confidence')}: <b>{t({ high: 'High', medium: 'Medium', low: 'Low' }[rec.confidence])}</b></p><ul className="mt-1 list-disc space-y-1 pl-5 text-[14px] text-soft">{rec.assumptions.map((x, i) => <li key={i}>{r(x)}</li>)}</ul></Card>
    </div>
    <Card title={t('Health score details')} icon={Heart}><ul className="space-y-2.5">{health.parts.map((p, i) => <li key={i}><div className="mb-1 flex justify-between text-[15px]"><span>{r(p.label)}</span><span className="font-semibold">{p.known ? `${Math.round(p.pts)} / ${p.max}` : t('No data')}</span></div><Bar pct={p.known ? (p.pts / p.max) * 100 : 0} label={r(p.label)} /></li>)}</ul><Btn small kind="alt" className="mt-4" onClick={() => setLog('rate')}>{t('Rate this field')}</Btn></Card>
    {log && <LogSheet v={v} start={log} onClose={() => setLog(null)} />}
  </div>
}
