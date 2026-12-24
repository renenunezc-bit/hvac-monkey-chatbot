import type { Msg } from './msg'

export type SoilType = 'sand' | 'loamySand' | 'sandyLoam' | 'loam' | 'clayLoam' | 'siltyClay' | 'clay'
export type Level = 'low' | 'moderate' | 'high'
export type SpeciesId =
  | 'prg' | 'arg' | 'tf' | 'kbg' | 'cbermuda' | 'hbermuda' | 'ff' | 'zoysia' | 'kikuyu' | 'staug' | 'buffalo' | 'paspalum'

export interface HeadGroup {
  id: string
  model: string // sprinkler id from data/sprinklers
  nozzle: string
  count: number
  arc: number // degrees
  psi?: number // overrides the system pressure
  gpm?: number // user-entered flow per head, overrides the chart
  radius?: number // user-entered radius, ft
}
export interface Station {
  id: string
  name: string
  heads: HeadGroup[]
  spacing: number // ft between heads
  rowSpacing: number // ft between rows
  areaSqFt?: number // measured area this station covers
  measuredPR?: number // in/hr from a catch-can test
  measuredDU?: number // 0..1 lower-quarter DU from a catch-can test
  catchDate?: string
}
export interface IrrigationSystem {
  psi?: number
  gpmAvailable?: number
  pipeSizeIn?: number
  stations: Station[]
  efficiency?: number // 0..1 used only where there is no catch-can test
  confirmed: { pressure: boolean; flow: boolean; arcs: boolean; pr: boolean }
  windowEnd?: string // HH:MM irrigation must finish by
  startLimit?: string
}
export interface SoilTest {
  date?: string
  ph?: number
  olsenP?: number // ppm
  k?: number // ppm exchangeable K
  ec?: number // dS/m saturated paste
  iron?: number
  om?: number
  lab?: string
}
export interface SeedingInfo {
  date?: string
  species: SpeciesId
  variety?: string
  rate?: number // lb/1000
  seedbed?: 'surface' | 'topdressed' | 'slit' | 'verticut'
  fertilizer?: string
  use?: string
}
export interface GameEvent { id: string; date: string; end?: string; name: string; kind: 'game' | 'practice' | 'tournament' | 'event' }

export interface Field {
  id: string
  name: string
  use: 'athletic' | 'lawn' | 'commercial'
  lat?: number
  lon?: number
  locationName?: string
  boundary?: [number, number][]
  sqft: number
  length?: number
  width?: number
  species: SpeciesId
  overseed?: SpeciesId
  soil: SoilType
  sun: 'full' | 'partial' | 'shade'
  drainage: 'good' | 'fair' | 'poor'
  slopePct: number
  compaction: Level
  mowHeight?: number
  rootDepth?: number // in
  kcOverride?: number
  traffic: Level
  irrigation: IrrigationSystem
  soilTest: SoilTest
  seeding?: SeedingInfo
  events: GameEvent[]
  notes?: string
  assumptions: string[] // field keys the user has not confirmed yet
  demo?: boolean
  paused?: { since: string; reason: string } // user says the clock is off
  waterRate?: { price: number; unit: 'kgal' | 'ccf' | 'gal' | 'm3' }
  annualN?: number // target lb N /1000/yr
  color?: 'light' | 'medium' | 'dark'
}

/* ---- logged records ---- */
export interface IrrigationLog { id: string; fieldId: string; date: string; gallons: number; minutes?: number; kind: 'applied' | 'skipped'; note?: string; by?: string }
export interface MoistureReading { id: string; fieldId: string; date: string; pct: number; source: 'feel' | 'probe' | 'sensor' } // % of available water
export type ObsKind = 'none' | 'sprouts' | 'uneven' | 'dry' | 'standing' | 'washout' | 'muddy' | 'healthy' | 'fungus' | 'mowed'
export interface Observation { id: string; fieldId: string; date: string; kind: ObsKind; note?: string; by?: string }
export interface FertLog {
  id: string; fieldId: string; date: string; product: string; n: number; p: number; k: number
  lbs: number; cost?: number; slowPct?: number; by?: string; stage?: string
}
export interface Assessment { id: string; fieldId: string; date: string; density: number; color: number; coverage: number; weeds: number; note?: string; by?: string } // 1..5
export interface Expense { id: string; fieldId: string; date: string; category: 'seed' | 'fertilizer' | 'labor' | 'equipment' | 'repair' | 'other'; amount: number; note?: string }
export interface Task { id: string; fieldId: string; type: string; date: string; title: Msg; why?: Msg; done?: string; by?: string; recoveryDays?: number; custom?: boolean; note?: string }
export interface Absence { id: string; fieldId: string; start: string; end: string }

export interface FieldLogs {
  irrigation: IrrigationLog[]
  moisture: MoistureReading[]
  observations: Observation[]
  fert: FertLog[]
  assessments: Assessment[]
  expenses: Expense[]
  tasks: Task[]
}
export const emptyLogs = (): FieldLogs => ({ irrigation: [], moisture: [], observations: [], fert: [], assessments: [], expenses: [], tasks: [] })

/* ---- weather ---- */
export interface WxHour {
  time: string; tempF: number | null; rh: number | null; precip: number | null; prob: number | null
  wind: number | null; rad: number | null; st0: number | null; st6: number | null; st18: number | null; st54: number | null
}
export interface WxDay {
  date: string; tmax: number | null; tmin: number | null; precip: number | null; prob: number | null; eto: number | null
  wind: number | null; rad: number | null; sunrise?: string; sunset?: string; code: number | null
  soil: number | null; soilEstimated?: boolean; etoSource?: 'model' | 'cimis'
}
export interface WxObserved { station: string; time: string; tempF: number | null; rh: number | null; wind: number | null; windDir: number | null; precip1h: number | null; distanceMi: number }
export interface WxAlert { id: string; event: string; severity: string; headline: string; ends?: string }
export interface Weather {
  lat: number; lon: number; tz: string; today: string; fetchedAt: string
  current: { time: string; tempF: number | null; rh: number | null; wind: number | null; windDir: number | null; precip: number | null; code: number | null; soil: number | null }
  hourly: WxHour[]
  daily: WxDay[]
  observed?: WxObserved
  alerts: WxAlert[]
  sources: string[]
  problems: string[]
}
