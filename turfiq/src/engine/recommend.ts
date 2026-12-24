import { inCentralValley, ZONE12_ETO } from '../data/climate'
import { addDays, clamp, diffDays, month, round, sum, toMin } from './dates'
import { establishment, stagePlan, type Establishment, type StagePlan } from './establish'
import { calcStation, type StationCalc } from './hydraulics'
import { m, q, type Msg } from './msg'
import { SOILS } from './soils'
import type { Field, FieldLogs, Weather } from './types'
import {
  buildProgram, cycleSoak, DEFAULT_EFFICIENCY, effectiveRain, forecastCredit, gallonsFor, isDormant, kcFor, recentObs, runtimeMin, runtimeMultiplier,
  soilStore, turfET, waterBalance, type Balance, type ClockProgram, type CyclePlan,
} from './water'

export type Verdict = 'WATER TODAY' | 'REDUCE WATERING' | 'SKIP WATERING' | 'RAIN DELAY' | 'CHECK SOIL MOISTURE' | 'RESUME IRRIGATION'
export interface StationRun { calc: StationCalc; plan: CyclePlan | null; gallons: number | null; gross: number }
export interface Recommendation {
  verdict: Verdict; why: Msg; reasons: Msg[]
  waters: boolean
  net: number; gross: number; gallons: number
  runs: StationRun[]; totalMinutes: number | null
  final: boolean; missing: Msg[]
  program: ClockProgram | null
  balance: Balance | null; est: Establishment | null; stage: StagePlan | null
  kc: number; etc: number | null; etoToday: number | null
  intervalDays: number | null; nextDate: string | null
  weeklyNet: number | null; weeklyGross: number | null; monthlyGallons: number | null; monthlyBasis: 'normals' | 'forecast' | null
  confidence: 'high' | 'medium' | 'low'; assumptions: Msg[]
  rain48: number; rainLast48: number
}

/** What still has to be confirmed before a run time is final. */
export function missingConfirmations(f: Field): Msg[] {
  const c = f.irrigation.confirmed, out: Msg[] = []
  if (!f.irrigation.stations.length) return [m('Add irrigation stations')]
  if (!c.pressure || !f.irrigation.psi) out.push(m('Operating pressure at the heads'))
  if (!c.flow || !f.irrigation.gpmAvailable) out.push(m('Available flow (GPM)'))
  if (!c.arcs) out.push(m('Sprinkler arcs'))
  if (!c.pr) out.push(m('Precipitation rate (catch-can test or chart)'))
  return out
}

/** Gross-up for losses: a catch-can test already includes them, so then only uniformity is applied. Never both. */
export function grossFactor(calc: StationCalc | null, f: Field) {
  if (calc?.prBasis === 'catchcan') return calc.du != null ? runtimeMultiplier(calc.du) : 1
  return 1 / (f.irrigation.efficiency || DEFAULT_EFFICIENCY)
}

export function planRuns(f: Field, net: number, opts: { split?: number } = {}): { runs: StationRun[]; totalMinutes: number | null; gross: number } {
  const { intake, asa } = soilStore(f)
  const runs = f.irrigation.stations.map((st): StationRun => {
    const calc = calcStation(st, f.irrigation, f)
    const gross = net * grossFactor(calc, f)
    if (!calc.pr) return { calc, plan: null, gallons: null, gross }
    const mins = runtimeMin(gross, calc.pr)
    let plan: CyclePlan
    if (opts.split) { const per = Math.max(1, Math.round(mins / opts.split)); plan = { minutes: per * opts.split, cycles: opts.split, perCycle: per, soak: 0 } }
    else plan = cycleSoak(Math.max(1, Math.round(mins)), calc.pr, intake, asa)
    return { calc, plan, gallons: calc.gpm ? calc.gpm * plan.minutes : null, gross }
  })
  const ok = runs.length > 0 && runs.every((r) => r.plan)
  return { runs, totalMinutes: ok ? sum(runs.map((r) => r.plan!.minutes)) : null, gross: runs.length ? sum(runs.map((r) => r.gross)) / runs.length : net / (f.irrigation.efficiency || DEFAULT_EFFICIENCY) }
}

