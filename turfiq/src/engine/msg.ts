/** Engine text is returned as untranslated templates + values so the UI can show English/Spanish and US/metric. */
export type Unit = 'in' | 'gal' | 'F' | 'mph' | 'sqft' | 'lb' | 'lbk' | 'psi' | 'gpm' | 'inhr' | 'ft' | 'pct' | 'usd' | 'min' | 'n' | 'date' | 'hm'
export interface Qty { q: number | string; u: Unit; d?: number }
export interface Msg { t: string; v?: Record<string, string | number | Qty | Msg> }
export const m = (t: string, v?: Msg['v']): Msg => (v ? { t, v } : { t })
export const q = (n: number | string, u: Unit, d?: number): Qty => ({ q: n, u, d })
