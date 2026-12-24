import { SPECIES } from '../data/species'
import { addDays, clamp, diffDays, sum, toHM, toMin } from './dates'
import { m, q, type Msg } from './msg'
import type { Field, FieldLogs, SpeciesId, Weather } from './types'
import { forecastCredit, recentObs, soilStore } from './water'

/** Share of full-speed growth at a soil temperature: 0 at the species minimum, 1 inside its favorable range. */
export function tempFactor(sp: SpeciesId, soilF: number) {
  const { soilMin, soilOpt: [lo, hi] } = SPECIES[sp]
  if (soilF <= soilMin) return 0
  if (soilF < lo) return (soilF - soilMin) / (lo - soilMin)
  if (soilF <= hi) return 1
  return clamp(1 - (soilF - hi) / 30, 0.3, 1)
}

export type StageNo = 1 | 2 | 3 | 4 | 5 | 6
export const STAGE_NAMES = ['Initial Seeding', 'Germination', 'Seedling Establishment', 'Root Development', 'First Mowing', 'Normal Maintenance'] as const

export interface Establishment {
  stage: StageNo; dayNo: number; soilNow: number | null
  estPct: number // modeled
  observed: 'none' | 'sprouts' | null; observedDate?: string
  window: { from: string; to: string } | null // estimated emergence dates
  daysLeft: number | null
  established: string | null
  growthDays: number
  soilKnownDays: number; warnings: Msg[]
}

export function establishment(f: Field, wx: Weather | null, logs: FieldLogs, today: string): Establishment | null {
  const s = f.seeding
  if (!s?.date) return null
  const sp = SPECIES[s.species]
  if (!sp.germDays) return null
  const seed = s.date
  const [gMin, gMax] = sp.germDays, mid = (gMin + gMax) / 2
  let from = null as string | null, to = null as string | null, modelMid = null as string | null
  const soils = new Map((wx?.daily ?? []).filter((d) => d.soil != null).map((d) => [d.date, d.soil!]))
  const vals = [...soils.values()]
  const early = vals.slice(0, 5), late = vals.slice(-5)
  const avg = (a: number[]) => (a.length ? sum(a) / a.length : null)
  const soilOn = (d: string) => soils.get(d) ?? (d < (wx?.daily[0]?.date ?? '') ? avg(early) : avg(late))
  const warnings: Msg[] = []
  const f0 = (d: string) => { const t = soilOn(d); return t == null ? null : tempFactor(s.species, t) }

  const seen = logs.observations.filter((o) => o.date >= seed && o.date <= today)
  const sprout = seen.filter((o) => ['sprouts', 'uneven', 'healthy', 'mowed'].includes(o.kind)).sort((a, b) => a.date.localeCompare(b.date))[0]
  const none = seen.filter((o) => o.kind === 'none').sort((a, b) => b.date.localeCompare(a.date))[0]
  const dayNo = diffDays(seed, today)

  // run the model from seeding forward
  let eq = 0, estPct = 0, known = 0
  const horizon = 150
  let haveSoil = vals.length > 0
  for (let i = 1; i <= Math.max(horizon, dayNo + 30) && haveSoil; i++) {
    const d = addDays(seed, i), k = f0(d)
    if (k == null) { haveSoil = false; break }
    if (soils.has(d) && d <= today) known++
    eq += k
    if (d <= today) estPct = clamp((eq / mid) * 100, 0, 100)
    if (!from && eq >= gMin) from = d
    if (!modelMid && eq >= mid) modelMid = d
    if (!to && eq >= gMax) { to = d; break }
  }
  if (dayNo <= 0) estPct = 0
  let emerged: string | null = sprout?.date ?? (modelMid && modelMid <= today ? modelMid : null)
  // someone looked and saw nothing: hold the model at germination
  if (!sprout && none && emerged && none.date >= emerged) emerged = null
  if (!sprout) estPct = Math.min(estPct, 95)
  if (sprout) estPct = 100

  let growth = 0
  if (emerged) for (let d = addDays(emerged, 1); d <= today; d = addDays(d, 1)) growth += f0(d) ?? 0.7
  const mowed = seen.filter((o) => o.kind === 'mowed').length
  let stage: StageNo = dayNo <= 1 && !sprout ? 1 : !emerged ? 2 : growth < 10 ? 3 : growth < 21 ? 4 : growth < 35 ? 5 : 6
  if (mowed >= 3) stage = 6
  else if (mowed >= 1 && stage < 5) stage = 5

  let established: string | null = null
  const startE = emerged ?? modelMid
  if (startE && vals.length) {
    let g = 0
    for (let i = 1; i <= 200; i++) { const d = addDays(startE, i); g += f0(d) ?? 0.7; if (g >= 35) { established = d; break } }
  }
  const soilNow = wx?.daily.find((d) => d.date === today)?.soil ?? wx?.current.soil ?? null
  if (!vals.length) warnings.push(m('No soil temperature data, so germination dates cannot be estimated yet.'))
  else if (!from) warnings.push(m('Soil is too cold for {name} to germinate reliably. No date can be estimated until it warms.', { name: m(sp.name) }))
  if (soilNow != null && soilNow < sp.soilMin) warnings.push(m('Soil is {t}. {name} needs at least {min}.', { t: q(soilNow, 'F'), name: m(sp.name), min: q(sp.soilMin, 'F') }))
  else if (soilNow != null && soilNow < sp.soilOpt[0]) warnings.push(m('Soil is {t}, below the {lo} to {hi} that suits {name}. Expect slower germination.', { t: q(soilNow, 'F'), lo: q(sp.soilOpt[0], 'F'), hi: q(sp.soilOpt[1], 'F'), name: m(sp.name) }))
  if (!sprout && to && to < today) warnings.push(m('The estimated window has passed with no sprouts reported. Check seed-to-soil contact, seed depth and moisture.'))
  return {
    stage, dayNo, soilNow, estPct, observed: sprout ? 'sprouts' : none ? 'none' : null, observedDate: sprout?.date ?? none?.date,
    window: from ? { from, to: to ?? from } : null,
    daysLeft: sprout ? 0 : modelMid ? Math.max(0, diffDays(today, modelMid)) : null,
    established, growthDays: growth, soilKnownDays: known, warnings,
  }
}

