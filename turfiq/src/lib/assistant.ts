import { SPECIES } from '../data/species'
import { SOILS } from '../engine/soils'
import type { Product } from '../data/products'
import { absencePlan } from '../engine/absence'
import { mowInterval } from '../engine/calendar'
import { addDays, sum } from '../engine/dates'
import { stageAdvice, STAGE_NAMES } from '../engine/establish'
import { fertAdvice, fertCalc } from '../engine/fert'
import { m, q, type Msg } from '../engine/msg'
import { render } from '../engine/plain'
import { bermudaOverseedPlan } from '../engine/seed'
import { activeSpecies } from '../engine/water'
import type { FieldView } from './store'

export interface Answer { field: string | null; lines: Msg[]; basis: Msg[] }
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, diez: 10 }
const ALIAS: [RegExp, RegExp][] = [[/futbol americano|football/, /football/], [/soccer|futbol/, /soccer/], [/beisbol|baseball/, /baseball/], [/softbol|softball/, /softball/], [/martillo|hammer/, /hammer/]]
export function matchField(text: string, views: FieldView[], active: FieldView | null) {
  const s = norm(text)
  const named = views.filter((v) => s.includes(norm(v.field.name)) || s.includes(norm(v.field.name).replace(/ (field|lawn)$/, ''))).sort((a, b) => b.field.name.length - a.field.name.length)[0]
  if (named) return named
  for (const [say, name] of ALIAS) if (say.test(s)) { const v = views.find((x) => name.test(norm(x.field.name))); if (v) return v }
  return active
}
const water = (v: FieldView): Msg[] => {
  const r = v.rec, out = [m('{v}. {why}', { v: m(r.verdict), why: r.why })]
  if (r.waters && r.totalMinutes) { out.push(m('Total run time: {n} minutes across {s} stations, about {g}.', { n: r.totalMinutes, s: r.runs.length, g: q(r.gallons, 'gal') })) }
  if (!r.final && r.waters) out.push(m('These times are provisional until you confirm: {x}.', { x: r.missing.length ? r.missing.map((x) => x.t).join(', ') : '--' }))
  return out
}
/** Answers from the app's own calculations. Works offline and never guesses at data it does not have. */
export function localAnswer(text: string, views: FieldView[], active: FieldView | null, products: Product[]): Answer {
  const s = norm(text), v = matchField(text, views, active)
  if (!v) return { field: null, lines: [m('Add a field first, then I can answer using its details.')], basis: [] }
  const { field: f, rec, est, wx, logs, today } = v
  const lines: Msg[] = [], basis: Msg[] = [m('Field profile'), m('Your logs')]
  if (wx) basis.push(m('Weather: {x}', { x: wx.sources.join(', ') })); else lines.push(m('Weather has not loaded, so this answer leaves it out.'))
  const has = (r: RegExp) => r.test(s)
  const word = s.match(/\b(\d+|one|two|three|four|five|six|seven|ten|uno|dos|tres|cuatro|cinco|seis|siete|diez)\s*(?:-\s*)?(?:day|dia)/), days = word ? Number(word[1]) || NUM[word[1]] : null

  if (has(/which field|what field|needs attention|first priority|que (campo|cancha)|cual (campo|cancha)|atencion/)) {
    const rank = [...views].sort((a, b) => b.urgency.score - a.urgency.score)
    lines.push(m('Start with {f}.', { f: rank[0].field.name }), ...rank[0].urgency.why.slice(0, 3))
    if (rank[1]) lines.push(m('Then {f}.', { f: rank[1].field.name }), ...rank[1].urgency.why.slice(0, 1))
    return { field: null, lines, basis }
  }
  const st = s.match(/(?:station|zone|estacion|zona)\s*(?:number|numero|no\.?|#)?\s*(\d+|one|two|three|four|five|six|seven|uno|dos|tres|cuatro|cinco|seis|siete)/)
  if (st && has(/minute|minuto|how long|run|cuanto/)) {
    const n = Number(st[1]) || NUM[st[1]], run = rec.runs[n - 1]
    if (!run) lines.push(m('{f} has {n} stations on file. Add the station under Irrigation.', { f: f.name, n: rec.runs.length }))
    else if (!run.plan) lines.push(m('I need a flow figure or catch-can result for that station before I can give minutes.'))
    else {
      lines.push(rec.waters ? m('{s}: {n} minutes in {c} cycle(s) of {p} minutes.', { s: run.calc.station.name, n: run.plan.minutes, c: run.plan.cycles, p: run.plan.perCycle }) : m('Zero today. {why}', { why: rec.why }))
      if (!rec.waters) lines.push(m('If you had to water now, it would be about {n} minutes.', { n: run.plan.minutes }))
      lines.push(m('Based on a precipitation rate of {p}.', { p: q(run.calc.pr!, 'inhr', 2) }))
      if (!rec.final) lines.push(m('Provisional. Confirm pressure, flow, arcs and precipitation rate to finalize it.'))
      run.calc.problems.filter((p) => p.level !== 'info').slice(0, 2).forEach((p) => lines.push(p.msg))
    }
  } else if (days && has(/turn off|shut|off|without water|survive|away|sin agua|apag|sobreviv|cerr/)) {
    const p = absencePlan(f, wx, logs, est, addDays(today, 0), addDays(today, days - 1), today)
    if (!p) lines.push(m('I need weather data to judge that.'))
    else {
      const seed = est && est.stage <= 3
      lines.push(!p.dryDate ? (seed ? m('Most likely yes. Moisture stays in a safe range for the days the forecast covers.') : m('Yes. The soil holds enough water for that long.')) : m('Risky. With the water off, it dries out around {d}.', { d: q(p.dryDate, 'date') }), p.headline, ...p.reasons)
    }
  } else if (has(/yellow|pale|amarill|palid/)) {
    const t = f.soilTest
    if (rec.runs.length && v.logs.observations.some((o) => ['standing', 'muddy'].includes(o.kind) && o.date >= addDays(today, -10))) lines.push(m('Wet soil is a likely cause here, because standing water or mud was reported recently. Roots short of air turn turf yellow.'))
    const soil = wx?.daily.find((d) => d.date === today)?.soil
    if (SPECIES[f.species].season === 'warm' && soil != null && soil < 60) lines.push(m('Soil is only {t}. Bermudagrass and other warm-season grasses lose color and go dormant in cool soil. That is normal.', { t: q(soil, 'F') }))
    if (t.ph != null && t.ph > 7.5) lines.push(m('Your soil pH of {x} can lock up iron. Look for yellow new leaves with green veins, and try chelated iron on a test strip.', { x: t.ph }))
    const n = sum(logs.fert.filter((x) => x.date >= addDays(today, -365)).map((x) => x.n))
    lines.push(logs.fert.length ? m('You have logged {n} lb N per 1,000 sq ft in 12 months against a target of {t}.', { n: n.toFixed(1), t: f.annualN ?? 4 }) : m('No fertilizer is logged, so low nitrogen is possible. It yellows the oldest leaves first.'))
    if (t.ph == null) lines.push(m('A soil test would separate iron, nitrogen and pH problems.'))
    lines.push(m('This is a list of possible causes, not a diagnosis. Use Turf Check with a photo to narrow it down.'))
  } else if (has(/bag|bolsa|saco|costal/)) {
    const g = s.match(/(\d{1,2})\s*-\s*(\d{1,2})\s*-\s*(\d{1,2})/), p = g ? products.find((x) => x.n === +g[1] && x.p === +g[2] && x.k === +g[3]) ?? { ...products[0], id: g[0], name: g[0].replace(/\s/g, ''), n: +g[1], p: +g[2], k: +g[3], bagLb: 50, price: undefined } : null
    const a = fertAdvice(f, wx, logs, today, est), rate = a.targetN || 0.75
    if (!p) lines.push(m('Tell me the N-P-K on the bag, for example 21-7-14.'))
    else {
      const c = fertCalc(p, rate, f.sqft)
      if (c) lines.push(m('{b} bags of {p} ({w} lb each) for {f}.', { b: c.bags, p: p.name, w: p.bagLb, f: f.name }), m('That is {t} of product at {r} lb N per 1,000 sq ft over {a}.', { t: q(c.total, 'lb', 0), r: rate, a: q(f.sqft, 'sqft') }))
      if (a.go !== 'go') lines.push(a.headline, ...a.reasons.slice(0, 2))
    }
  } else if (has(/germinat|germin|sprout|brot/) || (has(/ryegrass|seed|semilla/) && has(/this week|when will|esta semana|cuando/) && !has(/mow|cort/))) {
    if (!est) lines.push(m('Add a seeding date and species under Overseeding, then I can estimate germination.'))
    else if (est.observed === 'sprouts') lines.push(m('Sprouts were reported on {d}, so it has already germinated.', { d: q(est.observedDate!, 'date') }))
    else {
      const wk = addDays(today, 7), w = est.window
      lines.push(!w ? m('Not that I can predict.') : w.to <= wk ? m('Very likely. The estimated window is {a} to {b}.', { a: q(w.from, 'date'), b: q(w.to, 'date') }) : w.from <= wk ? m('First sprouts are possible this week. The estimated window is {a} to {b}.', { a: q(w.from, 'date'), b: q(w.to, 'date') }) : m('Not this week. The estimated window is {a} to {b}.', { a: q(w.from, 'date'), b: q(w.to, 'date') }), ...est.warnings, m('This is an estimate from soil temperature. Report what you see to correct it.'))
    }
  } else if (has(/mow|cort|podar|segar/)) {
    if (est && est.stage < 6) { lines.push(stageAdvice(f, est.stage).mow, m('Current stage: {s}.', { s: m(STAGE_NAMES[est.stage - 1]) })); if (est.established && est.stage < 5) lines.push(m('Expected to be established around {d}.', { d: q(est.established, 'date') })) }
    else { const sp = SPECIES[activeSpecies(f, today)], pd = (wx?.daily ?? []).filter((d) => d.date < today && d.tmax != null).slice(-7), e = mowInterval(sp.season === 'warm', pd.length ? sum(pd.map((d) => (d.tmax! + (d.tmin ?? d.tmax!)) / 2)) / pd.length : null); lines.push(e ? m('Mow about every {n} days at {a} to {b}, on dry ground.', { n: e, a: q(sp.mow[0], 'in', 1), b: q(sp.mow[1], 'in', 1) }) : m('Growth is close to stopped, so mow only if it looks uneven.')) }
  } else if (has(/overseed|resembr|good day to seed|sembrar/)) {
    const soil = wx?.daily.find((d) => d.date === today)?.soil ?? null, p = bermudaOverseedPlan(today, soil, f.lat)
    if (SPECIES[f.species].season === 'warm') lines.push(p.headline, ...p.why); else lines.push(m('Mid-September through October is best. Mid-February through March is second best.'))
    const rain = sum((wx?.daily ?? []).filter((d) => d.date >= today).slice(0, 3).map((d) => ((d.prob ?? 0) >= 50 ? d.precip ?? 0 : 0)))
    if (rain >= 0.5) lines.push(m('{r} of rain is likely in 3 days, which could wash seed away.', { r: q(rain, 'in', 2) }))
    if ((wx?.daily.find((d) => d.date === today)?.wind ?? 0) > 12) lines.push(m('It is windy today. Spread seed when wind is under 10 mph.'))
  } else if (has(/colou?r|green|verde/) && has(/growth|improve|mejor|crec|sin/)) {
    lines.push(m('Use iron first. It darkens color within days without pushing growth.'), m('Keep nitrogen light and steady, 0.25 to 0.5 lb per 1,000 sq ft, using slow-release products.'))
    const a = fertAdvice(f, wx, logs, today, est); lines.push(a.headline, ...a.reasons.slice(0, 1))
  } else if (has(/fertili|feed|nitrogen|abon|nitrogeno/)) { const a = fertAdvice(f, wx, logs, today, est); lines.push(a.headline, ...a.reasons, ...a.soilNotes.slice(0, 1)) }
  else if (has(/rain|shut|turn off|lluvia|apag/)) {
    lines.push(rec.verdict === 'RAIN DELAY' || rec.verdict === 'SKIP WATERING' ? m('Yes, leave irrigation off for now.') : m('No, not on current numbers.'), ...water(v))
    if (wx) { const wet = wx.daily.filter((d) => d.date >= today && (d.prob ?? 0) >= 50 && (d.precip ?? 0) >= 0.05).slice(0, 3); lines.push(wet.length ? m('Next likely rain: {d}, {r}.', { d: q(wet[0].date, 'date'), r: q(wet[0].precip!, 'in', 2) }) : m('No significant rain is in the 16-day forecast.')) }
  } else if (has(/water|irrigat|rieg|regar|agua/)) lines.push(...water(v), ...rec.reasons.slice(0, 2))
  else lines.push(m('I can answer questions about watering, run times, rain, germination, fertilizer, mowing, overseeding, yellow turf and which field comes first. Here is {f} today:', { f: f.name }), ...water(v))
  return { field: f.name, lines, basis }
}

/** Compact facts sent to the cloud assistant. Only field data is included, never account details. */
export function aiContext(views: FieldView[], active: FieldView | null, products: Product[]) {
  const R = (x: Msg) => render(x, 'en', 'us')
  return {
    today: active?.today, activeField: active?.field.name,
    fields: views.map((v) => {
      const { field: f, rec, est, wx, logs } = v
      return {
        name: f.name, use: f.use, sqft: f.sqft, location: f.locationName, grass: SPECIES[f.species].name, overseededWith: f.overseed ? SPECIES[f.overseed].name : null, soil: SOILS[f.soil].name, drainage: f.drainage, compaction: f.compaction, slopePct: f.slopePct, traffic: f.traffic, soilTest: f.soilTest, unconfirmedAssumptions: f.assumptions, notes: f.notes,
        irrigation: { psi: f.irrigation.psi ?? null, gpmAvailable: f.irrigation.gpmAvailable ?? null, notConfirmedYet: rec.missing.map(R), stations: rec.runs.map((x) => ({ name: x.calc.station.name, precipInPerHr: x.calc.pr && +x.calc.pr.toFixed(2), gpm: x.calc.gpm && +x.calc.gpm.toFixed(1), minutesIfWatering: x.plan?.minutes ?? null, cycles: x.plan?.cycles ?? null, problems: x.calc.problems.map((p) => R(p.msg)) })) },
        todayRecommendation: { verdict: rec.verdict, why: R(rec.why), reasons: rec.reasons.map(R), runTimesAreFinal: rec.final, confidence: rec.confidence, gallons: Math.round(rec.gallons), nextWatering: rec.nextDate },
        soilMoisturePctOfAvailable: rec.balance && Math.round(rec.balance.pct), moistureIsEstimate: rec.balance?.anchor !== 'reading',
        establishment: est && { stage: STAGE_NAMES[est.stage - 1], daysSinceSeeding: est.dayNo, estimatedProgressPct: Math.round(est.estPct), observed: est.observed, estimatedWindow: est.window, warnings: est.warnings.map(R) },
        fertilizer: (() => { const a = fertAdvice(f, wx, logs, v.today, est); return { advice: R(a.headline), reasons: a.reasons.map(R), lbNPer1000Last12Months: a.ytd.n, annualTarget: a.annualTarget } })(),
        weather: wx ? { source: wx.sources, updated: wx.fetchedAt, now: wx.current, next7: wx.daily.filter((d) => d.date >= v.today).slice(0, 7).map(({ date, tmax, tmin, precip, prob, eto, soil }) => ({ date, tmax, tmin, precip, prob, eto, soil: soil && +soil.toFixed(0) })), alerts: wx.alerts.map((a) => a.headline) } : 'unavailable',
        recentLogs: { watering: logs.irrigation.slice(-8), observations: logs.observations.slice(-8), fertilizer: logs.fert.slice(-6), ratings: logs.assessments.slice(-3) }, events: f.events.filter((e) => e.date >= v.today).slice(0, 8), alerts: v.alerts.map((a) => R(a.msg)),
      }
    }),
    products: products.map(({ name, bagLb, price, slowPct, label }) => ({ name, bagLb, price, slowPct, label })),
  }
}
