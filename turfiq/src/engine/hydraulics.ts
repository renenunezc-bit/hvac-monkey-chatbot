import { nozzleNames, sprinkler, type Row } from '../data/sprinklers'
import { clamp, sum } from './dates'
import { m, q, type Msg } from './msg'
import type { Field, HeadGroup, IrrigationSystem, Station } from './types'

export type Basis = 'chart' | 'estimated' | 'matched' | 'user' | 'none'
export interface HeadPerf { gpm: number | null; radius: number | null; psi: number | null; basis: Basis }

/** Flow through a fixed orifice varies with the square root of pressure; radius is interpolated between chart rows. */
export function nozzleAt(rows: Row[], psi: number): { gpm: number; radius: number; exact: boolean } {
  const hit = rows.find((r) => r[0] === psi)
  if (hit) return { gpm: hit[2], radius: hit[1], exact: true }
  const near = rows.reduce((a, b) => (Math.abs(b[0] - psi) < Math.abs(a[0] - psi) ? b : a))
  const gpm = near[2] * Math.sqrt(psi / near[0])
  const lo = [...rows].reverse().find((r) => r[0] < psi), hi = rows.find((r) => r[0] > psi)
  const radius = lo && hi ? lo[1] + ((hi[1] - lo[1]) * (psi - lo[0])) / (hi[0] - lo[0]) : near[1]
  return { gpm, radius, exact: false }
}

export function headPerf(h: HeadGroup, sys: IrrigationSystem): HeadPerf {
  const sp = sprinkler(h.model)
  const psi = h.psi ?? sys.psi ?? null
  if (h.gpm) return { gpm: h.gpm, radius: h.radius ?? null, psi, basis: 'user' }
  if (sp.matched && sp.matched.radius[h.nozzle]) {
    const r = h.radius ?? sp.matched.radius[h.nozzle]
    return { gpm: (sp.matched.pr * r * r * (h.arc / 360)) / 96.25, radius: r, psi, basis: 'matched' }
  }
  const rows = sp.nozzles[h.nozzle]
  if (!rows?.length) return { gpm: null, radius: h.radius ?? null, psi, basis: 'none' }
  const n = nozzleAt(rows, psi ?? sp.bestPsi)
  return { gpm: n.gpm, radius: h.radius ?? n.radius, psi, basis: n.exact && psi != null ? 'chart' : 'estimated' }
}

/** Precipitation rate of one head: 96.25 x GPM x (360/arc) / (head spacing x row spacing). */
export const headPR = (gpm: number, arc: number, s: number, l: number) => (96.25 * gpm * (360 / arc)) / (s * l)
/** Water velocity in a pipe, ft/s. */
export const velocity = (gpm: number, idIn: number) => (0.4085 * gpm) / (idIn * idIn)
/** Inside diameters of Schedule 40 PVC by nominal size. */
export const SCH40: Record<string, number> = { '0.75': 0.824, '1': 1.049, '1.25': 1.38, '1.5': 1.61, '2': 2.067, '2.5': 2.469, '3': 3.068 }

export interface StationCalc {
  station: Station
  gpm: number | null
  pr: number | null // in/hr
  prBasis: 'catchcan' | 'spacing' | 'area' | 'none'
  du: number | null
  heads: (HeadPerf & { group: HeadGroup; pr: number | null })[]
  problems: { level: 'critical' | 'warn' | 'info'; msg: Msg }[]
}

