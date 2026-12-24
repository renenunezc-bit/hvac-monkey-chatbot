import { inCentralValley } from '../data/climate'
import { SPECIES, SPECIES_LIST, type Species } from '../data/species'
import { month } from './dates'
import { m, q, type Msg } from './msg'
import type { SpeciesId } from './types'

export interface SeedNeeds { goal: 'overseed' | 'new' | 'repair'; existing?: SpeciesId; use: 'athletic' | 'lawn' | 'low'; sun: 'full' | 'partial' | 'shade'; water: 'low' | 'normal'; soilF: number | null; date: string; lat?: number; lon?: number; climate: 'hot' | 'coastal' | 'cold' | 'humid' }
export interface SeedPick { sp: Species; score: number; pros: Msg[]; cons: Msg[] }

export function rankSeed(n: SeedNeeds): SeedPick[] {
  return SPECIES_LIST.map((sp) => {
    let s = 50; const pros: Msg[] = [], cons: Msg[] = []
    const add = (p: number, msg: Msg) => { s += p; (p > 0 ? pros : cons).push(msg) }
    const existing = n.existing ? SPECIES[n.existing] : null
    if (n.goal === 'overseed' && existing?.season === 'warm') {
      if (sp.id === 'prg') add(40, m('Standard choice for winter color and wear over dormant bermudagrass'))
      else if (sp.id === 'arg') add(22, m('Lowest seed cost and easy spring removal, but coarser turf'))
      else if (sp.season === 'cool') add(-30, m('Too slow or too persistent for overseeding bermudagrass'))
      else add(-45, m('Will not grow over winter'))
    } else if (n.goal !== 'new' && existing) {
      if (sp.id === existing.id) add(25, m('Matches the existing turf'))
      else if (sp.season !== existing.season) add(-30, m('Different growing season from the existing turf, so it will look patchy'))
    }
    if (!sp.seedNew && n.goal !== 'new') add(-60, m('Cannot be seeded. Needs sod, sprigs or plugs'))
    else if (!sp.seedNew) add(-8, m('Needs sod, sprigs or plugs, not seed'))
    if (sp.regions.includes(n.climate)) add(10, m('Suited to this climate')); else add(-25, m('Poor fit for this climate'))
    if (n.use === 'athletic') { add((sp.traffic - 3) * 9, sp.traffic >= 4 ? m('Handles heavy traffic') : m('Weak under heavy traffic')); s += (sp.recovery - 3) * 4 }
    if (n.use === 'low') s += (3 - sp.upkeep) * 6
    if (n.climate === 'hot' && n.goal !== 'overseed') add((sp.heat - 3) * 8, sp.heat >= 4 ? m('Strong heat tolerance') : m('Struggles in summer heat'))
    if (n.water === 'low' && n.goal !== 'overseed') add((sp.drought - 3) * 8, sp.drought >= 4 ? m('Uses less water') : m('Needs more water'))
    if (n.sun !== 'full') { const shade = ({ ff: 20, tf: 10, staug: 12, zoysia: 2 } as Partial<Record<SpeciesId, number>>)[sp.id] ?? (sp.id.includes('bermuda') ? -30 : -6); add(shade * (n.sun === 'shade' ? 1.3 : 0.7), shade > 0 ? m('Tolerates shade') : m('Thins out in shade')) }
    if (n.soilF != null && sp.seedNew) {
      if (n.soilF < sp.soilMin) add(-25, m('Soil at {t} is too cold for it to germinate', { t: q(n.soilF, 'F') }))
      else if (n.soilF >= sp.soilOpt[0] && n.soilF <= sp.soilOpt[1]) add(10, m('Soil temperature is ideal now'))
    }
    return { sp, score: Math.max(0, Math.min(100, Math.round(s))), pros, cons }
  }).sort((a, b) => b.score - a.score)
}

/** Planting windows. Central Valley dates; other regions fall back to soil temperature. */
export function plantingWindow(sp: Species, overBermuda: boolean, lat?: number, lon?: number): Msg {
  if (!inCentralValley(lat, lon)) return m('Plant when soil holds {lo} to {hi}. Confirm dates with your local extension office.', { lo: q(sp.soilOpt[0], 'F'), hi: q(sp.soilOpt[1], 'F') })
  if (sp.season === 'warm') return m('Mid-April through July, once soil stays above {t}', { t: q(sp.soilOpt[0] - 5, 'F') })
  if (overBermuda) return m('Late September through early November, as bermudagrass slows and soil drops below about {t}', { t: q(75, 'F') })
  return m('Mid-September through October is best. Mid-February through March is second best.')
}

export interface WinterPlan { status: 'early' | 'ideal' | 'late' | 'off'; headline: Msg; why: Msg[]; steps: Msg[]; spring: Msg[] }
export function bermudaOverseedPlan(date: string, soilF: number | null, lat?: number): WinterPlan {
  let mo = month(date); if ((lat ?? 37) < 0) mo = (mo + 6) % 12
  const day = Number(date.slice(8)), why: Msg[] = []
  const status: WinterPlan['status'] = mo === 8 && day < 20 ? 'early' : (mo === 8 || mo === 9 || (mo === 10 && day <= 10)) ? 'ideal' : (mo >= 10 || mo <= 1) ? 'late' : 'off'
  if (soilF != null) why.push(soilF > 78 ? m('Soil is {t}. Bermudagrass is still competing hard.', { t: q(soilF, 'F') }) : soilF >= 50 ? m('Soil is {t}, warm enough for quick ryegrass germination.', { t: q(soilF, 'F') }) : m('Soil is {t}. Ryegrass will come up, but slowly and unevenly.', { t: q(soilF, 'F') }))
  const headline = { early: m('A little early. Wait for bermudagrass to slow down.'), ideal: m('Inside the main window for overseeding bermudagrass with perennial ryegrass.'), late: m('Past the main window. Expect slow, thin establishment, so limit it to high-need areas.'), off: m('Not the season for winter overseeding. Plan for late September to early November.') }[status]
  return {
    status, headline, why,
    steps: [
      m('Stop nitrogen on the bermudagrass 3 to 4 weeks before seeding.'), m('Lower mowing height in stages, then lightly verticut or drag so seed reaches soil. Avoid deep scalping.'),
      m('Seed perennial ryegrass at 10 to 15 lb per 1,000 sq ft in two directions.'), m('Drag or topdress lightly, then roll for good contact.'),
      m('Water lightly and often until sprouts show, then stretch the interval.'), m('Keep traffic off until after 2 to 3 mowings.'),
    ],
    spring: [
      m('Start when night lows hold near 60°F and bermudagrass shows green, usually late April to May in the Central Valley.'), m('Lower mowing height in steps to let light and warmth reach the bermudagrass.'),
      m('Cut back water for 1 to 2 weeks to weaken the ryegrass, then return to deep watering.'), m('Hold nitrogen until bermudagrass covers at least half, then feed 0.5 to 1 lb N per 1,000 sq ft.'),
      m('Core aerate once bermudagrass is growing strongly.'), m('If ryegrass hangs on, ask a licensed pest control adviser about a selective transition herbicide.'),
    ],
  }
}
export function seedCalc(rate: number, sqft: number, bagLb: number, price?: number) {
  const total = (rate * sqft) / 1000, bags = bagLb > 0 ? Math.ceil(total / bagLb - 1e-9) : 0
  return { total, bags, cost: price != null ? bags * price : null }
}
