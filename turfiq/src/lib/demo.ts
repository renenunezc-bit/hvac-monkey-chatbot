import { localToday } from '../engine/dates'
import type { Field, IrrigationSystem } from '../engine/types'
import { uid } from './db'

export const MODESTO = { lat: 37.6391, lon: -120.9969, locationName: 'Modesto, California' }
export const blankSystem = (): IrrigationSystem => ({ stations: [], confirmed: { pressure: false, flow: false, arcs: false, pr: false } })
export const blankField = (p: Partial<Field> = {}): Field => ({
  id: uid(), name: '', use: 'athletic', sqft: 0, species: 'hbermuda', soil: 'loam', sun: 'full', drainage: 'fair', slopePct: 1, compaction: 'moderate', traffic: 'moderate',
  irrigation: blankSystem(), soilTest: {}, events: [], assumptions: ['species', 'soil', 'drainage', 'compaction', 'slopePct'], ...p,
})
/** The Hammer Throw demo plus the four example fields. Anything the brief did not state is listed in `assumptions`. */
export function demoFields(): Field[] {
  const today = localToday('America/Los_Angeles')
  const hammer = blankField({
    name: 'Hammer Throw', demo: true, ...MODESTO, sqft: 5000, length: 100, width: 50, species: 'hbermuda', overseed: 'prg', drainage: 'poor', rootDepth: undefined, notes: 'Standing water in low areas.',
    seeding: { date: today, species: 'prg', seedbed: 'surface' },
    assumptions: ['species', 'soil', 'seedDate', 'seedSpecies', 'psi', 'arcs', 'slopePct', 'compaction'],
    irrigation: {
      psi: undefined, pipeSizeIn: 1, confirmed: { pressure: false, flow: false, arcs: false, pr: false }, windowEnd: '06:00',
      stations: [1, 2, 3].map((n) => ({ id: uid(), name: `Station ${n}`, spacing: 25, rowSpacing: 25, heads: [{ id: uid(), model: 'rb5000', nozzle: '4.0', count: 5, arc: 180 }] })),
    },
  })
  const ex = ([['Baseball Field', 110000], ['Soccer Field', 86000], ['Football Field', 60000], ['Softball Field', 27000]] as const).map(([name, sqft]) =>
    blankField({ name, sqft, demo: true, ...MODESTO, traffic: 'high', assumptions: ['location', 'species', 'soil', 'drainage', 'compaction', 'slopePct'] }))
  return [hammer, ...ex]
}
/** Polygon area on the earth's surface, sq ft. */
export function polyArea(p: [number, number][]) {
  if (p.length < 3) return 0
  const R = 20925524.9, rad = Math.PI / 180; let a = 0
  for (let i = 0; i < p.length; i++) { const [la1, lo1] = p[i], [la2, lo2] = p[(i + 1) % p.length]; a += (lo2 - lo1) * rad * (2 + Math.sin(la1 * rad) + Math.sin(la2 * rad)) }
  return Math.abs((a * R * R) / 2)
}