export function recommend(f: Field, wx: Weather | null, logs: FieldLogs, today: string): Recommendation {
  const reasons: Msg[] = [], assumptions: Msg[] = []
  const missing = missingConfirmations(f)
  const est = establishment(f, wx, logs, today)
  const base: Recommendation = {
    verdict: 'CHECK SOIL MOISTURE', why: m('No weather data is available for this field, so TurfIQ cannot judge water use. Check the soil by hand.'), reasons, waters: false, net: 0, gross: 0, gallons: 0,
    runs: planRuns(f, 0).runs, totalMinutes: null, final: false, missing, program: null, balance: null, est, stage: null, kc: kcFor(f, today), etc: null, etoToday: null,
    intervalDays: null, nextDate: null, weeklyNet: null, weeklyGross: null, monthlyGallons: null, monthlyBasis: null, confidence: 'low', assumptions, rain48: 0, rainLast48: 0,
  }
  const day = wx?.daily.find((d) => d.date === today)
  if (!wx || !day) return base

  const future = wx.daily.filter((d) => d.date >= today)
  const eto = day.eto
  const kc = kcFor(f, today, day.soil)
  const bal = waterBalance(f, wx, logs)
  const etc = eto == null ? null : turfET(eto, kc)
  const rain48 = sum(future.slice(0, 2).map(forecastCredit))
  const rainLast48 = sum(wx.daily.filter((d) => d.date < today).slice(-2).map((d) => d.precip ?? 0))
  const seedStage = est && est.stage < 6 ? est.stage : null
  const eff = f.irrigation.efficiency

  if (f.irrigation.stations.some((s) => s.measuredPR)) assumptions.push(m('Precipitation rate from your catch-can test.'))
  if (f.irrigation.stations.some((s) => !s.measuredPR)) assumptions.push(eff ? m('Irrigation efficiency {e}, entered by you.', { e: q(eff * 100, 'pct') }) : m('Irrigation efficiency assumed at {e}. Run a catch-can test to replace this.', { e: q(DEFAULT_EFFICIENCY * 100, 'pct') }))
  if (!f.rootDepth) assumptions.push(m('Root depth of {d} assumed for this grass.', { d: q(soilStore(f).root, 'in', 0) }))
  if (bal.anchor === 'none') assumptions.push(m('Starting soil moisture is unknown, so the balance started half depleted.'))
  if (f.assumptions.includes('soil')) assumptions.push(m('Soil type ({s}) has not been confirmed.', { s: m(SOILS[f.soil].name) }))
  assumptions.push(m('80% of rain is assumed to soak in, up to what the root zone can hold.'))
  const confidence: Recommendation['confidence'] = bal.anchor === 'reading' && !missing.length ? 'high' : bal.anchored && missing.length <= 1 ? 'medium' : 'low'

  // week and month
  const week = future.slice(0, 7).filter((d) => d.eto != null)
  const weekEt = week.length ? sum(week.map((d) => turfET(d.eto!, kcFor(f, d.date, d.soil)))) * (7 / week.length) : null
  const weekRain = sum(future.slice(0, 7).map(forecastCredit))
  const weeklyNet = weekEt == null ? null : Math.max(0, weekEt - weekRain)
  const { raw, taw } = soilStore(f)
  const avgEt = weekEt == null ? null : weekEt / 7
  const intervalDays = avgEt && avgEt > 0.005 ? Math.max(1, Math.floor(raw / avgEt)) : null
  const gf = planRuns(f, 1).gross
  let monthlyGallons: number | null = null, monthlyBasis: Recommendation['monthlyBasis'] = null
  if (inCentralValley(f.lat, f.lon)) { monthlyGallons = gallonsFor(ZONE12_ETO[month(today)] * kc * gf, f.sqft); monthlyBasis = 'normals' }
  else if (avgEt != null) { monthlyGallons = gallonsFor(avgEt * 30 * gf, f.sqft); monthlyBasis = 'forecast' }

  const r: Recommendation = { ...base, balance: bal, kc, etc, etoToday: eto, rain48, rainLast48, weeklyNet, weeklyGross: weeklyNet == null ? null : weeklyNet * gf, intervalDays, monthlyGallons, monthlyBasis, confidence }
  const windowEnd = f.irrigation.windowEnd || '06:00'
  const setWater = (net: number, stage?: StagePlan) => {
    const p = planRuns(f, net, stage ? { split: stage.cyclesPerDay } : {})
    r.net = net; r.gross = p.gross; r.gallons = p.runs.length && p.runs.every((x) => x.gallons != null) ? sum(p.runs.map((x) => x.gallons!)) : gallonsFor(p.gross, f.sqft); r.runs = p.runs; r.totalMinutes = p.totalMinutes; r.waters = true
    r.final = missing.length === 0 && p.totalMinutes != null
    if (p.totalMinutes == null) return
    const rows = p.runs.map((x) => ({ station: x.calc.station.name, minutes: x.plan!.perCycle }))
    if (stage) r.program = { name: 'A', rows, starts: stage.starts, everyDays: stage.everyDays, days: stage.everyDays === 1 ? 'daily' : 'interval' }
    else {
      const cycles = Math.max(...p.runs.map((x) => x.plan!.cycles)), soak = Math.max(...p.runs.map((x) => x.plan!.soak))
      const even = p.runs.map((x) => ({ station: x.calc.station.name, minutes: Math.max(1, Math.round(x.plan!.minutes / cycles)) }))
      r.program = buildProgram('A', even, cycles, soak, intervalDays ?? 1, windowEnd, 'interval')
    }
  }
  const setIdle = (verdict: Verdict, why: Msg) => { r.verdict = verdict; r.why = why; r.waters = false }

  if (eto == null) { r.why = m('Today’s evapotranspiration is missing from the forecast. Check the soil by hand before watering.'); return r }
  const standing = recentObs(logs, today, ['standing'], 2)
  const frost = day.tmin != null && day.tmin <= 32
  const plannedNet = seedStage ? 0 : bal.depletion
  // what the plan would be if the user decides to water anyway
  if (seedStage) { r.stage = stagePlan(f, seedStage, eto, day.wind ?? 0, logs, today, day.sunrise?.slice(11, 16), day.sunset?.slice(11, 16)); r.intervalDays = r.stage.everyDays; setWater(r.stage.netPerDay, r.stage) }
  else setWater(Math.max(plannedNet, 0.01))

  if (standing) { setIdle('SKIP WATERING', m('Standing water was reported on {d}. Leave irrigation off until puddles are gone and the soil is firm.', { d: q(standing.date, 'date') })); return r }

  /* ---- seedbed logic ---- */
  if (seedStage && r.stage) {
    const need = r.stage.netPerDay
    const todayRain = forecastCredit(day), prior = effectiveRain(wx.daily.filter((d) => d.date < today).at(-1)?.precip)
    const have = todayRain + Math.min(prior, 0.5 * SOILS[f.soil].awc)
    reasons.push(m('Seedbed loses about {e} today to evaporation.', { e: q(need / r.stage.everyDays, 'in', 2) }))
    if (have > 0) reasons.push(m('Useful rain from yesterday and today: {r}.', { r: q(have, 'in', 2) }))
    reasons.push(...r.stage.notes)
    const last = logs.irrigation.filter((l) => l.kind === 'applied' && l.date < today).sort((a, b) => b.date.localeCompare(a.date))[0]
    if (seedStage >= 4 && last && diffDays(last.date, today) < r.stage.everyDays) {
      r.nextDate = addDays(last.date, r.stage.everyDays)
      setIdle('SKIP WATERING', m('Last watered {d}. This stage waters every {n} days so roots reach deeper. Next watering {next}.', { d: q(last.date, 'date'), n: r.stage.everyDays, next: q(r.nextDate, 'date') })); return r
    }
    if (have >= need) { setIdle('RAIN DELAY', m('Rain covers what the seedbed needs today. Recheck the surface tomorrow morning.')); return r }
    if (frost) reasons.push(m('Low of {t}. Wait until the surface is above freezing before any cycle.', { t: q(day.tmin!, 'F') }))
    if (f.paused) { r.verdict = 'RESUME IRRIGATION'; r.why = m('Irrigation has been off since {d} and the seedbed needs moisture again.', { d: q(f.paused.since, 'date') }); return r }
    const muddy = recentObs(logs, today, ['muddy'], 3)
    if (muddy || have > need * 0.25) {
      if (!muddy) setWater(need - have, { ...r.stage, netPerDay: need - have, cyclesPerDay: Math.max(1, Math.ceil(r.stage.cyclesPerDay * (1 - have / need))), starts: r.stage.starts.slice(-Math.max(1, Math.ceil(r.stage.cyclesPerDay * (1 - have / need)))) })
      r.verdict = 'REDUCE WATERING'; r.why = muddy ? m('Ground is muddy. Use half the normal water and keep the surface just damp.') : m('Rain supplies part of today’s need. Shorten the cycles and keep the surface damp.'); return r
    }
    r.verdict = 'WATER TODAY'
    r.why = seedStage <= 2 ? m('Seed must stay damp to germinate. Short cycles today: {n}. Stop if water puddles.', { n: r.stage.cyclesPerDay }) : m('Young plants still have shallow roots. Water lightly, then let the surface dry.')
    return r
  }

  /* ---- established turf ---- */
  const dormant = isDormant(f, today, day.soil)
  const proj = bal.depletion + (etc ?? 0)
  reasons.push(m('Turf used about {e} per day this week.', { e: q(avgEt ?? 0, 'in', 2) }))
  reasons.push(m('The root zone is down {d} of the {t} it can hold.', { d: q(bal.depletion, 'in', 2), t: q(taw, 'in', 2) }))
  if (rainLast48 >= 0.05) reasons.push(m('Rain in the last two days: {r}.', { r: q(rainLast48, 'in', 2) }))
  if (rain48 > 0) reasons.push(m('Useful rain expected in the next 48 hours: {r}.', { r: q(rain48, 'in', 2) }))
  if (dormant) reasons.push(m('The grass is dormant, so it uses very little water.'))
  const daysOut = avgEt ? Math.max(1, Math.ceil((raw - bal.depletion) / avgEt)) : null
  r.nextDate = daysOut != null ? addDays(today, clamp(daysOut, 1, 60)) : null

  if (frost && proj >= raw * 0.5) { setIdle('SKIP WATERING', m('Low of {t} tonight. Water on turf or walks could freeze. Wait for a milder morning.', { t: q(day.tmin!, 'F') })); return r }
  if (proj < raw) {
    if (f.paused) reasons.push(m('Irrigation is marked off. It can stay off for now.'))
    if (rainLast48 >= bal.depletion && rainLast48 >= 0.1) { setIdle('RAIN DELAY', m('Recent rain refilled the root zone. Next watering is likely around {d}.', { d: q(r.nextDate ?? today, 'date') })); return r }
    setIdle('SKIP WATERING', m('Soil still holds enough water. Next watering is likely around {d}.', { d: q(r.nextDate ?? today, 'date') })); return r
  }
  if (rain48 >= bal.depletion * 0.9) { setIdle('RAIN DELAY', m('Expected rain should refill the root zone. Hold off and recheck after it passes.')); return r }
  if (!bal.anchored) { r.verdict = 'CHECK SOIL MOISTURE'; r.waters = true; r.why = m('The estimate says turf is due for water, but there is no recent soil reading, watering record or soaking rain to confirm it. Probe first. If the top {d} is dry, run the times below.', { d: q(3, 'in', 0) }); return r }
  if (rain48 > bal.depletion * 0.2) { setWater(bal.depletion - rain48); r.verdict = 'REDUCE WATERING'; r.why = m('Some rain is on the way. Apply {n} instead of a full refill.', { n: q(r.net, 'in', 2) }); return r }
  if (f.paused) { r.verdict = 'RESUME IRRIGATION'; r.why = m('Irrigation has been off since {d} and the root zone is now half used.', { d: q(f.paused.since, 'date') }); return r }
  r.verdict = 'WATER TODAY'; r.why = m('About half of the available soil water is used. Refill the root zone with one deep watering.')
  return r
}

