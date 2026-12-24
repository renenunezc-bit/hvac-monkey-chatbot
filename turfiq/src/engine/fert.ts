import { incompatible, type Product } from '../data/products'
import { SPECIES } from '../data/species'
import { addDays, clamp, diffDays, month, sum } from './dates'
import type { Establishment } from './establish'
import { m, q, type Msg } from './msg'
import type { Field, FieldLogs, Weather } from './types'
import { activeSpecies, isDormant, recentObs } from './water'

export interface FertCalc { per1000: number; total: number; bags: number; bagsExact: number; gallons: number | null; n: number; p2o5: number; k2o: number; cost: number | null; nTotal: number; pTotal: number; kTotal: number }
/** Amounts for a target nitrogen rate in lb actual N per 1,000 sq ft. */
export function fertCalc(p: Pick<Product, 'n' | 'p' | 'k' | 'bagLb' | 'price' | 'form' | 'lbPerGal'>, targetN: number, sqft: number): FertCalc | null {
  if (!(p.n > 0) || !(sqft > 0)) return null
  const per1000 = targetN / (p.n / 100), total = (per1000 * sqft) / 1000
  const bagsExact = p.bagLb > 0 ? total / p.bagLb : 0, bags = Math.ceil(bagsExact - 1e-9)
  return {
    per1000, total, bags, bagsExact, gallons: p.form === 'liquid' && p.lbPerGal ? total / p.lbPerGal : null,
    n: targetN, p2o5: per1000 * (p.p / 100), k2o: per1000 * (p.k / 100), cost: p.price != null ? bags * p.price : null,
    nTotal: total * (p.n / 100), pTotal: total * (p.p / 100), kTotal: total * (p.k / 100),
  }
}

export type Program = 'seed' | 'dormant' | 'active' | 'established'
export interface FertAdvice {
  program: Program; programName: Msg; go: 'go' | 'wait' | 'no'; headline: Msg; reasons: Msg[]
  targetN: number; nextDate: string | null; ytd: { n: number; p: number; k: number }; annualTarget: number
  needP: boolean | null; needK: boolean | null; soilNotes: Msg[]
  steps: { when: Msg; what: Msg }[]
}
const COOL_SHARE = [0.05, 0.08, 0.14, 0.14, 0.12, 0.04, 0, 0, 0.13, 0.15, 0.13, 0.02]
const WARM_SHARE = [0, 0, 0.04, 0.12, 0.18, 0.18, 0.18, 0.16, 0.1, 0.04, 0, 0]
export const nShare = (warm: boolean, mo: number, south = false) => (warm ? WARM_SHARE : COOL_SHARE)[south ? (mo + 6) % 12 : mo]

