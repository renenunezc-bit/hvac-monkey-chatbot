import Dexie, { type Table } from 'dexie'
import type { Weather } from '../engine/types'

export type Kind = 'field' | 'irrigation' | 'moisture' | 'observation' | 'fert' | 'assessment' | 'expense' | 'task' | 'absence' | 'product' | 'org' | 'photo' | 'chat'
export interface Rec<T = any> { id: string; kind: Kind; fieldId?: string; data: T; updatedAt: number; dirty: 0 | 1; deleted: 0 | 1 }
export interface BlobRow { id: string; url: string; uploaded: 0 | 1 }

class DB extends Dexie {
  records!: Table<Rec, string>; wx!: Table<{ id: string; wx: Weather }, string>; blobs!: Table<BlobRow, string>; meta!: Table<{ k: string; v: any }, string>
  constructor(name: string) { super(name); this.version(1).stores({ records: 'id, kind, fieldId, dirty', wx: 'id', blobs: 'id, uploaded', meta: 'k' }) }
}
/** Each workspace gets its own on-device database, so two organizations never mix. */
export const workspace = () => localStorage.getItem('turfiq.org') || 'local'
export const db = new DB(`turfiq-${workspace()}`)
export const uid = () => crypto.randomUUID()
let onDirty: () => void = () => {}
export const setDirtyHook = (f: () => void) => { onDirty = f }

export async function save<T extends { id?: string; fieldId?: string }>(kind: Kind, data: T): Promise<string> {
  const id = data.id || uid()
  await db.records.put({ id, kind, fieldId: data.fieldId, data: { ...data, id }, updatedAt: Date.now(), dirty: 1, deleted: 0 })
  onDirty(); return id
}
export async function remove(id: string) {
  const r = await db.records.get(id); if (!r) return
  await db.records.put({ ...r, deleted: 1, dirty: 1, updatedAt: Date.now() }); onDirty()
}
export async function removeField(id: string) {
  const all = await db.records.where('fieldId').equals(id).toArray()
  await db.records.bulkPut(all.map((r) => ({ ...r, deleted: 1 as const, dirty: 1 as const, updatedAt: Date.now() })))
  await remove(id)
}