export const minutesFor = (r: Recommendation) => (r.waters ? r.totalMinutes : 0)
export const totalRunLabel = (r: Recommendation) => round(r.totalMinutes ?? 0)
export { toMin }

/** Estimated 0-100 score. Every part is listed so the user can see where points were lost. */
export function healthScore(f: Field, wx: Weather | null, logs: FieldLogs, today: string, rec: Recommendation) {
  const parts: { label: Msg; pts: number; max: number; known: boolean }[] = []
  const a = [...logs.assessments].sort((x, y) => y.date.localeCompare(x.date))[0]
  const recent = a && diffDays(a.date, today) <= 45
  parts.push({ label: m('Your last field rating'), max: 40, known: !!recent, pts: recent ? ((a.density + a.color + a.coverage + a.weeds) / 20) * 40 : 0 })
  const b = rec.balance
  parts.push({ label: m('Soil moisture'), max: 25, known: !!b, pts: b ? (rec.reasons && recentObs(logs, today, ['standing', 'muddy'], 3) ? 10 : b.depletion <= b.raw ? 25 : clamp(25 * (1 - (b.depletion - b.raw) / (b.taw - b.raw || 1)), 0, 25)) : 0 })
  const n = sum(logs.fert.filter((x) => diffDays(x.date, today) <= 365 && x.date <= today).map((x) => x.n)) // lb/1000
  const target = f.annualN ?? 4
  parts.push({ label: m('Nitrogen in the last 12 months'), max: 20, known: logs.fert.length > 0, pts: logs.fert.length ? 20 * clamp(1 - Math.max(0, Math.abs(n - target) / target - 0.15), 0, 1) : 0 })
  const d = wx?.daily.find((x) => x.date === today)
  parts.push({ label: m('Heat and cold stress'), max: 15, known: d?.tmax != null, pts: d?.tmax != null ? (d.tmax >= 100 ? 5 : d.tmax >= 92 ? 10 : (d.tmin ?? 50) <= 28 ? 10 : 15) : 0 })
  const known = parts.filter((p) => p.known), max = sum(known.map((p) => p.max))
  return { score: max >= 25 ? Math.round((sum(known.map((p) => p.pts)) / max) * 100) : null, parts, complete: known.length === parts.length }
}