export function fertAdvice(f: Field, wx: Weather | null, logs: FieldLogs, today: string, est: Establishment | null): FertAdvice {
  const sp = SPECIES[activeSpecies(f, today)], warm = sp.season === 'warm'
  const soil = wx?.daily.find((d) => d.date === today)?.soil ?? null
  const dormant = isDormant(f, today, soil)
  const seeding = !!est && est.stage < 6
  const annualTarget = f.annualN ?? (sp.annualN[0] + sp.annualN[1]) / 2
  const year = logs.fert.filter((x) => x.date <= today && diffDays(x.date, today) < 365)
  const ytd = { n: sum(year.map((x) => x.n)), p: sum(year.map((x) => x.p)), k: sum(year.map((x) => x.k)) }
  const last = [...logs.fert].filter((x) => x.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0]
  const mo = month(today), south = (f.lat ?? 37) < 0
  const t = f.soilTest, soilNotes: Msg[] = []
  const needP = t.olsenP == null ? null : t.olsenP < 12
  const needK = t.k == null ? null : t.k < 100
  if (t.olsenP == null) soilNotes.push(m('No soil test on file. Skip phosphorus on established turf until a test shows a need.'))
  else soilNotes.push(needP ? m('Olsen phosphorus is {x} ppm, which is low. A product containing phosphate is justified.', { x: t.olsenP }) : m('Olsen phosphorus is {x} ppm, which is enough. Choose a product with a zero or low middle number.', { x: t.olsenP }))
  if (t.k != null) soilNotes.push(needK ? m('Potassium is {x} ppm, which is low. Choose a product with potash.', { x: t.k }) : m('Potassium is {x} ppm, which is enough.', { x: t.k }))
  if (t.ph != null) { if (t.ph > 7.5) soilNotes.push(m('pH {x} is high and can lock up iron. Pale turf may need chelated iron, not more nitrogen. Ammonium sulfate helps lower pH slowly.', { x: t.ph })); else if (t.ph < 5.8) soilNotes.push(m('pH {x} is low. Ask the lab for a lime rate before adding more ammonium products.', { x: t.ph })); else soilNotes.push(m('pH {x} is in a good range.', { x: t.ph })) }
  if (t.ec != null && t.ec > 3) soilNotes.push(m('Salinity is {x} dS/m. Avoid high-salt fertilizers and plan a deep leaching irrigation where drainage allows.', { x: t.ec }))

  const reasons: Msg[] = []
  let program: Program = 'active', programName = m('Actively growing turf'), go: FertAdvice['go'] = 'go', targetN = 0.75
  const share = nShare(warm, mo, south)
  if (seeding) { program = 'seed'; programName = m('Newly seeded turf'); targetN = 0.5 }
  else if (dormant) { program = 'dormant'; programName = m('Dormant turf'); targetN = 0 }
  else if (share < 0.08) { program = 'established'; programName = m('Established turf, slow season'); targetN = 0.5 }
  if (!seeding && !dormant) {
    targetN = clamp(annualTarget * share, 0.25, 1)
    if (f.color === 'light') targetN *= 0.8
    if (f.color === 'dark') { targetN = Math.min(1, targetN * 1.15); reasons.push(m('For darker color without a growth surge, add iron before adding more nitrogen.')) }
    if (f.traffic === 'high' && share >= 0.1) targetN = Math.min(1, targetN * 1.1)
    targetN = Math.round(targetN * 20) / 20
  }
  const interval = seeding ? 21 : targetN >= 0.75 ? 35 : 28
  let next: string = last ? addDays(last.date, Math.round(interval * clamp(last.n / (targetN || 0.5), 0.6, 1.8) * (last.slowPct && last.slowPct >= 30 ? 1.4 : 1))) : today
  if (next < today) next = today

  if (seeding) {
    if (est!.stage <= 2) { go = last && est && diffDays(f.seeding!.date!, last.date) >= -7 ? 'wait' : needP === false ? 'wait' : 'go'; reasons.push(go === 'go' ? m('A light starter feeding fits at seeding if no fertilizer has gone down yet.') : m('No more fertilizer until seedlings are up.')) }
    else if (est!.stage === 3 && est!.growthDays < 10) { go = 'wait'; reasons.push(m('Let seedlings grow for about two weeks before the first light feeding.')) }
  }
  if (dormant) { go = 'no'; reasons.push(m('Dormant grass cannot use nitrogen. It would leach, run off or feed weeds.')); const back = warm ? firstGrowth(today, south) : null; if (back) next = back }
  if (!seeding && !dormant && share === 0) { go = 'no'; reasons.push(m('Cool-season grass is under summer heat stress. Nitrogen now raises disease and water use.')) }
  if (warm && !dormant && soil != null && soil < 65) { go = 'wait'; reasons.push(m('Soil is {t}. Wait for steady soil temperatures of 65°F before feeding warm-season grass.', { t: q(soil, 'F') })) }
  if (ytd.n >= annualTarget) { go = 'no'; reasons.push(m('This year’s nitrogen target of {a} lb per 1,000 sq ft is already met.', { a: annualTarget })) }
  if (go === 'go' && last && next > today) { go = 'wait'; reasons.push(m('Last feeding was {d}. Space applications out.', { d: q(last.date, 'date') })) }
  if (wx) {
    const two = wx.daily.filter((d) => d.date >= today).slice(0, 2), rain = sum(two.map((d) => ((d.prob ?? 0) >= 50 ? d.precip ?? 0 : 0)))
    if (rain >= 0.5 && go === 'go') { go = 'wait'; next = addDays(today, 3); reasons.push(m('{r} of rain is forecast in 48 hours. Fertilizer could wash away.', { r: q(rain, 'in', 2) })) }
    const hot = Math.max(...two.map((d) => d.tmax ?? 0)); if (hot >= 90 && go === 'go') reasons.push(m('High of {t}. Apply early, use slow-release nitrogen and water in to avoid burn.', { t: q(hot, 'F') }))
  }
  if (recentObs(logs, today, ['standing', 'muddy'], 3) && go === 'go') { go = 'wait'; next = addDays(today, 3); reasons.push(m('Ground is too wet for a spreader, and runoff is likely.')) }
  const headline = go === 'go' ? m('Good time to feed: {n} lb actual N per 1,000 sq ft', { n: targetN }) : go === 'wait' ? m('Hold off for now') : m('Do not fertilize now')
  const nx = go === 'go' ? today : go === 'no' && !dormant ? nextFeedMonth(warm, today, south) : next <= today ? addDays(today, 7) : next

  const steps: FertAdvice['steps'] = program === 'seed' ? [
    { when: m('At seeding'), what: m('0.5 lb N per 1,000 sq ft. Starter with phosphate only if a soil test is low.') },
    { when: m('2 to 3 weeks after sprouting'), what: m('0.25 to 0.5 lb N per 1,000 sq ft, watered in lightly.') },
    { when: m('After the third mowing'), what: m('0.5 lb N per 1,000 sq ft every 4 weeks while growing.') },
  ] : program === 'dormant' ? [
    { when: m('While brown'), what: m('No nitrogen. Use iron or turf colorant if appearance matters.') },
    { when: m('Soil steady at 65°F, about half green'), what: m('First feeding at 0.5 lb N per 1,000 sq ft.') },
    { when: m('Full green-up'), what: m('Move to the growing-season program.') },
  ] : warm ? [
    { when: m('April to September'), what: m('0.5 to 1 lb N per 1,000 sq ft each month, using slow-release products in heat.') },
    { when: m('October'), what: m('Last light nitrogen. Add potash only if the soil test is low.') },
    { when: m('November to March'), what: m('No nitrogen on dormant turf unless it is overseeded.') },
  ] : [
    { when: m('September to November'), what: m('Main feeding season: 0.5 to 1 lb N per 1,000 sq ft per month.') },
    { when: m('February to May'), what: m('0.5 to 0.75 lb N per 1,000 sq ft per month. Avoid a heavy spring surge.') },
    { when: m('June to August'), what: m('Little or no nitrogen in valley heat. Use iron for color.') },
  ]
  return { program, programName, go, headline, reasons, targetN, nextDate: nx, ytd, annualTarget, needP, needK, soilNotes, steps }
}
const firstGrowth = (today: string, south: boolean) => { const y = Number(today.slice(0, 4)), md = south ? '-10-01' : '-04-01'; return `${today.slice(5) < md.slice(1) ? y : y + 1}${md}` }
function nextFeedMonth(warm: boolean, today: string, south: boolean) {
  let y = Number(today.slice(0, 4)), mo = month(today)
  for (let i = 0; i < 12; i++) { mo++; if (mo > 11) { mo = 0; y++ } if (nShare(warm, mo, south) >= 0.1) break }
  return `${y}-${String(mo + 1).padStart(2, '0')}-01`
}

