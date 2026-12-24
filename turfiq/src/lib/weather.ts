import { addDays, localToday } from '../engine/dates'
import { normalizeOpenMeteo, openMeteoUrl } from '../engine/openmeteo'
import type { Weather } from '../engine/types'
import { callFn, getCloud } from './cloud'
import { db } from './db'

export const wxKey = (lat: number, lon: number) => `${lat.toFixed(2)},${lon.toFixed(2)}`
const get = async (url: string, ms = 15000) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`${new URL(url).hostname} ${r.status}`); return r.json() }
const c2f = (c: number | null) => (c == null ? null : (c * 9) / 5 + 32)
const miles = (a: [number, number], b: [number, number]) => { const R = 3959, d = Math.PI / 180, x = Math.sin(((b[0] - a[0]) * d) / 2) ** 2 + Math.cos(a[0] * d) * Math.cos(b[0] * d) * Math.sin(((b[1] - a[1]) * d) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)) }

/** Nearest station reading and active alerts from the National Weather Service (NOAA). US only. */
async function nws(lat: number, lon: number, wx: Weather) {
  const p = `${lat.toFixed(4)},${lon.toFixed(4)}`
  const [al, st] = await Promise.allSettled([
    get(`https://api.weather.gov/alerts/active?point=${p}`),
    (async () => {
      const s = await get(`https://api.weather.gov/points/${p}/stations`), f = s.features?.[0]; if (!f) return null
      const o = await get(`https://api.weather.gov/stations/${f.properties.stationIdentifier}/observations/latest`), v = o.properties
      const kmh = v.windSpeed?.value ?? null
      return { station: f.properties.name as string, time: v.timestamp as string, tempF: c2f(v.temperature?.value ?? null), rh: v.relativeHumidity?.value ?? null, wind: kmh == null ? null : kmh / 1.60934, windDir: v.windDirection?.value ?? null, precip1h: v.precipitationLastHour?.value == null ? null : v.precipitationLastHour.value / 25.4, distanceMi: miles([lat, lon], [f.geometry.coordinates[1], f.geometry.coordinates[0]]) }
    })(),
  ])
  if (al.status === 'fulfilled') { wx.alerts = (al.value.features ?? []).map((a: any) => ({ id: a.id, event: a.properties.event, severity: a.properties.severity, headline: a.properties.headline, ends: a.properties.ends })); wx.sources.push('NWS / NOAA') }
  else wx.problems.push('National Weather Service alerts could not be loaded.')
  if (st.status === 'fulfilled' && st.value) wx.observed = st.value
}
/** Measured ETo from CIMIS, through the edge function that holds the app key. Replaces modeled ETo for past days. */
async function cimis(lat: number, lon: number, wx: Weather) {
  if (!getCloud().user || lat < 32 || lat > 42.1 || lon < -124.6 || lon > -114) return
  try {
    const r = await callFn<{ days: { date: string; eto: number | null }[] }>('cimis', { lat, lon, from: addDays(wx.today, -30), to: addDays(wx.today, -1) })
    let n = 0
    for (const d of r.days) { const x = wx.daily.find((y) => y.date === d.date); if (x && d.eto != null) { x.eto = d.eto; x.etoSource = 'cimis'; n++ } }
    if (n) wx.sources.push('CIMIS')
  } catch { wx.problems.push('CIMIS is not connected, so past ETo is modeled by Open-Meteo.') }
}
export async function fetchWeather(lat: number, lon: number): Promise<Weather> {
  const wx = normalizeOpenMeteo(await get(openMeteoUrl(lat, lon)))
  await Promise.allSettled([nws(lat, lon, wx), cimis(lat, lon, wx)])
  await db.wx.put({ id: wxKey(lat, lon), wx }); return wx
}
/** Saved copy, with "today" moved to the real date so old forecasts are never shown as current. */
export async function cachedWeather(lat: number, lon: number): Promise<Weather | null> {
  const r = await db.wx.get(wxKey(lat, lon)); return r ? { ...r.wx, today: localToday(r.wx.tz) } : null
}
export const ageMin = (wx: Weather) => (Date.now() - Date.parse(wx.fetchedAt)) / 60000
export async function geocode(q: string) {
  const j = await get('https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name: q, count: '5', language: 'en', format: 'json' }))
  return (j.results ?? []) as { name: string; admin1?: string; country_code?: string; latitude: number; longitude: number }[]
}
