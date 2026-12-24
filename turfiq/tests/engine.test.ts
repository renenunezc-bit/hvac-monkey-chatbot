import { describe, expect, it } from 'vitest'
import { absencePlan } from '../src/engine/absence'
import { fieldAlerts } from '../src/engine/alerts'
import { annualPlan, fitAround } from '../src/engine/calendar'
import { addDays } from '../src/engine/dates'
import { scoreCauses } from '../src/engine/diagnose'
import { establishment, stagePlan, tempFactor } from '../src/engine/establish'
import { fertAdvice, fertCalc, fertWarnings } from '../src/engine/fert'
import { calcStation, catchCan, headPR, nozzleAt } from '../src/engine/hydraulics'
import { recommend } from '../src/engine/recommend'
import { rankSeed, seedCalc } from '../src/engine/seed'
import { usage, waterCost } from '../src/engine/tracking'
import { emptyLogs, type Observation } from '../src/engine/types'
import { buildProgram, cycleSoak, gallonsFor, runtimeMin, runtimeMultiplier, soilStore, turfET, waterBalance } from '../src/engine/water'
import { PRODUCTS } from '../src/data/products'
import { sprinkler } from '../src/data/sprinklers'
import { field, wx } from './fixture'

const T = '2026-07-15'
const obs = (kind: Observation['kind'], date: string): Observation => ({ id: kind + date, fieldId: 'f1', date, kind })

describe('published formulas', () => {
  it('turf ET, gallons and run time', () => {
    expect(turfET(0.25, 0.6)).toBeCloseTo(0.15)
    expect(gallonsFor(1, 5000)).toBeCloseTo(3115)
    expect(runtimeMin(0.5, 1)).toBe(30)
    expect(runtimeMultiplier(0.7)).toBeCloseTo(1.2195, 3)
  })
  it('head precipitation rate doubles for a half circle', () => {
    expect(headPR(4.01, 360, 25, 25)).toBeCloseTo(0.6175, 3)
    expect(headPR(4.01, 180, 25, 25)).toBeCloseTo(1.2351, 3)
  })
  it('square-root pressure law agrees with the published 5000 #4 rows', () => {
    const at35 = nozzleAt([[45, 42, 4.01]], 35)
    expect(Math.abs(at35.gpm - 3.5) / 3.5).toBeLessThan(0.02)
    expect(nozzleAt(sprinkler('rb5000').nozzles['4.0'], 45)).toEqual({ gpm: 4.01, radius: 42, exact: true })
  })
  it('catch-can maths', () => {
    const c = catchCan([20, 20, 20, 10], 10, 15)!
    expect(c.pr).toBeCloseTo((17.5 / 16.387 / 10) * 4, 4)
    expect(c.du).toBeCloseTo(10 / 17.5, 3)
    expect(catchCan([1, 2], 10, 15)).toBeNull()
  })
})

describe('hydraulic warnings', () => {
  const levels = (f = field()) => calcStation(f.irrigation.stations[0], f.irrigation, f).problems.map((p) => p.msg.t)
  it('flags too little flow and a small pipe', () => {
    const f = field(); f.irrigation.gpmAvailable = 12; f.irrigation.pipeSizeIn = 1
    const t = levels(f)
    expect(t.some((x) => x.includes('is available'))).toBe(true)
    expect(t.some((x) => x.includes('inch pipe'))).toBe(true)
  })
  it('flags low pressure, mixed arcs and mixed head types', () => {
    const f = field(); f.irrigation.psi = 20
    f.irrigation.stations[0].heads.push({ id: 'x', model: 'rb5000', nozzle: '4.0', count: 1, arc: 90 }, { id: 'y', model: 'spray', nozzle: '15H', count: 1, arc: 180 })
    const t = levels(f)
    expect(t.some((x) => x.includes('minimum'))).toBe(true)
    expect(t.some((x) => x.includes('different rates'))).toBe(true)
    expect(t.some((x) => x.includes('share this station'))).toBe(true)
  })
  it('never invents a flow for an unlisted nozzle', () => {
    const f = field(); f.irrigation.stations[0].heads[0].nozzle = '9.9'
    expect(calcStation(f.irrigation.stations[0], f.irrigation, f).pr).toBeNull()
  })
})

