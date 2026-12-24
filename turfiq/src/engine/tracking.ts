import { addDays, sum } from './dates'
import type { Field, FieldLogs } from './types'
export const GAL_PER = { gal: 1, kgal: 1000, ccf: 748.05, m3: 264.172 } as const
export const waterCost = (gal: number, f: Pick<Field, 'waterRate'>) => (f.waterRate ? (gal / GAL_PER[f.waterRate.unit]) * f.waterRate.price : null)
export const galBetween = (logs: FieldLogs, from: string, to: string, kind: 'applied' | 'skipped' = 'applied') => sum(logs.irrigation.filter((l) => l.kind === kind && l.date >= from && l.date <= to).map((l) => l.gallons))
export function usage(f: Field, logs: FieldLogs, today: string) {
  const g = (n: number) => galBetween(logs, addDays(today, -(n - 1)), today)
  const year = addDays(today, -364)
  const saved = galBetween(logs, year, today, 'skipped')
  const fert = sum(logs.fert.filter((x) => x.date >= year && x.date <= today).map((x) => x.cost ?? 0)) + sum(logs.expenses.filter((x) => x.category === 'fertilizer' && x.date >= year && x.date <= today).map((x) => x.amount))
  const cat = (c: string) => sum(logs.expenses.filter((x) => x.category === c && x.date >= year && x.date <= today).map((x) => x.amount))
  const other = cat('labor') + cat('equipment') + cat('repair') + cat('other')
  const seed = cat('seed'), water = waterCost(g(365), f), total = (water ?? 0) + fert + seed + other
  return { day: g(1), week: g(7), month: g(30), year: g(365), saved, savedCost: waterCost(saved, f), water, fert, seed, other, total, perSqft: f.sqft ? total / f.sqft : 0 }
}
/** 12 calendar months ending this month. */
export function monthly(logs: FieldLogs, today: string) {
  const out: { key: string; gallons: number; rating: number | null }[] = []
  let y = Number(today.slice(0, 4)), mo = Number(today.slice(5, 7))
  for (let i = 0; i < 12; i++) {
    const key = `${y}-${String(mo).padStart(2, '0')}`
    const r = logs.assessments.filter((a) => a.date.startsWith(key)).map((a) => ((a.density + a.color + a.coverage + a.weeds) / 20) * 100)
    out.unshift({ key, gallons: sum(logs.irrigation.filter((l) => l.kind === 'applied' && l.date.startsWith(key)).map((l) => l.gallons)), rating: r.length ? sum(r) / r.length : null })
    if (--mo === 0) { mo = 12; y-- }
  }
  return out
}
