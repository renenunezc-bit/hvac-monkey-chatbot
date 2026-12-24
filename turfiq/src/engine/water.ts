import { KC_COOL, KC_WARM } from '../data/climate'
import { SPECIES } from '../data/species'
import { clamp, diffDays, month, toHM, toMin } from './dates'
import { COMPACTION, slopeIndex, SOILS } from './soils'
import type { Field, FieldLogs, Weather, WxDay } from './types'

/* ---- the published formulas ---- */
export const turfET = (eto: number, kc: number) => eto * kc
export const gallonsFor = (inches: number, sqft: number) => inches * sqft * 0.623
export const inchesFor = (gallons: number, sqft: number) => (sqft > 0 ? gallons / (sqft * 0.623) : 0)
export const runtimeMin = (inches: number, prInHr: number) => (inches / prInHr) * 60
/** Irrigation Association run-time multiplier for a measured lower-quarter DU. */
export const runtimeMultiplier = (du: number) => 1 / (0.4 + 0.6 * clamp(du, 0.3, 1))

export const DEFAULT_EFFICIENCY = 0.75
/** Share of rain assumed to soak in. Storage limits are applied separately, so deep losses are not counted twice. */
export const RAIN_FACTOR = 0.8
export const effectiveRain = (inches: number | null | undefined) => (inches && inches >= 0.05 ? inches * RAIN_FACTOR : 0)
/** Expected useful rain in a forecast: ignored under 50% chance, then weighted by the chance. */
export const forecastCredit = (d: Pick<WxDay, 'precip' | 'prob'>) => ((d.prob ?? 0) >= 50 ? effectiveRain(d.precip) * ((d.prob ?? 0) / 100) : 0)

export const isWarm = (f: Field) => SPECIES[f.species].season === 'warm'
/** Which grass is actively growing: overseeded winter grass covers a warm-season base Oct-May. */
export function activeSpecies(f: Field, date: string) {
  const mo = month(date)
  const over = f.seeding?.date ? f.seeding.species : f.overseed
  if (over && isWarm(f) && SPECIES[over].season === 'cool' && (mo >= 9 || mo <= 4)) return over
  return f.species
}
export function isDormant(f: Field, date: string, soilF: number | null | undefined) {
  if (SPECIES[activeSpecies(f, date)].season !== 'warm') return false
  if (soilF != null) return soilF < 55
  const mo = month(date); return (f.lat ?? 37) >= 0 ? mo === 11 || mo <= 1 : mo >= 5 && mo <= 7
}
export function kcFor(f: Field, date: string, soilF?: number | null) {
  if (f.kcOverride) return f.kcOverride
  if (isDormant(f, date, soilF)) return 0.3
  const south = (f.lat ?? 37) < 0
  const mo = south ? (month(date) + 6) % 12 : month(date)
  return (SPECIES[activeSpecies(f, date)].season === 'warm' ? KC_WARM : KC_COOL)[mo]
}

export function soilStore(f: Field) {
  const root = f.rootDepth || SPECIES[f.species].root
  const taw = SOILS[f.soil].awc * root
  return { root, taw, raw: taw * 0.5, intake: SOILS[f.soil].intake * COMPACTION[f.compaction], asa: SOILS[f.soil].asa[slopeIndex(f.slopePct)] }
}