export interface StagePlan { cyclesPerDay: number; everyDays: number; netPerDay: number; netPerCycle: number; starts: string[]; moisture: Msg; notes: Msg[] }
/** Water plan for one establishment stage. eto = inches/day expected today. */
export function stagePlan(f: Field, stage: StageNo, eto: number, wind: number, logs: FieldLogs, today: string, sunrise = '07:00', sunset = '18:00'): StagePlan {
  const { asa } = soilStore(f)
  const notes: Msg[] = []
  const dry = recentObs(logs, today, ['dry'], 3), washed = recentObs(logs, today, ['washout'], 7), fungus = recentObs(logs, today, ['fungus'], 7), muddy = recentObs(logs, today, ['muddy', 'standing'], 3)
  let n = 1, every = 1, net = eto, moisture = m('Top half inch evenly damp, never glossy or puddled')
  if (stage <= 2) {
    n = eto < 0.06 ? 1 : eto < 0.12 ? 2 : eto < 0.2 ? 3 : 4
    if (f.seeding?.seedbed === 'surface' && eto >= 0.12) { n++; notes.push(m('Seed left on the surface dries faster, so one extra cycle is added.')) }
    if (wind > 12) { n++; notes.push(m('Wind over 12 mph dries the seedbed, so one extra cycle is added.')) }
    net = eto * (wind > 12 ? 1.15 : 1)
  } else if (stage === 3) { n = eto < 0.12 ? 1 : 2; net = eto * 0.95; moisture = m('Top 1 inch moist, surface allowed to dry briefly between cycles') }
  else if (stage === 4) { every = eto < 0.1 ? 3 : 2; net = eto * 0.9; moisture = m('Top 2 to 3 inches moist, surface dry between waterings') }
  else if (stage === 5) { every = eto < 0.1 ? 4 : eto < 0.2 ? 3 : 2; net = eto * 0.85; moisture = m('Top 3 to 4 inches moist, surface dry and firm before mowing') }
  else { every = 0; moisture = m('Water when about half of root-zone storage is used') }
  if (stage <= 3 && dry) { n++; net *= 1.2; notes.push(m('Dry seedbed reported: one more cycle and 20% more water.')) }
  if (stage <= 3 && washed) { n++; notes.push(m('Washout reported: same water split into more, shorter cycles.')) }
  if (fungus) { n = Math.max(1, n - 1); notes.push(m('Fungal growth reported: fewer cycles, all finished by early afternoon so blades dry before night.')) }
  if (muddy) { net *= 0.5; notes.push(m('Wet ground reported: water cut in half until it firms up.')) }
  n = clamp(n, 1, 6)
  const perDay = net * Math.max(1, every)
  const maxCycle = asa * 0.6
  while (perDay / n > maxCycle && n < 8) n++
  const rise = toMin(sunrise), set = toMin(sunset)
  const a = Math.max(rise + (n === 1 ? 180 : 60), 7 * 60), b = Math.max(a, set - (fungus ? 300 : 180))
  const starts = stage >= 4
    ? Array.from({ length: n }, (_, i) => toHM(Math.max(rise - 90, 240) + i * 60))
    : Array.from({ length: n }, (_, i) => toHM(Math.round((n === 1 ? a : a + ((b - a) * i) / (n - 1)) / 15) * 15))
  return { cyclesPerDay: n, everyDays: Math.max(1, every), netPerDay: perDay, netPerCycle: perDay / n, starts, moisture, notes }
}

