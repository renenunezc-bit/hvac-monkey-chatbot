import { m, type Msg } from '../engine/msg'
import { render } from '../engine/plain'
import { supabase, getCloud } from './cloud'
import { getPrefs, setPrefs } from './prefs'
import type { FieldView } from './store'

export const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
const show = async (title: string, body: string, tag: string) => { const r = await navigator.serviceWorker?.getRegistration(); const o = { body, tag, icon: 'icon-192.png', badge: 'icon-192.png' }; if (r) await r.showNotification(title, o); else new Notification(title, o) }
export async function enableNotifications(): Promise<string | null> {
  if (!('Notification' in window)) return 'This browser does not support notifications. On iPhone, add TurfIQ to the Home Screen first.'
  if ((await Notification.requestPermission()) !== 'granted') return 'Notifications are blocked. Allow them in your browser settings.'
  setPrefs({ notify: true }); return enablePush()
}
/** Server push works with the app closed. Needs the cloud set-up; otherwise alerts show only while TurfIQ is open. */
export async function enablePush(): Promise<string | null> {
  const c = getCloud(); if (!supabase || !c.user || !c.orgId || !VAPID) { setPrefs({ push: false }); return null }
  const reg = await navigator.serviceWorker.ready
  const raw = Uint8Array.from(atob(VAPID.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0))
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }))
  const p = getPrefs()
  const { error } = await supabase.from('push_subscriptions').upsert({ endpoint: sub.endpoint, org_id: c.orgId, user_id: c.user, subscription: sub.toJSON(), briefing: p.briefing, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: p.lang, units: p.units, muted: p.muted }, { onConflict: 'endpoint' })
  if (error) return error.message
  setPrefs({ push: true }); return null
}
export async function disableNotifications() {
  const s = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()
  if (s) { await supabase?.from('push_subscriptions').delete().eq('endpoint', s.endpoint); await s.unsubscribe() }
  setPrefs({ notify: false, push: false })
}
export const briefingLine = (v: FieldView): Msg => (v.rec.waters && v.rec.totalMinutes ? m('{f}: {v}, {n} min total', { f: v.field.name, v: m(v.rec.verdict), n: v.rec.totalMinutes }) : m('{f}: {v}', { f: v.field.name, v: m(v.rec.verdict) }))
/** While the app is open: one daily briefing after the chosen time, and each important alert once a day. */
export function localNotifications(views: FieldView[]) {
  const p = getPrefs(); if (!p.notify || p.push || !views.length || !('Notification' in window) || Notification.permission !== 'granted') return
  const now = new Date(), day = now.toLocaleDateString('en-CA'), hm = now.toTimeString().slice(0, 5), R = (x: Msg) => render(x, p.lang, p.units)
  if (views.some((v) => v.wxState === 'loading')) return
  if (hm >= p.briefing && p.lastBrief !== day) { setPrefs({ lastBrief: day }); show(R(m('TurfIQ daily briefing')), views.slice(0, 6).map((v) => R(briefingLine(v))).join('\n'), 'brief-' + day) }
  const seen: string[] = JSON.parse(localStorage.getItem('turfiq.seen') ?? '[]')
  const fresh = views.flatMap((v) => v.alerts).filter((a) => a.level !== 'info' && !p.muted.includes(a.kind) && !seen.includes(a.id)).slice(0, 3)
  for (const a of fresh) show(a.field, R(a.msg), a.id)
  if (fresh.length) localStorage.setItem('turfiq.seen', JSON.stringify([...seen, ...fresh.map((a) => a.id)].slice(-200)))
}
