import { addDays, diffDays, round, sum } from './dates'
import { fertAdvice } from './fert'
import { annualPlan, mowInterval } from './calendar'
import { SPECIES } from '../data/species'
import { m, q, type Msg } from './msg'
import type { Recommendation } from './recommend'
import type { Field, FieldLogs, Weather } from './types'
import { activeSpecies, recentObs } from './water'

export const ALERT_KINDS = ['rain', 'shutoff', 'restart', 'wet', 'highET', 'frost', 'heat', 'germination', 'fertilizer', 'mowing', 'disease', 'usage', 'maintenance'] as const
export type AlertKind = (typeof ALERT_KINDS)[number]
export const ALERT_LABEL: Record<AlertKind, string> = {
  rain: 'Upcoming rain', shutoff: 'Recommended irrigation shutdown', restart: 'Irrigation restart', wet: 'Excessive soil moisture', highET: 'High evaporation', frost: 'Frost risk', heat: 'Heat stress',
  germination: 'Germination milestones', fertilizer: 'Fertilizer application windows', mowing: 'Mowing reminders', disease: 'Disease risk', usage: 'Water usage abnormalities', maintenance: 'Maintenance tasks',
}
export interface Alert { id: string; kind: AlertKind; level: 'critical' | 'warn' | 'info'; fieldId: string; field: string; msg: Msg }

