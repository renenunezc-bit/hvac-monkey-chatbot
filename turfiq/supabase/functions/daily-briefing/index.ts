import webpush from 'npm:web-push@3'
import { emptyLogs, fieldAlerts, normalizeOpenMeteo, openMeteoUrl, recommend, renderPlain } from '../_shared/engine.js'
import { admin, Fail, serve } from '../_shared/web.ts'
// deno-lint-ignore-file no-explicit-any
const LOG: Record<string, string> = { irrigation: 'irrigation', moisture: 'moisture', observation: 'observations', fert: 'fert', assessment: 'assessments', expense: 'expenses', task: 'tasks' }
const mins = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m }
serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET'); if (!secret || req.headers.get('x-cron-secret') !== secret) throw new Fail('Not allowed.', 401)
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)
  const db = admin(), { data: subs, error } = await db.from('push_subscriptions').select('*'); if (error) throw error
  const orgs = new Map<string, Promise<any[]>>(), sky = new Map<string, Promise<any>>(); let sent = 0
  const get = async (u: string) => { const r = await fetch(u, { signal: AbortSignal.timeout(15_000) }); if (!r.ok) throw new Error(new URL(u).hostname + ' ' + r.status); return r.json() }
  const weather = (lat: number, lon: number) => { const k = `${lat.toFixed(2)},${lon.toFixed(2)}`; if (!sky.has(k)) sky.set(k, (async () => { try { const wx = normalizeOpenMeteo(await get(openMeteoUrl(lat, lon))); try { wx.alerts = (await get(`https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`)).features.map((a: any) => ({ id: a.id, event: a.properties.event, severity: a.properties.severity, headline: a.properties.headline, ends: a.properties.ends })) } catch { /* outside the US, or NWS is down */ } return wx } catch (e) { console.error(e); return null } })()); return sky.get(k)! }
  const load = (org: string) => { if (!orgs.has(org)) orgs.set(org, (async () => { const all: any[] = []; for (let i = 0; ; i += 1000) { const { data, error } = await db.from('records').select('id,kind,data').eq('org_id', org).eq('deleted', false).neq('kind', 'photo').order('id').range(i, i + 999); if (error) throw error; all.push(...data); if (data.length < 1000) return all } })()); return orgs.get(org)! }
  for (const s of subs ?? []) try {
    // people removed from the team stop getting messages
    const { data: mem } = await db.from('members').select('role').eq('org_id', s.org_id).eq('user_id', s.user_id).maybeSingle(); if (!mem) { await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint); continue }
    const now = new Date(), day = now.toLocaleDateString('en-CA', { timeZone: s.tz }), hm = mins(now.toLocaleTimeString('en-GB', { timeZone: s.tz, hour: '2-digit', minute: '2-digit' })), at = mins(s.briefing)
    const brief = s.last_sent !== day && hm >= at && hm < at + 120, check = now.getUTCMinutes() < 15
    if (!brief && !check) continue
    const rows = await load(s.org_id), views = []
    for (const { data: f } of rows.filter((r) => r.kind === 'field')) {
      const logs: any = emptyLogs(); for (const r of rows) if (LOG[r.kind] && r.data.fieldId === f.id) logs[LOG[r.kind]].push(r.data)
      const wx = f.lat == null || f.lon == null ? null : await weather(f.lat, f.lon), rec = recommend(f, wx, logs, day)
      views.push({ f, rec, alerts: fieldAlerts(f, wx, logs, rec, day) })
    }
    if (!views.length) continue
    const R = (x: any) => renderPlain(x, 'en', s.units), send = async (title: string, body: string, tag: string) => { await webpush.sendNotification(s.subscription, JSON.stringify({ title, body, tag, url: './' }), { TTL: 6 * 3600 }); sent++ }
    const alerts = views.flatMap((v) => v.alerts).filter((a: any) => !s.muted.includes(a.kind)), fresh = alerts.filter((a: any) => a.level !== 'info' && !s.seen.includes(a.id))
    if (brief) {
      await send('TurfIQ daily briefing', [...views.slice(0, 6).map((v) => `${v.f.name}: ${v.rec.verdict}${v.rec.waters && v.rec.totalMinutes ? `, ${v.rec.totalMinutes} min total${v.rec.final ? '' : ' (provisional)'}` : ''}`), ...alerts.slice(0, 3).map((a: any) => `${a.field}: ${R(a.msg)}`)].join('\n'), 'brief-' + day)
    } else for (const a of fresh.filter((a: any) => a.level === 'critical' || (hm >= at && hm < 21 * 60)).slice(0, 3)) { await send(a.field, R(a.msg), a.id); s.seen.push(a.id) }
    if (brief) s.seen.push(...alerts.slice(0, 3).map((a: any) => a.id))
    await db.from('push_subscriptions').update({ seen: s.seen.slice(-200), ...(brief ? { last_sent: day } : {}) }).eq('endpoint', s.endpoint)
  } catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint); else console.error('push', e?.message ?? e) }
  return { sent }
})
