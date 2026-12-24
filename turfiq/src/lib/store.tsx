import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { PRODUCTS, type Product } from '../data/products'
import { fieldAlerts, urgency, type Alert } from '../engine/alerts'
import { localToday } from '../engine/dates'
import type { Establishment } from '../engine/establish'
import type { Msg } from '../engine/msg'
import { healthScore, recommend, type Recommendation } from '../engine/recommend'
import { emptyLogs, type Field, type FieldLogs, type Weather } from '../engine/types'
import { db, save, type Kind } from './db'
import { demoFields } from './demo'
import { getPrefs } from './prefs'
import { ageMin, cachedWeather, fetchWeather, wxKey } from './weather'
import { workspace } from './db'

export interface Org { id: 'org'; name?: string; logo?: string; people: string[]; preparedBy?: string; waterRate?: Field['waterRate'] }
export interface PhotoRec { id: string; fieldId: string; date: string; tag: 'before' | 'after' | 'diagnosis' | 'condition'; caption?: string; color?: { green: number; yellow: number; brown: number; dgci: number | null }; ai?: any }
export interface FieldView { field: Field; logs: FieldLogs; wx: Weather | null; wxState: 'ok' | 'loading' | 'error' | 'nolocation'; today: string; rec: Recommendation; est: Establishment | null; alerts: Alert[]; health: ReturnType<typeof healthScore>; urgency: { score: number; why: Msg[] } }
interface Data { ready: boolean; views: FieldView[]; active: FieldView | null; setActive: (id: string) => void; products: Product[]; photos: PhotoRec[]; org: Org; absences: any[]; refresh: () => Promise<void>; refreshing: boolean; alerts: Alert[] }
const Ctx = createContext<Data | null>(null)
export const useData = () => useContext(Ctx)!
const LOG: Partial<Record<Kind, keyof FieldLogs>> = { irrigation: 'irrigation', moisture: 'moisture', observation: 'observations', fert: 'fert', assessment: 'assessments', expense: 'expenses', task: 'tasks' }

export function DataProvider({ children }: { children: ReactNode }) {
  const rows = useLiveQuery(() => db.records.toArray(), [])
  const [wx, setWx] = useState<Record<string, Weather | 'loading' | 'error'>>({})
  const [activeId, setActiveId] = useState(localStorage.getItem('turfiq.field') ?? '')
  const [refreshing, setRefreshing] = useState(false)
  const [tick, setTick] = useState(0)
  const seeded = useRef(false)

  useEffect(() => { // first run on this device: load the editable demonstration fields
    if (!rows || rows.length || seeded.current || workspace() !== 'local') return
    seeded.current = true
    db.meta.get('demo').then(async (d) => { if (d) return; await db.meta.put({ k: 'demo', v: 1 }); for (const f of demoFields().reverse()) { const id = await save('field', f); if (f.name === 'Hammer Throw') await save('observation', { id: '', fieldId: id, date: localToday(), kind: 'standing', note: 'Example entry: standing water in low areas' }) } })
  }, [rows])

  const live = useMemo(() => (rows ?? []).filter((r) => !r.deleted), [rows])
  const fields = useMemo(() => live.filter((r) => r.kind === 'field').sort((a, b) => a.data.name.localeCompare(b.data.name)).map((r) => r.data as Field), [live])
  const keys = useMemo(() => [...new Map(fields.filter((f) => f.lat != null && f.lon != null).map((f) => [wxKey(f.lat!, f.lon!), [f.lat!, f.lon!] as const])).entries()], [fields])
  const keyStr = keys.map((k) => k[0]).join('|')

  const load = useCallback(async (force: boolean) => {
    await Promise.all(keys.map(async ([k, [lat, lon]]) => {
      const c = await cachedWeather(lat, lon)
      if (c) setWx((w) => ({ ...w, [k]: c })); else setWx((w) => ({ ...w, [k]: w[k] && w[k] !== 'error' ? w[k] : 'loading' }))
      if (!force && c && ageMin(c) < 60) return
      try { const f = await fetchWeather(lat, lon); setWx((w) => ({ ...w, [k]: f })) } catch { if (!c) setWx((w) => ({ ...w, [k]: 'error' })) }
    }))
    // eslint-disable-next-line
  }, [keyStr])
  useEffect(() => {
    load(false)
    const id = setInterval(() => { load(false); setTick((x) => x + 1) }, 10 * 60000), vis = () => { if (!document.hidden) { load(false); setTick((x) => x + 1) } }
    document.addEventListener('visibilitychange', vis); addEventListener('online', vis)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); removeEventListener('online', vis) }
  }, [load])
  const refresh = useCallback(async () => { setRefreshing(true); await load(true); setRefreshing(false) }, [load])

  const views = useMemo(() => {
    void tick
    const by = new Map<string, FieldLogs>()
    for (const r of live) { const k = LOG[r.kind]; if (!k || !r.data.fieldId) continue; let l = by.get(r.data.fieldId); if (!l) by.set(r.data.fieldId, (l = emptyLogs())); (l[k] as any[]).push(r.data) }
    return fields.map((field): FieldView => {
      const w = field.lat != null && field.lon != null ? wx[wxKey(field.lat, field.lon)] : undefined
      const weather = w && typeof w === 'object' ? w : null
      const today = localToday(weather?.tz), logs = by.get(field.id) ?? emptyLogs()
      const wxNow = weather && weather.today !== today ? { ...weather, today } : weather
      const rec = recommend(field, wxNow, logs, today), alerts = fieldAlerts(field, wxNow, logs, rec, today)
      return { field, logs, wx: wxNow, wxState: field.lat == null ? 'nolocation' : weather ? 'ok' : w === 'error' ? 'error' : 'loading', today, rec, est: rec.est, alerts, health: healthScore(field, wxNow, logs, today, rec), urgency: urgency(alerts, rec) }
    })
  }, [fields, live, wx, tick])

  const value: Data = {
    ready: !!rows, views, active: views.find((v) => v.field.id === activeId) ?? views.find((v) => v.field.name === 'Hammer Throw') ?? views[0] ?? null,
    setActive: (id) => { localStorage.setItem('turfiq.field', id); setActiveId(id) },
    products: [...PRODUCTS, ...live.filter((r) => r.kind === 'product').map((r) => r.data as Product)].filter((p, i, a) => a.findLastIndex((x) => x.id === p.id) === i),
    photos: live.filter((r) => r.kind === 'photo').map((r) => r.data as PhotoRec).sort((a, b) => b.date.localeCompare(a.date)),
    org: (live.find((r) => r.kind === 'org')?.data as Org) ?? { id: 'org', people: [] },
    absences: live.filter((r) => r.kind === 'absence').map((r) => r.data),
    refresh, refreshing, alerts: views.flatMap((v) => v.alerts).filter((a) => !getPrefs().muted.includes(a.kind)),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
