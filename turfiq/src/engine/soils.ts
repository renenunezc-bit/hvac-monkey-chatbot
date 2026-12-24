import type { SoilType } from './types'
/**
 * Soil table used by the Irrigation Association's SWAT controller test protocol:
 * awc in/in, basic intake rate in/hr, allowable surface accumulation (in) for slopes 0-3, 4-6, 7-12, 13+ %.
 */
export const SOILS: Record<SoilType, { name: string; awc: number; intake: number; asa: [number, number, number, number] }> = {
  sand: { name: 'Sand', awc: 0.06, intake: 0.6, asa: [0.4, 0.35, 0.3, 0.25] },
  loamySand: { name: 'Loamy sand', awc: 0.08, intake: 0.5, asa: [0.36, 0.3, 0.26, 0.22] },
  sandyLoam: { name: 'Sandy loam', awc: 0.12, intake: 0.4, asa: [0.33, 0.29, 0.24, 0.2] },
  loam: { name: 'Loam', awc: 0.17, intake: 0.35, asa: [0.3, 0.25, 0.21, 0.17] },
  clayLoam: { name: 'Clay loam', awc: 0.18, intake: 0.2, asa: [0.26, 0.22, 0.18, 0.15] },
  siltyClay: { name: 'Silty clay', awc: 0.17, intake: 0.15, asa: [0.23, 0.19, 0.16, 0.13] },
  clay: { name: 'Clay', awc: 0.17, intake: 0.1, asa: [0.2, 0.15, 0.1, 0.1] },
}
export const slopeIndex = (pct: number) => (pct <= 3 ? 0 : pct <= 6 ? 1 : pct <= 12 ? 2 : 3)
/** Compaction multiplier on intake rate. An app assumption - no published constant exists. */
export const COMPACTION = { low: 1, moderate: 0.75, high: 0.5 } as const
