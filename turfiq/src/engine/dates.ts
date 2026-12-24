export const addDays = (d: string, n: number) => {
  const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10)
}
export const diffDays = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5)
export const month = (d: string) => Number(d.slice(5, 7)) - 1
export const localToday = (tz?: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
export const toMin = (hm: string) => { const [h, mi] = hm.split(':').map(Number); return h * 60 + mi }
export const toHM = (min: number) => { const x = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}` }
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
export const round = (x: number, d = 0) => Math.round(x * 10 ** d) / 10 ** d
export const sum = (a: number[]) => a.reduce((s, x) => s + x, 0)