export function fieldAlerts(f: Field, wx: Weather | null, logs: FieldLogs, rec: Recommendation, today: string): Alert[] {
  const out: Alert[] = []
  const add = (kind: AlertKind, level: Alert['level'], msg: Msg, tag = '') => out.push({ id: `${f.id}:${kind}${tag}:${today}`, kind, level, fieldId: f.id, field: f.name, msg })
  if (wx) {
    const next = wx.daily.filter((d) => d.date >= today)
    const rain = sum(next.slice(0, 3).map((d) => ((d.prob ?? 0) >= 50 ? d.precip ?? 0 : 0)))
    if (rain >= 0.1) add('rain', rain >= 1 ? 'warn' : 'info', m('{r} of rain is likely in the next 3 days.', { r: q(rain, 'in', 2) }))
    const cold = next.slice(0, 2).find((d) => (d.tmin ?? 99) <= 34)
    if (cold) add('frost', cold.tmin! <= 28 ? 'critical' : 'warn', m('Low of {t} on {d}. Keep traffic off frosted turf and delay irrigation.', { t: q(cold.tmin!, 'F'), d: q(cold.date, 'date') }))
    const hot = next.slice(0, 5).filter((d) => (d.tmax ?? 0) >= 100)
    if (hot.length >= 3) add('heat', 'critical', m('Heat wave: {n} of the next 5 days reach {t} or more.', { n: hot.length, t: q(100, 'F') }))
    else if (hot.length || (next[0]?.tmax ?? 0) >= 95) add('heat', 'warn', m('High of {t}. Raise mowing height, avoid traffic at midday and check for wilt.', { t: q(Math.max(...next.slice(0, 5).map((d) => d.tmax ?? 0)), 'F') }))
    if ((next[0]?.eto ?? 0) >= 0.28) add('highET', 'warn', m('Evaporation is high today at {e}.', { e: q(next[0].eto!, 'in', 2) }))
    const warmNights = wx.daily.filter((d) => d.date < today).slice(-3).concat(next.slice(0, 2)).filter((d) => (d.tmin ?? 0) >= 68).length
    const humid = wx.hourly.filter((h) => h.time.slice(0, 10) === today && (h.rh ?? 0) >= 90).length
    if (warmNights >= 3 && humid >= 6) add('disease', 'warn', m('Warm nights and long wet-leaf periods favor fungal disease. Water only before dawn.'))
    wx.alerts.forEach((a, i) => add('rain', /extreme|severe/i.test(a.severity) ? 'critical' : 'warn', m('National Weather Service: {x}', { x: a.headline || a.event }), 'nws' + i))
  }
  if (recentObs(logs, today, ['fungus'], 7)) add('disease', 'warn', m('Fungal growth was reported in the last week. Inspect again and keep leaves dry overnight.'), 'obs')
  if (recentObs(logs, today, ['standing', 'muddy'], 3)) add('wet', 'warn', m('Wet ground reported. Keep irrigation and equipment off until it firms up.'))
  if ((rec.verdict === 'RAIN DELAY' || rec.verdict === 'SKIP WATERING') && !f.paused && f.irrigation.stations.length) add('shutoff', 'info', m('Irrigation is not needed today. Consider turning this clock off.'))
  if (rec.verdict === 'RESUME IRRIGATION') add('restart', 'warn', m('Time to turn irrigation back on.'))
  const e = rec.est
  if (e) {
    if (!e.observed && e.window && today >= e.window.from && today <= addDays(e.window.to, 3)) add('germination', 'info', m('Estimated germination window is open. Look for first sprouts and report what you see.'))
    if (e.observed === 'sprouts' && e.observedDate && diffDays(e.observedDate, today) <= 1) add('germination', 'info', m('First sprouts reported. Watering shifts to the seedling stage.'))
    if (e.stage === 5) add('germination', 'info', m('Seedlings are near first mowing height.'), 'mow')
  }
  const fa = fertAdvice(f, wx, logs, today, e)
  if (fa.go === 'go' && fa.program !== 'seed') add('fertilizer', 'info', m('Fertilizer window is open: {n} lb N per 1,000 sq ft.', { n: fa.targetN }))
  // mowing
  const lastMow = [...logs.tasks.filter((t) => t.type === 'mowing' && t.done).map((t) => t.done!), ...logs.observations.filter((o) => o.kind === 'mowed').map((o) => o.date)].sort().at(-1)
  if (wx && lastMow && (!e || e.stage >= 5)) {
    const past = wx.daily.filter((d) => d.date < today).slice(-7), t = past.length ? sum(past.map((d) => ((d.tmax ?? 0) + (d.tmin ?? 0)) / 2)) / past.length : null
    const every = mowInterval(SPECIES[activeSpecies(f, today)].season === 'warm', t)
    if (every && diffDays(lastMow, today) >= every) add('mowing', 'info', m('Last mowed {n} days ago. At this growth rate, mow about every {e} days.', { n: diffDays(lastMow, today), e: every }))
  }
  // water use: this week against the previous four
  const applied = logs.irrigation.filter((l) => l.kind === 'applied')
  const wk = (a: number, b: number) => sum(applied.filter((l) => { const x = diffDays(l.date, today); return x >= a && x < b }).map((l) => l.gallons))
  const now = wk(0, 7), base = wk(7, 35) / 4
  if (base > 0 && now > base * 1.6) add('usage', 'warn', m('Water use this week is {p} above the 4-week average. Check for leaks or a stuck valve.', { p: q(round((now / base - 1) * 100), 'pct') }))
  const gal = applied.filter((l) => l.date === today || l.date === addDays(today, -1)).map((l) => l.gallons)
  if (rec.gallons && gal.some((g) => g > rec.gallons * 2 && g > 0.6 * f.sqft)) add('usage', 'warn', m('A recent watering was more than double the recommended amount.'), 'big')
  const done = new Set(logs.tasks.filter((t) => t.done).map((t) => t.id))
  const due = [...annualPlan(f, today), ...logs.tasks.filter((t) => t.custom)].filter((t) => !done.has(t.id) && !('done' in t && t.done) && diffDays(today, t.date) <= 7)
  for (const t of due.slice(0, 3)) add('maintenance', 'info', m('{x} is due {d}.', { x: t.title, d: q(t.date, 'date') }), t.id)
  const order = { critical: 0, warn: 1, info: 2 }
  return out.sort((a, b) => order[a.level] - order[b.level])
}

/** Which field needs someone first. Higher is more urgent; every point has a stated reason. */
export function urgency(alerts: Alert[], rec: Recommendation) {
  let s = 0; const why: Msg[] = []
  for (const a of alerts) { const p = a.level === 'critical' ? 40 : a.level === 'warn' ? 20 : 2; s += p; if (p >= 20) why.push(a.msg) }
  if (rec.est && rec.est.stage <= 3) { s += 30; why.push(m('New seed needs a daily check.')) }
  if (rec.verdict === 'WATER TODAY' || rec.verdict === 'RESUME IRRIGATION') { s += 15; why.push(rec.why) }
  if (rec.verdict === 'CHECK SOIL MOISTURE') { s += 12; why.push(rec.why) }
  return { score: s, why }
}
