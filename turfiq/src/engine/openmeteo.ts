import { sum } from './dates'
import type { Weather, WxDay, WxHour } from './types'
export const openMeteoUrl = (lat: number, lon: number) =>
  'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4), timezone: 'auto', past_days: '30', forecast_days: '16',
    temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', precipitation_unit: 'inch',
    current: 'temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m',
    hourly: 'temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m,shortwave_radiation,soil_temperature_0cm,soil_temperature_6cm,soil_temperature_18cm,soil_temperature_54cm',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration,wind_speed_10m_max,shortwave_radiation_sum,sunrise,sunset',
  }).toString()

const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null)
/** Turns an Open-Meteo reply into TurfIQ's weather shape. Missing values stay null; only soil temperature is estimated, and it is flagged. */
export function normalizeOpenMeteo(j: any, fetchedAt = new Date().toISOString()): Weather {
  if (!j?.daily?.time || !j?.hourly?.time || !j?.current) throw new Error('Unexpected weather response')
  const H = j.hourly, D = j.daily, C = j.current
  const at = (k: string, i: number) => num(H[k]?.[i])
  const hourly: WxHour[] = H.time.map((time: string, i: number) => ({
    time, tempF: at('temperature_2m', i), rh: at('relative_humidity_2m', i), precip: at('precipitation', i), prob: at('precipitation_probability', i), wind: at('wind_speed_10m', i), rad: at('shortwave_radiation', i),
    st0: at('soil_temperature_0cm', i), st6: at('soil_temperature_6cm', i), st18: at('soil_temperature_18cm', i), st54: at('soil_temperature_54cm', i),
  }))
  const soilBy = new Map<string, number[]>()
  for (const h of hourly) if (h.st6 != null) { const k = h.time.slice(0, 10); soilBy.set(k, [...(soilBy.get(k) ?? []), h.st6]) }
  const daily: WxDay[] = D.time.map((date: string, i: number) => {
    const s = soilBy.get(date), v = (k: string) => num(D[k]?.[i])
    return { date, tmax: v('temperature_2m_max'), tmin: v('temperature_2m_min'), precip: v('precipitation_sum'), prob: v('precipitation_probability_max'), eto: v('et0_fao_evapotranspiration'), wind: v('wind_speed_10m_max'), rad: v('shortwave_radiation_sum'), sunrise: D.sunrise?.[i], sunset: D.sunset?.[i], code: v('weather_code'), soil: s && s.length >= 12 ? sum(s) / s.length : null, etoSource: 'model' as const }
  })
  // where the model gives no soil temperature, use the 7-day mean air temperature (a common field approximation)
  daily.forEach((d, i) => {
    if (d.soil != null) return
    const w = daily.slice(Math.max(0, i - 6), i + 1).filter((x) => x.tmax != null && x.tmin != null)
    if (w.length >= 3) { d.soil = sum(w.map((x) => (x.tmax! + x.tmin!) / 2)) / w.length; d.soilEstimated = true }
  })
  const today = String(C.time).slice(0, 10)
  const hr = [...hourly].reverse().find((h) => h.time <= C.time && h.st6 != null)
  return {
    lat: j.latitude, lon: j.longitude, tz: j.timezone, today, fetchedAt,
    current: { time: C.time, tempF: num(C.temperature_2m), rh: num(C.relative_humidity_2m), wind: num(C.wind_speed_10m), windDir: num(C.wind_direction_10m), precip: num(C.precipitation), code: num(C.weather_code), soil: hr?.st6 ?? null },
    hourly, daily, alerts: [], sources: ['Open-Meteo'], problems: [],
  }
}
/** Growing degree days, average method. */
export const gdd = (days: WxDay[], base: number) => sum(days.filter((d) => d.tmax != null && d.tmin != null).map((d) => Math.max(0, (d.tmax! + d.tmin!) / 2 - base)))