describe('water balance and verdicts', () => {
  it('stays within storage and refills with rain', () => {
    const b = waterBalance(field(), wx({ rain: { [-1]: [3, 100] } }), emptyLogs())
    expect(b.depletion).toBe(0); expect(b.anchor).toBe('rain')
    const dry = waterBalance(field(), wx(), emptyLogs())
    expect(dry.depletion).toBeLessThanOrEqual(dry.taw); expect(dry.anchored).toBe(false)
  })
  const logs = (pct: number) => ({ ...emptyLogs(), moisture: [{ id: 'm', fieldId: 'f1', date: T, pct, source: 'probe' as const }] })
  it('WATER TODAY when half used, and applies losses once', () => {
    const r = recommend(field(), wx(), logs(45), T)
    expect(r.verdict).toBe('WATER TODAY')
    expect(r.net).toBeCloseTo(soilStore(field()).taw * 0.55, 3)
    expect(r.gross).toBeCloseTo(r.net / 0.75, 3)
    expect(r.gallons).toBeCloseTo(r.runs.reduce((s, x) => s + x.calc.gpm! * x.plan!.minutes, 0), 3)
    const mins = r.runs[0].plan!.minutes, want = (r.gross / 1.2351) * 60
    expect(Math.abs(mins - want)).toBeLessThan(3)
    expect(r.final).toBe(true)
  })
  it('with a catch-can test, only uniformity is applied', () => {
    const f = field(); f.irrigation.stations.forEach((s) => { s.measuredPR = 0.8; s.measuredDU = 0.7 })
    const r = recommend(f, wx(), logs(45), T)
    expect(r.gross).toBeCloseTo(r.net * runtimeMultiplier(0.7), 3)
  })
  it('SKIP when wet, RAIN DELAY when rain is coming, REDUCE on partial rain', () => {
    expect(recommend(field(), wx(), logs(90), T).verdict).toBe('SKIP WATERING')
    expect(recommend(field(), wx({ rain: { 0: [2, 90], 1: [1, 90] } }), logs(45), T).verdict).toBe('RAIN DELAY')
    expect(recommend(field(), wx({ rain: { 1: [0.5, 100] } }), logs(45), T).verdict).toBe('REDUCE WATERING')
  })
  it('CHECK SOIL MOISTURE with no weather or nothing to confirm the estimate', () => {
    expect(recommend(field(), null, emptyLogs(), T).verdict).toBe('CHECK SOIL MOISTURE')
    expect(recommend(field(), wx(), emptyLogs(), T).verdict).toBe('CHECK SOIL MOISTURE')
  })
  it('RESUME when paused and dry; SKIP on standing water or freeze', () => {
    expect(recommend(field({ paused: { since: '2026-07-01', reason: 'rain' } }), wx(), logs(45), T).verdict).toBe('RESUME IRRIGATION')
    expect(recommend(field(), wx(), { ...logs(20), observations: [obs('standing', T)] }, T).verdict).toBe('SKIP WATERING')
    expect(recommend(field(), wx({ tmin: 28 }), logs(20), T).verdict).toBe('SKIP WATERING')
  })
  it('is not final until pressure, flow, arcs and rate are confirmed', () => {
    const f = field(); f.irrigation.confirmed.arcs = false
    const r = recommend(f, wx(), logs(45), T)
    expect(r.final).toBe(false); expect(r.missing).toHaveLength(1)
  })
  it('cycle and soak limits surface water; program ends by the deadline', () => {
    const c = cycleSoak(30, 1.2, 0.1, 0.2)
    expect(c.cycles).toBeGreaterThan(1); expect((c.perCycle / 60) * (1.2 - 0.1)).toBeLessThanOrEqual(0.21)
    const p = buildProgram('A', [{ station: '1', minutes: 10 }, { station: '2', minutes: 10 }], 3, 60, 3, '06:00', 'x')
    expect(p.starts).toEqual(['03:20', '04:30', '05:40'])
  })
})

