import { addDays, diffDays, sum } from './dates'
import { seedbedSim, type Establishment } from './establish'
import { m, q, type Msg } from './msg'
import { SOILS } from './soils'
import type { Field, FieldLogs, Weather } from './types'
import { effectiveRain, forecastCredit, kcFor, recentObs, waterBalance } from './water'

export type AbsenceAction = 'off' | 'reduce' | 'alternate' | 'normal' | 'inspect'
export interface AbsenceDay { date: string; known: boolean; rain: number; prob: number | null; et: number; tmin: number | null; storage: number; action: 'off' | 'run' | 'inspect' }
export interface AbsencePlan { action: AbsenceAction; headline: Msg; reasons: Msg[]; days: AbsenceDay[]; dryDate: string | null; resume: string | null; dryRisk: 'low' | 'medium' | 'high'; wetRisk: 'low' | 'medium' | 'high'; inspect: string[]; scale: number; unknownDays: number }

/** Compares "leave it off" with "keep running" over the dates staff are away. */
export function absencePlan(f: Field, wx: Weather | null, logs: FieldLogs, est: Establishment | null, start: string, end: string, today: string): AbsencePlan | null {
  if (!wx || end < start) return null
  const seed = !!est && est.stage <= 3
  const n = diffDays(start, end) + 1
  const bal = waterBalance(f, wx, logs)
  const sim = seedbedSim(f, wx, start, end, SOILS[f.soil].awc)
  const list = Array.from({ length: n }, (_, i) => addDays(start, i))
  let dep = bal.depletion
  for (const d of wx.daily.filter((x) => x.date >= today && x.date < start)) dep = Math.min(bal.taw, Math.max(0, dep + (d.eto ?? 0) * kcFor(f, d.date, d.soil) - forecastCredit(d)))
  const thr = est && est.stage < 6 ? bal.raw * 0.5 : bal.raw
  let dryDate: string | null = null
  const days = list.map((date, i): AbsenceDay => {
    const d = wx.daily.find((x) => x.date === date), known = !!d && d.eto != null
    const et = known ? (seed ? d!.eto! * 0.9 : d!.eto! * kcFor(f, date, d!.soil)) : 0
    if (known) dep = Math.min(bal.taw, Math.max(0, dep + et - forecastCredit(d!)))
    if (!seed && known && dep >= thr && !dryDate) dryDate = date
    const storage = seed ? (sim.days[i].water / sim.store) * 100 : (1 - dep / bal.taw) * 100
    return { date, known, rain: d?.precip ?? 0, prob: d?.prob ?? null, et, tmin: d?.tmin ?? null, storage, action: 'off' }
  })
  if (seed) dryDate = sim.dryDate
  const unknownDays = days.filter((d) => !d.known).length
  const known = days.filter((d) => d.known)
  const rain = sum(known.map((d) => ((d.prob ?? 0) >= 50 ? d.rain : 0))), et = sum(known.map((d) => d.et)), useful = sum(known.map((d) => ((d.prob ?? 0) >= 50 ? effectiveRain(d.rain) : 0)))
  const standing = recentObs(logs, today, ['standing', 'muddy'], 5), freeze = known.some((d) => (d.tmin ?? 50) <= 32)
  const wetScore = (standing ? 2 : 0) + (f.drainage === 'poor' ? 2 : f.drainage === 'fair' ? 1 : 0) + (rain > et * 1.5 && rain > 0.4 ? 2 : rain > et ? 1 : 0)
  const wetRisk = wetScore >= 4 ? 'high' : wetScore >= 2 ? 'medium' : 'low'
  const dryIn = dryDate ? diffDays(start, dryDate) : null
  const dryRisk = dryIn == null ? 'low' : seed ? (dryIn <= 2 ? 'high' : 'medium') : dryIn <= Math.max(2, n * 0.4) ? 'high' : 'medium'
  const reasons: Msg[] = [
    m('Expected rain {r}, expected water use {e} over the forecast days.', { r: q(rain, 'in', 2), e: q(et, 'in', 2) }),
    dryDate ? (seed ? m('With the water off, the seedbed would dry out around {d}.', { d: q(dryDate, 'date') }) : m('With the water off, turf would reach its watering point around {d}.', { d: q(dryDate, 'date') })) : m('With the water off, moisture stays in a safe range for every day the forecast covers.'),
  ]
  if (standing) reasons.push(m('Wet ground was reported on {d}.', { d: q(standing.date, 'date') }))
  if (f.drainage === 'poor') reasons.push(m('This field drains poorly, so too much water is a real risk.'))
  if (freeze) reasons.push(m('Freezing lows are forecast. Avoid early-morning cycles and use a late-morning start.'))
  if (unknownDays) reasons.push(m('{n} days are beyond the forecast. Recheck the plan before then.', { n: unknownDays }))

  let action: AbsenceAction, headline: Msg, scale = 1
  if (dryRisk === 'high' && wetRisk === 'high') { action = 'inspect'; headline = m('Ask someone to inspect on site. Both drying out and flooding are possible.') }
  else if (!dryDate) { action = 'off'; headline = m('Turn irrigation off while staff are away.'); scale = 0 }
  else if (standing && dryIn! > 1) { action = 'off'; scale = 0; headline = m('Turn irrigation off now and have someone check the field by {d}.', { d: q(dryDate, 'date') }) }
  else if (useful > et * 0.35) { action = 'reduce'; scale = Math.max(0.25, Math.round((1 - useful / et) * 20) / 20); headline = m('Reduce run times to about {p} of normal.', { p: q(scale * 100, 'pct') }) }
  else if (seed ? et / Math.max(1, known.length) < 0.06 : dryIn! >= 2) { action = 'alternate'; headline = seed ? m('Water every other day with a light cycle.') : m('Water every other day at normal run times.') }
  else { action = 'normal'; headline = m('Keep the normal schedule running.') }
  const resume = action === 'off' ? dryDate ?? addDays(end, 1) : null
  const inspect: string[] = []
  if (action === 'inspect') inspect.push(start)
  if (dryDate && (action === 'off' || dryRisk === 'high')) inspect.push(dryDate)
  if (seed) for (let i = 2; i < n; i += 3) inspect.push(addDays(start, i))
  const firstUnknown = days.find((d) => !d.known); if (firstUnknown) inspect.push(firstUnknown.date)
  days.forEach((d, i) => {
    const wet = (d.prob ?? 0) >= 50 && effectiveRain(d.rain) >= d.et
    d.action = !d.known ? 'inspect' : action === 'off' || action === 'inspect' ? (inspect.includes(d.date) ? 'inspect' : 'off') : wet ? 'off' : action === 'alternate' ? (i % 2 ? 'run' : 'off') : 'run'
  })
  return { action, headline, reasons, days, dryDate, resume, dryRisk, wetRisk, inspect: [...new Set(inspect)].sort(), scale, unknownDays }
}