export interface Warning { level: 'critical' | 'warn' | 'info'; msg: Msg }
/** Checks for one planned application. */
export function fertWarnings(f: Field, p: Product, rateN: number, a: FertAdvice, wx: Weather | null, logs: FieldLogs, today: string, mixWith?: Product): Warning[] {
  const w: Warning[] = []
  const quick = rateN * (1 - (p.slowPct ?? 0) / 100)
  const day = wx?.daily.find((d) => d.date === today)
  if (rateN > 1.5 || quick > 1) w.push({ level: 'critical', msg: m('More than 1 lb of quick-release N per 1,000 sq ft can burn turf and leach. Split it into two applications.') })
  else if (a.program === 'seed' && quick > 0.5) w.push({ level: 'warn', msg: m('Seedlings burn easily. Stay at 0.5 lb N per 1,000 sq ft or less.') })
  if (quick > 0.5 && (day?.tmax ?? 0) >= 85 && (p.urea || p.ammonium || p.slowPct == null)) w.push({ level: 'warn', msg: m('Burn risk: quick-release nitrogen with a high of {t}. Apply to dry leaves early and water in right away.', { t: q(day!.tmax!, 'F') }) })
  if (a.ytd.n + rateN > a.annualTarget * 1.1) w.push({ level: 'warn', msg: m('This brings the 12-month total to {n} lb N per 1,000 sq ft, over the {t} lb target.', { n: (a.ytd.n + rateN).toFixed(1), t: a.annualTarget }) })
  const rain = wx ? sum(wx.daily.filter((d) => d.date >= today).slice(0, 2).map((d) => ((d.prob ?? 0) >= 50 ? d.precip ?? 0 : 0))) : 0
  if (rain >= 0.5) w.push({ level: 'critical', msg: m('Heavy rain is forecast ({r} in 48 hours). Wait, or nutrients will run off.', { r: q(rain, 'in', 2) }) })
  if (p.p > 0 && a.needP !== true) w.push({ level: a.needP === false ? 'warn' : 'info', msg: a.needP === false ? m('Your soil test shows enough phosphorus. This product adds more than turf needs.') : m('This product contains phosphate, but there is no soil test showing a need.') })
  if (a.program === 'dormant' && p.n > 0) w.push({ level: 'critical', msg: m('Turf is dormant. Nitrogen now is wasted and can pollute water.') })
  if ((f.soilTest.ec ?? 0) > 3 && (p.slowPct ?? 0) < 50) w.push({ level: 'warn', msg: m('Soil salinity is already high. Quick-release fertilizer adds more salt.') })
  if (f.slopePct > 6 || f.drainage === 'poor') w.push({ level: 'info', msg: m('Slope or poor drainage raises runoff risk. Keep product off low wet spots, walks and drains.') })
  if (mixWith) { const x = incompatible(p, mixWith); if (x) w.push({ level: 'critical', msg: m(x) }) }
  const last = logs.fert.filter((x) => x.date <= today).sort((x, y) => y.date.localeCompare(x.date))[0]
  if (last && diffDays(last.date, today) < 14) w.push({ level: 'warn', msg: m('Fertilizer was applied {n} days ago. Applications this close together add up.', { n: diffDays(last.date, today) }) })
  return w
}
export function waterInAdvice(p: Product): Msg {
  if (p.label) return m('Your label note: {x}', { x: p.label })
  if (p.waterIn === 'no') return m('You marked this product as not needing water-in. Follow the label.')
  if (p.urea) return m('Urea loses nitrogen to the air when left on the surface. Water in soon after spreading. The label on your bag sets the exact amount.')
  if (p.waterIn === 'yes') return m('Water in after spreading to move nutrients to the roots and avoid burn. The label on your bag sets the exact amount.')
  return m('Watering-in depends on this product’s label. Check the bag and add the label note to this product.')
}