describe('establishment', () => {
  const seeded = (date: string) => field({ species: 'hbermuda', seeding: { date, species: 'prg', seedbed: 'surface' } })
  it('temperature response', () => { expect(tempFactor('prg', 38)).toBe(0); expect(tempFactor('prg', 58)).toBe(1); expect(tempFactor('prg', 45)).toBeCloseTo(0.5) })
  it('germinates in 5-10 days in warm soil and about twice as long at 45F', () => {
    const w = establishment(seeded('2026-10-10'), wx({ today: '2026-10-12', soil: 60 }), emptyLogs(), '2026-10-12')!
    expect(w.window).toEqual({ from: '2026-10-15', to: '2026-10-20' }); expect(w.stage).toBe(2)
    const c = establishment(seeded('2026-10-10'), wx({ today: '2026-10-12', soil: 45 }), emptyLogs(), '2026-10-12')!
    expect(c.window).toEqual({ from: '2026-10-20', to: '2026-10-30' })
  })
  it('gives no date when soil is too cold', () => { expect(establishment(seeded('2026-12-20'), wx({ today: '2026-12-22', soil: 39 }), emptyLogs(), '2026-12-22')!.window).toBeNull() })
  it('observations beat the model both ways', () => {
    const f = seeded('2026-10-01'), w = wx({ today: '2026-10-12', soil: 60 })
    expect(establishment(f, w, emptyLogs(), '2026-10-12')!.stage).toBe(3)
    expect(establishment(f, w, { ...emptyLogs(), observations: [obs('none', '2026-10-12')] }, '2026-10-12')!.stage).toBe(2)
    const s = establishment(seeded('2026-10-10'), wx({ today: '2026-10-14', soil: 60 }), { ...emptyLogs(), observations: [obs('sprouts', '2026-10-14')] }, '2026-10-14')!
    expect(s.stage).toBe(3); expect(s.observed).toBe('sprouts')
  })
  it('moves from frequent light cycles to infrequent deeper ones', () => {
    const f = seeded('2026-10-10'), p = [2, 3, 4, 5].map((s) => stagePlan(f, s as 2, 0.2, 5, emptyLogs(), T))
    expect(p[0].cyclesPerDay).toBeGreaterThan(p[1].cyclesPerDay)
    expect(p[2].everyDays).toBeGreaterThan(1)
    expect(p[3].netPerCycle).toBeGreaterThan(p[0].netPerCycle)
  })
  it('dry and washout reports change the plan', () => {
    const f = seeded('2026-10-10'), a = stagePlan(f, 2, 0.1, 5, emptyLogs(), T), d = stagePlan(f, 2, 0.1, 5, { ...emptyLogs(), observations: [obs('dry', T)] }, T)
    expect(d.netPerDay).toBeGreaterThan(a.netPerDay); expect(d.cyclesPerDay).toBeGreaterThan(a.cyclesPerDay)
  })
})

describe('fertilizer', () => {
  const p = PRODUCTS.find((x) => x.id === '21-7-14')!
  it('21-7-14 at 0.75 lb N on 86,000 sq ft', () => {
    const c = fertCalc({ ...p, price: 40 }, 0.75, 86000)!
    expect(c.per1000).toBeCloseTo(3.571, 3); expect(c.total).toBeCloseTo(307.14, 1); expect(c.bags).toBe(7); expect(c.cost).toBe(280)
    expect(c.nTotal).toBeCloseTo(64.5); expect(c.pTotal).toBeCloseTo(21.5); expect(c.kTotal).toBeCloseTo(43)
  })
  it('no nitrogen on dormant turf; heavy rain and phosphorus warnings', () => {
    const d = '2026-12-24', f = field({ soilTest: { olsenP: 40 } }), w = wx({ today: d, soil: 48, tmax: 55, tmin: 38, rain: { 1: [1, 90] } })
    const a = fertAdvice(f, w, emptyLogs(), d, null)
    expect(a.program).toBe('dormant'); expect(a.go).toBe('no'); expect(a.nextDate).toBe('2027-04-01')
    const t = fertWarnings(f, p, 1.6, a, w, emptyLogs(), d).map((x) => x.msg.t).join('|')
    for (const s of ['burn turf', 'Heavy rain', 'enough phosphorus', 'dormant']) expect(t).toContain(s)
  })
  it('feeds bermuda in July and stops once the target is met', () => {
    expect(fertAdvice(field(), wx(), emptyLogs(), T, null).go).toBe('go')
    const logs = { ...emptyLogs(), fert: [{ id: 'a', fieldId: 'f1', date: '2026-05-01', product: 'x', n: 5, p: 0, k: 0, lbs: 1 }] }
    expect(fertAdvice(field(), wx(), logs, T, null).go).toBe('no')
  })
})

