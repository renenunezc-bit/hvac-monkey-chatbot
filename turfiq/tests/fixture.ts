import { addDays } from '../src/engine/dates'
import { normalizeOpenMeteo } from '../src/engine/openmeteo'
import type { Field, Weather } from '../src/engine/types'

export interface Opt { today?: string; eto?: number; tmax?: number; tmin?: number; soil?: number | null; rain?: Record<number, [number, number]>; wind?: number }
/** Builds a reply in the documented Open-Meteo shape. Test data only - never shipped in the app. */
export function omReply(o: Opt = {}) {
  const today = o.today ?? '2026-07-15', days = Array.from({ length: 46 }, (_, i) => addDays(today, i - 30))
  const r = (i: number) => o.rain?.[i - 30] ?? [0, 0]
  const hours = days.flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`))
  const f = (v: number | null) => hours.map(() => v)
  return {
    latitude: 37.64, longitude: -121, timezone: 'America/Los_Angeles',
    current: { time: `${today}T06:00`, temperature_2m: o.tmin ?? 60, relative_humidity_2m: 60, precipitation: 0, weather_code: 0, wind_speed_10m: 4, wind_direction_10m: 315 },
    hourly: { time: hours, temperature_2m: f(o.tmax ?? 90), relative_humidity_2m: f(50), precipitation: hours.map((_, i) => r(Math.floor(i / 24))[0] / 24), precipitation_probability: hours.map((_, i) => r(Math.floor(i / 24))[1]), wind_speed_10m: f(5), shortwave_radiation: f(300), soil_temperature_0cm: f(o.soil === undefined ? 72 : o.soil), soil_temperature_6cm: f(o.soil === undefined ? 72 : o.soil), soil_temperature_18cm: f(70), soil_temperature_54cm: f(68) },
    daily: { time: days, weather_code: days.map(() => 0), temperature_2m_max: days.map(() => o.tmax ?? 90), temperature_2m_min: days.map(() => o.tmin ?? 60), precipitation_sum: days.map((_, i) => r(i)[0]), precipitation_probability_max: days.map((_, i) => r(i)[1]), et0_fao_evapotranspiration: days.map(() => o.eto ?? 0.25), wind_speed_10m_max: days.map(() => o.wind ?? 8), shortwave_radiation_sum: days.map(() => 25), sunrise: days.map((d) => `${d}T06:00`), sunset: days.map((d) => `${d}T20:00`) },
  }
}
export const wx = (o: Opt = {}): Weather => normalizeOpenMeteo(omReply(o), '2026-07-15T13:00:00Z')
export const field = (p: Partial<Field> = {}): Field => ({
  id: 'f1', name: 'Test', use: 'athletic', lat: 37.64, lon: -121, sqft: 5000, species: 'cbermuda', soil: 'loam', sun: 'full', drainage: 'good', slopePct: 1, compaction: 'low', traffic: 'moderate', soilTest: {}, events: [], assumptions: [],
  irrigation: { psi: 45, gpmAvailable: 30, confirmed: { pressure: true, flow: true, arcs: true, pr: true }, stations: [1, 2, 3].map((n) => ({ id: 's' + n, name: 'Station ' + n, spacing: 25, rowSpacing: 25, heads: [{ id: 'h' + n, model: 'rb5000', nozzle: '4.0', count: 5, arc: 180 }] })) }, ...p,
})
