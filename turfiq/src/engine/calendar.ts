import { addDays, diffDays } from './dates'
import { m, type Msg } from './msg'
import type { Field, GameEvent, Task } from './types'
import { SPECIES } from '../data/species'

interface Rule { type: string; at: string[]; title: Msg; why: Msg; rest: number; when?: (f: Field) => boolean }
const warm = (f: Field) => SPECIES[f.species].season === 'warm', cool = (f: Field) => !warm(f), over = (f: Field) => warm(f) && (!!f.overseed || !!f.seeding?.date), sport = (f: Field) => f.use === 'athletic'
/** Northern-hemisphere dates set for the Central Valley. */
const RULES: Rule[] = [
  { type: 'soiltest', at: ['02-10'], title: m('Soil test'), why: m('Results guide the whole year of fertilizer. Sample 10 to 15 cores per field.'), rest: 0 },
  { type: 'irrigation', at: ['03-05', '06-05', '08-20'], title: m('Irrigation inspection'), why: m('Run every station. Fix leaks, tilted heads, clogged nozzles and wrong arcs.'), rest: 0 },
  { type: 'calibration', at: ['04-05'], title: m('Sprinkler calibration (catch-can test)'), why: m('Measures real precipitation rate and uniformity before the high-water months.'), rest: 0 },
  { type: 'weeds', at: ['01-20', '05-15', '09-10'], title: m('Weed monitoring'), why: m('Walk the field and note species. A pre-emergent decision for summer annuals is needed before soil reaches 55°F.'), rest: 0 },
  { type: 'disease', at: ['04-20', '07-10', '10-20'], title: m('Disease check'), why: m('Look for rings, spots and matted leaves. Water before dawn so leaves dry quickly.'), rest: 0 },
  { type: 'aeration', at: ['05-10', '07-05', '08-25'], title: m('Core aeration'), why: m('Relieves compaction while bermudagrass is growing fast enough to heal.'), rest: 7, when: warm },
  { type: 'aeration', at: ['03-20', '09-25'], title: m('Core aeration'), why: m('Relieves compaction during active spring and fall growth.'), rest: 10, when: cool },
  { type: 'verticut', at: ['06-01'], title: m('Verticutting'), why: m('Thins the canopy and grain. Do it only in active growth.'), rest: 7, when: warm },
  { type: 'dethatch', at: ['06-20'], title: m('Dethatching'), why: m('Needed only where thatch is over half an inch.'), rest: 14, when: warm },
  { type: 'dethatch', at: ['10-01'], title: m('Dethatching'), why: m('Needed only where thatch is over half an inch.'), rest: 14, when: cool },
  { type: 'topdress', at: ['06-10'], title: m('Topdressing'), why: m('Levels the surface and dilutes thatch. Match the material to the existing soil.'), rest: 5, when: warm },
  { type: 'topdress', at: ['10-05'], title: m('Topdressing'), why: m('Levels the surface and dilutes thatch. Match the material to the existing soil.'), rest: 5, when: cool },
  { type: 'fertilize', at: ['04-15', '05-20', '06-25', '08-01', '09-05'], title: m('Fertilize'), why: m('Growing-season feeding. Check the fertilizer page for the rate on the day.'), rest: 1, when: warm },
  { type: 'fertilize', at: ['11-20', '01-25', '03-10'], title: m('Fertilize overseeded ryegrass'), why: m('Light feeding keeps winter color and recovery.'), rest: 1, when: over },
  { type: 'fertilize', at: ['02-20', '03-25', '05-01', '09-15', '10-20', '11-20'], title: m('Fertilize'), why: m('Growing-season feeding. Check the fertilizer page for the rate on the day.'), rest: 1, when: cool },
  { type: 'overseed', at: ['10-05'], title: m('Overseed with perennial ryegrass'), why: m('Main window for winter color over bermudagrass.'), rest: 35, when: over },
  { type: 'overseed', at: ['10-05'], title: m('Overseed thin areas'), why: m('Warm soil and cooler air give the best cool-season establishment.'), rest: 28, when: cool },
  { type: 'transition', at: ['04-25'], title: m('Spring transition to bermudagrass'), why: m('Lower mowing height in steps and ease off water to favor bermudagrass.'), rest: 0, when: over },
  { type: 'dormancy', at: ['10-25'], title: m('Winter dormancy preparation'), why: m('Stop nitrogen, raise mowing height slightly and cut irrigation.'), rest: 0, when: (f) => warm(f) && !over(f) },
  { type: 'renovate', at: ['06-05'], title: m('Field renovation window'), why: m('Best time to sod, sprig and regrade after spring sports.'), rest: 42, when: (f) => sport(f) && warm(f) },
  { type: 'renovate', at: ['09-15'], title: m('Field renovation window'), why: m('Best time to reseed and regrade cool-season fields.'), rest: 42, when: (f) => sport(f) && cool(f) },
  { type: 'repair', at: ['01-10', '05-25', '11-28'], title: m('High-traffic area repair'), why: m('Goal mouths, sidelines, baselines and throwing sectors.'), rest: 14, when: sport },
  { type: 'winterwater', at: ['11-15'], title: m('Cut back irrigation for winter'), why: m('Water use falls sharply. Most weeks rain covers it.'), rest: 0 },
]
const shiftHalf = (y: number, md: string) => { const d = addDays(`${y}-${md}`, 182); return d }
export const eventEnd = (e: GameEvent) => (e.end && e.end >= e.date ? e.end : e.date)

/** First date at or after `date` where the job plus its recovery days misses every event. Looks up to 6 weeks out, then 3 weeks back. */
export function fitAround(date: string, rest: number, events: GameEvent[]): { date: string; moved: boolean; conflict: boolean } {
  const clash = (d: string) => events.some((e) => e.date <= addDays(d, rest) && eventEnd(e) >= d)
  if (!clash(date)) return { date, moved: false, conflict: false }
  for (let i = 1; i <= 42; i++) if (!clash(addDays(date, i))) return { date: addDays(date, i), moved: true, conflict: false }
  for (let i = 1; i <= 21; i++) if (!clash(addDays(date, -i))) return { date: addDays(date, -i), moved: true, conflict: false }
  return { date, moved: false, conflict: true }
}
export interface PlanItem extends Task { moved?: boolean; conflict?: boolean }
export function annualPlan(f: Field, from: string): PlanItem[] {
  const y = Number(from.slice(0, 4)), end = addDays(from, 365), south = (f.lat ?? 37) < 0
  const out: PlanItem[] = []
  for (const r of RULES) {
    if (r.when && !r.when(f)) continue
    for (const md of r.at) for (const yr of [y - 1, y, y + 1]) {
      const base = south ? shiftHalf(yr, md) : `${yr}-${md}`
      if (base < from || base >= end) continue
      const fit = r.rest > 0 ? fitAround(base, r.rest, f.events) : { date: base, moved: false, conflict: false }
      out.push({ id: `auto:${f.id}:${r.type}:${base}`, fieldId: f.id, type: r.type, date: fit.date < from ? from : fit.date, title: r.title, why: r.why, recoveryDays: r.rest, moved: fit.moved, conflict: fit.conflict })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}
/** Days between mowings from growth rate: warm-season in heat and spring ryegrass need the most cuts. */
export function mowInterval(warmGrass: boolean, avgTemp: number | null): number | null {
  if (avgTemp == null) return null
  if (warmGrass) return avgTemp < 55 ? null : avgTemp < 65 ? 10 : avgTemp < 75 ? 5 : 3
  return avgTemp < 42 ? null : avgTemp < 50 ? 14 : avgTemp < 72 ? 5 : 7
}
export { diffDays }
