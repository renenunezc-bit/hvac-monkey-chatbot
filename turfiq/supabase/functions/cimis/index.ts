import { Fail, requireMember, serve } from '../_shared/web.ts'
/** Daily reference ET from CIMIS for a map point. The app key stays on the server. */
serve(async (req) => {
  await requireMember(req)
  const key = Deno.env.get('CIMIS_APP_KEY'); if (!key) throw new Fail('CIMIS is not set up yet.', 503)
  const { lat, lon, from, to } = await req.json(), day = /^\d{4}-\d{2}-\d{2}$/
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !day.test(from) || !day.test(to)) throw new Fail('Bad request.')
  const r = await fetch('https://et.water.ca.gov/api/data?' + new URLSearchParams({ appKey: key, targets: `lat=${lat.toFixed(4)},lng=${lon.toFixed(4)}`, startDate: from, endDate: to, dataItems: 'day-asce-eto', unitOfMeasure: 'E' }), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(25_000) })
  if (!r.ok) throw new Fail('CIMIS did not answer.', 502)
  // deno-lint-ignore no-explicit-any
  const j: any = await r.json()
  // deno-lint-ignore no-explicit-any
  return { days: (j?.Data?.Providers ?? []).flatMap((p: any) => p.Records ?? []).map((x: any) => { const v = x.DayAsceEto?.Value; return { date: x.Date, eto: v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v) } }) }
})