export interface Balance {
  depletion: number; taw: number; raw: number; pct: number
  anchored: boolean; anchor: 'reading' | 'rain' | 'log' | 'none'
  days: { date: string; et: number; rain: number; irr: number; depletion: number }[]
  missingDays: number
}
/** Daily checkbook balance (FAO-56): yesterday's depletion + turf ET - useful rain - useful irrigation, held between 0 and storage. */
export function waterBalance(f: Field, wx: Weather, logs: FieldLogs): Balance {
  const { taw, raw } = soilStore(f)
  const past = wx.daily.filter((d) => d.date < wx.today)
  const start = past[0]?.date ?? wx.today
  const reading = [...logs.moisture].filter((r) => r.date <= wx.today && r.date >= start).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  let dep = raw // unknown start: assume half of storage has been used
  let anchor: Balance['anchor'] = 'none'
  let missing = 0
  const eff = f.irrigation.efficiency ?? DEFAULT_EFFICIENCY
  const days: Balance['days'] = []
  if (reading && reading.date === wx.today) { dep = taw * (1 - clamp(reading.pct, 0, 100) / 100); anchor = 'reading' }
  for (const d of past) {
    if (reading && d.date < reading.date) continue
    if (reading && reading.date === d.date) { dep = taw * (1 - clamp(reading.pct, 0, 100) / 100); anchor = 'reading'; days.push({ date: d.date, et: 0, rain: 0, irr: 0, depletion: dep }); continue }
    if (d.eto == null) missing++
    const et = turfET(d.eto ?? 0, kcFor(f, d.date, d.soil))
    const rain = effectiveRain(d.precip)
    const gal = logs.irrigation.filter((l) => l.kind === 'applied' && l.date === d.date).reduce((s, l) => s + l.gallons, 0)
    const irr = inchesFor(gal, f.sqft) * eff
    const next = dep + et - rain - irr
    if (next <= 0 && anchor !== 'reading') anchor = rain > irr ? 'rain' : 'log'
    dep = clamp(next, 0, taw)
    if (irr > 0 && anchor === 'none') anchor = 'log'
    days.push({ date: d.date, et, rain, irr, depletion: dep })
  }
  // today's rain that has already fallen and water already applied today
  const today = wx.daily.find((d) => d.date === wx.today)
  const fallen = wx.hourly.filter((h) => h.time.slice(0, 10) === wx.today && h.time <= wx.current.time).reduce((s, h) => s + (h.precip ?? 0), 0)
  if (!(reading && reading.date === wx.today)) {
    const gal = logs.irrigation.filter((l) => l.kind === 'applied' && l.date === wx.today).reduce((s, l) => s + l.gallons, 0)
    dep = clamp(dep - effectiveRain(fallen) - inchesFor(gal, f.sqft) * eff, 0, taw)
  }
  void today
  return { depletion: dep, taw, raw, pct: taw ? (1 - dep / taw) * 100 : 0, anchored: anchor !== 'none', anchor, days, missingDays: missing }
}

export interface CyclePlan { minutes: number; cycles: number; perCycle: number; soak: number }
/** Split a run so water never arrives faster than the soil can hold on the surface. */
export function cycleSoak(minutes: number, pr: number, intake: number, asa: number): CyclePlan {
  const max = pr > intake ? Math.max(2, Math.floor((60 * asa) / (pr - intake))) : Infinity
  const cycles = Math.max(1, Math.ceil(minutes / max))
  const perCycle = Math.max(1, Math.round(minutes / cycles))
  return { minutes: perCycle * cycles, cycles, perCycle, soak: cycles > 1 ? Math.max(30, Math.ceil((60 * asa) / intake / 5) * 5) : 0 }
}

export interface ProgramRow { station: string; minutes: number }
export interface ClockProgram { name: string; starts: string[]; rows: ProgramRow[]; days: string; everyDays: number }
/** One controller program: every start time runs all stations in order, one at a time. */
export function buildProgram(name: string, rows: ProgramRow[], cycles: number, soak: number, everyDays: number, windowEnd: string, days: string): ClockProgram {
  const seq = rows.reduce((s, r) => s + r.minutes, 0)
  const gap = cycles > 1 ? Math.max(seq, soak + (rows.length ? Math.max(...rows.map((r) => r.minutes)) : 0)) : 0
  const total = gap * (cycles - 1) + seq
  const t0 = Math.floor((toMin(windowEnd) - total) / 5) * 5
  return { name, rows, everyDays, days, starts: Array.from({ length: cycles }, (_, i) => toHM(t0 + Math.ceil((i * gap) / 5) * 5)) }
}
export const recentObs = (logs: FieldLogs, today: string, kinds: string[], days: number) =>
  logs.observations.filter((o) => kinds.includes(o.kind) && diffDays(o.date, today) >= 0 && diffDays(o.date, today) <= days).sort((a, b) => b.date.localeCompare(a.date))[0]
