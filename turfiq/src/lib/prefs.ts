import { useSyncExternalStore } from 'react'
import type { AlertKind } from '../engine/alerts'
import type { Msg, Qty } from '../engine/msg'
import { fmtDate, fmtQty, render, type Lang, type Units } from '../engine/plain'

export interface Prefs {
  lang: Lang; units: Units; theme: 'light' | 'dark' | 'auto'
  notify: boolean; push: boolean; briefing: string; muted: AlertKind[]; lastBrief?: string
}
const KEY = 'turfiq.prefs'
const def: Prefs = { lang: 'en', units: 'us', theme: 'auto', notify: false, push: false, briefing: '05:00', muted: [] }
let cur: Prefs = { ...def, ...JSON.parse(localStorage.getItem(KEY) ?? '{}'), lang: 'en' }
const subs = new Set<() => void>()
export const getPrefs = () => cur
export function setPrefs(p: Partial<Prefs>) { cur = { ...cur, ...p }; localStorage.setItem(KEY, JSON.stringify(cur)); applyTheme(); subs.forEach((f) => f()) }
export function applyTheme() {
  const dark = cur.theme === 'dark' || (cur.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark); document.documentElement.lang = cur.lang
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0e1512' : '#12382a')
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme)
export const usePrefs = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => cur)

/** Text and number formatting in the chosen language and units. */
export function useT() {
  const p = usePrefs()
  return {
    ...p,
    t: (s: string, v?: Msg['v']) => render({ t: s, v }, p.lang, p.units),
    r: (x: Msg) => render(x, p.lang, p.units),
    u: (q: number | string | null | undefined, u: Qty['u'], d?: number) => (q == null || q === '' ? '--' : fmtQty({ q, u, d }, p.lang, p.units)),
    date: (d: string, o?: Intl.DateTimeFormatOptions) => fmtDate(d, p.lang, o),
    clock: (hm: string) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(`2000-01-01T${hm.length === 5 ? hm : '00:00'}:00Z`)),
  }
}
export type T = ReturnType<typeof useT>