export interface StageAdvice { fert: Msg; mow: Msg; traffic: Msg; problems: Msg }
export function stageAdvice(f: Field, stage: StageNo): StageAdvice {
  const sp = SPECIES[f.seeding?.species ?? f.species]
  const cut = { h: q(sp.mow[1], 'in', 1), at: q(sp.mow[1] * 1.5, 'in', 1) }
  const p = f.soilTest.olsenP
  const starter = p != null && p >= 20 ? m('Phosphorus tests adequate, so use a nitrogen-only or low-P product at about 0.5 lb N per 1,000 sq ft.') : p != null ? m('Phosphorus tests low. A starter such as 18-24-12 at 0.5 to 1 lb N per 1,000 sq ft fits.') : m('No soil test on file. Test phosphorus before using a starter fertilizer.')
  const T: Record<StageNo, StageAdvice> = {
    1: { fert: starter, mow: m('Do not mow. Existing turf should already be cut low.'), traffic: m('Close the field. No foot traffic or equipment.'), problems: m('Runoff, birds, seed sitting on thatch instead of touching soil') },
    2: { fert: m('Nothing more now. Extra nitrogen feeds the old turf and washes away.'), mow: m('Do not mow.'), traffic: m('Closed. Footprints bury or move seed.'), problems: m('Surface drying, crusting, washout, standing water, seed rot') },
    3: { fert: m('Light feeding of 0.25 to 0.5 lb N per 1,000 sq ft about 2 to 3 weeks after sprouting.'), mow: m('Wait. Mow only when seedlings reach {at}.', cut), traffic: m('Closed. Seedlings pull out easily.'), problems: m('Damping-off fungus, thin or uneven areas, shallow roots') },
    4: { fert: m('About 0.5 lb N per 1,000 sq ft if color is pale.'), mow: m('First cut near {at}, down to {h}. Sharp blade, dry soil.', cut), traffic: m('Maintenance traffic only.'), problems: m('Overwatering keeps roots shallow. Weeds move into thin spots.') },
    5: { fert: m('Move to 0.5 to 0.75 lb N per 1,000 sq ft every 4 weeks while growing.'), mow: m('Mow at {h}. Never remove more than one third of the blade.', cut), traffic: m('Light practice after 2 to 3 mowings. No cleats on soft soil.'), problems: m('Scalping, tearing from dull blades, ruts on wet ground') },
    6: { fert: m('Follow the normal fertilizer program.'), mow: m('Mow at {h}. Never remove more than one third of the blade.', cut), traffic: m('Open for normal play. Rotate high-wear areas.'), problems: m('Wear in goal mouths, sidelines and throwing areas') },
  }
  return T[stage]
}

/** Can seed get through a stretch with the water off? Tracks useful water in the top inch of soil. */
export function seedbedSim(f: Field, wx: Weather, start: string, end: string, soilAwc: number) {
  const store = soilAwc * 1.0
  let w = store
  const days: { date: string; water: number; rain: number; et: number; known: boolean }[] = []
  let dryDate: string | null = null, wetDays = 0
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const x = wx.daily.find((y) => y.date === d)
    const known = !!x && x.eto != null
    const et = known ? x!.eto! * 0.9 : 0, rain = known ? forecastCredit(x!) : 0
    const raw = w - et + rain
    if (raw > store + 0.25) wetDays++
    w = clamp(raw, 0, store)
    if (known && w <= store * 0.35 && !dryDate) dryDate = d
    days.push({ date: d, water: w, rain: x?.precip ?? 0, et, known })
  }
  return { days, dryDate, wetDays, store }
}