export function calcStation(st: Station, sys: IrrigationSystem, field?: Pick<Field, 'width' | 'length' | 'slopePct'>): StationCalc {
  const problems: StationCalc['problems'] = []
  const heads = st.heads.map((g) => {
    const p = headPerf(g, sys)
    return { ...p, group: g, pr: p.gpm && st.spacing > 0 && st.rowSpacing > 0 && g.arc > 0 ? headPR(p.gpm, g.arc, st.spacing, st.rowSpacing) : null }
  })
  const complete = heads.length > 0 && heads.every((h) => h.gpm != null)
  const gpm = complete ? sum(heads.map((h) => h.gpm! * h.group.count)) : null
  let pr: number | null = null, prBasis: StationCalc['prBasis'] = 'none'
  if (st.measuredPR) { pr = st.measuredPR; prBasis = 'catchcan' }
  else if (gpm && st.areaSqFt) { pr = (96.25 * gpm) / st.areaSqFt; prBasis = 'area' }
  else if (complete && heads.every((h) => h.pr != null)) {
    const n = sum(heads.map((h) => h.group.count))
    pr = sum(heads.map((h) => h.pr! * h.group.count)) / n; prBasis = 'spacing'
  }
  if (!complete && !st.measuredPR) problems.push({ level: 'warn', msg: m('No flow figure for one or more heads. Enter GPM from the nozzle chart or run a catch-can test.') })

  if (gpm && sys.gpmAvailable) {
    if (gpm > sys.gpmAvailable) problems.push({ level: 'critical', msg: m('This station needs {need} but only {have} is available. Heads will not reach full pressure. Use smaller nozzles or split the station.', { need: q(gpm, 'gpm', 1), have: q(sys.gpmAvailable, 'gpm', 1) }) })
    else if (gpm > sys.gpmAvailable * 0.9) problems.push({ level: 'warn', msg: m('This station uses over 90% of available flow. Leave a margin for pressure swings.') })
  }
  const id = sys.pipeSizeIn ? SCH40[String(sys.pipeSizeIn)] : undefined
  if (gpm && id) {
    const v = velocity(gpm, id)
    if (v > 5) problems.push({ level: v > 7 ? 'critical' : 'warn', msg: m('About {gpm} through a {size}-inch pipe moves at {v} ft per second. The usual design limit is 5. Expect pressure loss at the far heads and water hammer.', { gpm: q(gpm, 'gpm', 1), size: String(sys.pipeSizeIn), v: v.toFixed(1) }) })
  }
  for (const h of heads) {
    const sp = sprinkler(h.group.model), name = `${sp.name} ${h.group.nozzle}`
    if (h.psi != null && sp.kind !== 'custom') {
      if (h.psi < sp.minPsi) problems.push({ level: 'critical', msg: m('{name}: {psi} is below the {min} minimum. Expect short throw, large drops and dry rings.', { name, psi: q(h.psi, 'psi'), min: q(sp.minPsi, 'psi') }) })
      else if (h.psi > sp.maxPsi) problems.push({ level: 'warn', msg: m('{name}: {psi} is above the {max} maximum. Expect misting and drift. Add pressure regulation.', { name, psi: q(h.psi, 'psi'), max: q(sp.maxPsi, 'psi') }) })
      else if (h.psi < sp.bestPsi * 0.8) problems.push({ level: 'info', msg: m('{name}: {psi} works, but coverage is better near {best}.', { name, psi: q(h.psi, 'psi'), best: q(sp.bestPsi, 'psi') }) })
    }
    const fixed = sp.fixedArc?.[h.group.nozzle]
    if (fixed && fixed !== h.group.arc) problems.push({ level: 'warn', msg: m('{name} only sprays {arc} degrees. Correct the arc or the nozzle.', { name, arc: fixed }) })
    if (h.radius && st.spacing) {
      if (h.radius < st.spacing * 0.95) problems.push({ level: 'warn', msg: m('Heads throw {r} but sit {s} apart, so spray does not reach head to head. Expect dry spots.', { r: q(h.radius, 'ft'), s: q(st.spacing, 'ft') }) })
      else if (h.radius > st.spacing * 1.5) problems.push({ level: 'warn', msg: m('Heads throw {r} but sit only {s} apart. Heavy overlap wets some areas more than others, and spray may land off the field.', { r: q(h.radius, 'ft'), s: q(st.spacing, 'ft') }) })
    }
  }
  const prs = heads.map((h) => h.pr).filter((x): x is number => x != null)
  if (prs.length > 1 && Math.max(...prs) / Math.min(...prs) > 1.15) problems.push({ level: 'warn', msg: m('Heads on this station apply water at different rates ({lo} to {hi}). Match nozzles to arcs, for example half the GPM on a half circle.', { lo: q(Math.min(...prs), 'inhr', 2), hi: q(Math.max(...prs), 'inhr', 2) }) })
  const kinds = new Set(st.heads.map((h) => sprinkler(h.model).kind))
  if (kinds.has('spray') && kinds.size > 1) problems.push({ level: 'critical', msg: m('Spray heads and rotors share this station. Sprays apply water 2 to 4 times faster. Split them.') })
  if (st.measuredDU != null && st.measuredDU < 0.6) problems.push({ level: 'warn', msg: m('Catch-can uniformity is {du}. Fix tilted, clogged or mismatched heads before adding run time.', { du: q(st.measuredDU * 100, 'pct') }) })
  void field
  return { station: st, gpm, pr, prBasis, du: st.measuredDU ?? null, heads, problems }
}

/** Catch-can test: volumes in ml, can opening in sq in, run time in minutes. */
export function catchCan(mls: number[], openingSqIn: number, minutes: number) {
  const v = mls.filter((x) => x >= 0 && Number.isFinite(x)).sort((a, b) => a - b)
  if (v.length < 4 || openingSqIn <= 0 || minutes <= 0) return null
  const avg = sum(v) / v.length
  const low = v.slice(0, Math.max(1, Math.round(v.length / 4)))
  return { avgMl: avg, du: avg ? clamp(sum(low) / low.length / avg, 0, 1) : 0, pr: ((avg / 16.387) / openingSqIn) * (60 / minutes), n: v.length }
}
export { nozzleNames }