describe('seed, calendar, absence, tracking', () => {
  it('ryegrass wins for dormant bermuda; hybrid bermuda is not seedable', () => {
    const r = rankSeed({ goal: 'overseed', existing: 'hbermuda', use: 'athletic', sun: 'full', water: 'normal', soilF: 62, date: '2026-10-05', climate: 'hot' })
    expect(r[0].sp.id).toBe('prg'); expect(r.find((x) => x.sp.id === 'hbermuda')!.score).toBeLessThan(20)
    const n = rankSeed({ goal: 'new', use: 'athletic', sun: 'full', water: 'low', soilF: 80, date: '2026-06-05', climate: 'hot' })
    expect(n[0].sp.id).toContain('bermuda')
    expect(seedCalc(12, 5000, 50, 90)).toEqual({ total: 60, bags: 2, cost: 180 })
  })
  it('moves work around games and leaves recovery time', () => {
    const e = [{ id: 'g', date: '2026-05-12', name: 'Final', kind: 'game' as const }]
    expect(fitAround('2026-05-10', 7, e)).toEqual({ date: '2026-05-13', moved: true, conflict: false })
    const plan = annualPlan(field({ events: e }), '2026-01-01')
    for (const t of plan) if (t.recoveryDays) expect(t.date <= '2026-05-12' && addDays(t.date, t.recoveryDays) >= '2026-05-12' && !t.conflict).toBe(false)
  })
  it('absence: off in cool wet weather, not off for new seed in summer heat, unknown days flagged', () => {
    const f = field({ species: 'hbermuda', seeding: { date: T, species: 'prg' } }), w = wx(), e = establishment(f, w, emptyLogs(), T)
    const hot = absencePlan(f, w, emptyLogs(), e, addDays(T, 1), addDays(T, 5), T)!
    expect(hot.action).toBe('normal'); expect(hot.dryRisk).toBe('high')
    const cool = absencePlan(field(), wx({ eto: 0.03, rain: { 2: [0.4, 90] } }), { ...emptyLogs(), moisture: [{ id: 'm', fieldId: 'f1', date: T, pct: 90, source: 'probe' }] }, null, T, addDays(T, 5), T)!
    expect(cool.action).toBe('off')
    expect(absencePlan(field(), w, emptyLogs(), null, addDays(T, 10), addDays(T, 20), T)!.unknownDays).toBe(5)
  })
  it('water cost and savings', () => {
    const f = field({ waterRate: { price: 3, unit: 'ccf' } })
    expect(waterCost(7480.5, f)).toBeCloseTo(30)
    const u = usage(f, { ...emptyLogs(), irrigation: [{ id: '1', fieldId: 'f1', date: T, gallons: 1000, kind: 'applied' }, { id: '2', fieldId: 'f1', date: T, gallons: 500, kind: 'skipped' }] }, T)
    expect(u.week).toBe(1000); expect(u.saved).toBe(500)
  })
  it('alerts and symptom scoring', () => {
    const f = field(), w = wx({ tmax: 104, eto: 0.33, rain: { 1: [0.6, 80] } }), k = fieldAlerts(f, w, emptyLogs(), recommend(f, w, emptyLogs(), T), T).map((a) => a.kind)
    expect(k).toEqual(expect.arrayContaining(['heat', 'highET', 'rain']))
    expect(scoreCauses(['arcs', 'footprints'])[0].cause).toBe('coverage')
  })
})
