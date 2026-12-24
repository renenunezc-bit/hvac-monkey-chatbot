import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import Dexie from 'dexie'
import { db, setDirtyHook, workspace, type Rec } from './db'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined, key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null
export const cloudReady = !!supabase

export type Role = 'owner' | 'manager' | 'crew' | 'viewer'
export interface CloudState { user: string | null; email: string | null; orgId: string | null; role: Role; status: 'off' | 'signedout' | 'idle' | 'syncing' | 'offline' | 'error'; error?: string; last?: string; pending: number }
let st: CloudState = { user: null, email: null, orgId: null, role: (localStorage.getItem('turfiq.role') as Role) || 'owner', status: supabase ? 'signedout' : 'off', pending: 0 }
const subs = new Set<() => void>()
const set = (p: Partial<CloudState>) => { st = { ...st, ...p }; subs.forEach((f) => f()) }
export const useCloud = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => st)
export const getCloud = () => st
/** Role checks for the screen. The database enforces the same rules again on the server. */
export const can = (role: Role, what: 'edit' | 'log' | 'admin') => (what === 'admin' ? role === 'owner' : what === 'edit' ? role === 'owner' || role === 'manager' : role !== 'viewer')

export async function initCloud() {
  if (!supabase) return
  const { data } = await supabase.auth.getSession()
  const apply = async (s: { user: { id: string; email?: string } } | null) => {
    if (!s) { set({ user: null, email: null, orgId: null, status: 'signedout' }); return }
    const org = workspace() === 'local' ? null : workspace()
    set({ user: s.user.id, email: s.user.email ?? null, orgId: org, status: 'idle' })
    if (org) {
      const { data: mem, error } = await supabase!.from('members').select('role').eq('org_id', org).eq('user_id', s.user.id).maybeSingle()
      if (!error && !mem) { switchWorkspace(null); return }
      if (mem) { localStorage.setItem('turfiq.role', mem.role); set({ role: mem.role }) }
      sync()
    }
  }
  await apply(data.session)
  supabase.auth.onAuthStateChange((e, s) => { if (e === 'SIGNED_IN' || e === 'SIGNED_OUT') setTimeout(() => apply(s), 0) })
  setDirtyHook(() => { clearTimeout(timer); timer = window.setTimeout(sync, 1500) })
  addEventListener('online', () => sync())
  addEventListener('visibilitychange', () => { if (!document.hidden) sync() })
  setInterval(sync, 60000)
}
let timer = 0
export function switchWorkspace(org: string | null, role: Role = 'owner') {
  if (org) { localStorage.setItem('turfiq.org', org); localStorage.setItem('turfiq.role', role) } else { localStorage.removeItem('turfiq.org'); localStorage.removeItem('turfiq.role') }
  location.reload()
}
export async function signOut() { await supabase?.auth.signOut(); switchWorkspace(null) }

/** Copies fields and logs saved on this device into the signed-in organization. */
export async function importLocal(): Promise<number> {
  if (workspace() === 'local' || !(await Dexie.exists('turfiq-local'))) return 0
  const src = await new Dexie('turfiq-local').open()
  const rows = (await src.table('records').toArray() as Rec[]).filter((r) => !r.deleted && r.id !== 'org')
  const blobs = await src.table('blobs').toArray()
  const have = new Set((await db.records.toCollection().primaryKeys()) as string[])
  const fresh = rows.filter((r) => !have.has(r.id))
  await db.records.bulkPut(fresh.map((r) => ({ ...r, dirty: 1 as const })))
  await db.blobs.bulkPut(blobs.filter((b: any) => fresh.some((r) => r.id === b.id)).map((b: any) => ({ ...b, uploaded: 0 as const })))
  src.close(); sync(); return fresh.length
}

let busy = false, again = false
/** Push local edits, then pull everyone else's. Last saved copy wins per record. */
export async function sync() {
  if (!supabase || !st.user || !st.orgId) return
  if (!navigator.onLine) { set({ status: 'offline', pending: await db.records.where('dirty').equals(1).count() }); return }
  if (busy) { again = true; return }
  busy = true; set({ status: 'syncing' })
  try {
    const org = st.orgId
    const dirty = await db.records.where('dirty').equals(1).toArray()
    let rejected = 0
    for (const r of dirty) {
      const { error } = await supabase.from('records').upsert({ org_id: org, id: r.id, kind: r.kind, field_id: r.fieldId ?? null, data: r.data, deleted: !!r.deleted }, { onConflict: 'org_id,id' })
      if (error) { if (error.code === '42501') { rejected++; continue } throw error }
      // only clear the flag if nobody edited it while it was uploading
      await db.transaction('rw', db.records, async () => { const now = await db.records.get(r.id); if (now && now.updatedAt === r.updatedAt) await db.records.update(r.id, { dirty: 0 }) })
    }
    for (const b of await db.blobs.where('uploaded').equals(0).toArray()) {
      const file = await (await fetch(b.url)).blob()
      const { error } = await supabase.storage.from('photos').upload(`${org}/${b.id}.jpg`, file, { upsert: true, contentType: 'image/jpeg' })
      if (error) throw error
      await db.blobs.update(b.id, { uploaded: 1 })
    }
    let cursor = ((await db.meta.get('cursor'))?.v as number) ?? 0
    for (;;) {
      const { data, error } = await supabase.from('records').select('id,kind,field_id,data,deleted,seq').eq('org_id', org).gt('seq', Math.max(0, cursor - 50)).order('seq').limit(500)
      if (error) throw error
      await db.transaction('rw', db.records, async () => {
        for (const x of data) {
          const mine = await db.records.get(x.id)
          if (mine?.dirty) continue
          await db.records.put({ id: x.id, kind: x.kind, fieldId: x.field_id ?? undefined, data: x.data, updatedAt: Date.now(), dirty: 0, deleted: x.deleted ? 1 : 0 })
        }
      })
      const top = data.at(-1)?.seq ?? cursor
      const done = data.length < 500 || top <= cursor
      cursor = Math.max(cursor, top); await db.meta.put({ k: 'cursor', v: cursor })
      if (done) break
    }
    set({ status: rejected ? 'error' : 'idle', error: rejected ? 'Some changes were not saved to the cloud because your role does not allow them.' : undefined, last: new Date().toISOString(), pending: await db.records.where('dirty').equals(1).count() })
  } catch (e: any) { set({ status: navigator.onLine ? 'error' : 'offline', error: String(e?.message ?? e), pending: await db.records.where('dirty').equals(1).count() }) }
  finally { busy = false; if (again) { again = false; sync() } }
}
/** Calls a TurfIQ edge function with the signed-in user's token. */
export async function callFn<T>(name: string, body: unknown): Promise<T> {
  if (!supabase || !st.user) throw new Error('Sign in to use this feature.')
  const { data, error } = await supabase.functions.invoke(name, { body: body as any })
  if (error) { const ctx = (error as any).context; let msg = error.message; try { msg = (await ctx.json()).error ?? msg } catch { /* keep the default message */ } throw new Error(msg) }
  return data as T
}
export async function photoUrl(id: string): Promise<string | null> {
  const b = await db.blobs.get(id); if (b) return b.url
  if (!supabase || !st.orgId) return null
  const { data } = await supabase.storage.from('photos').download(`${st.orgId}/${id}.jpg`)
  if (!data) return null
  const u = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(data) })
  await db.blobs.put({ id, url: u, uploaded: 1 }); return u
}
