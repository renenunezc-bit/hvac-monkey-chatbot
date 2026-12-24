import { beforeAll, expect, test, vi } from 'vitest'
import { controllerStatement } from '../src/integrations/devices'
import { emptyLogs } from '../src/engine/types'
import { localToday } from '../src/engine/dates'
import { PRODUCTS } from '../src/data/products'

let A: typeof import('../src/lib/assistant'), views: any[], P: typeof import('../src/engine/plain')
beforeAll(async () => {
  const mem = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) })
  const { demoFields } = await import('../src/lib/demo'), { recommend, healthScore } = await import('../src/engine/recommend'), { fieldAlerts, urgency } = await import('../src/engine/alerts'), fx = await import('./fixture')
  A = await import('../src/lib/assistant'); P = await import('../src/engine/plain')
  const wx = fx.wx({ today: localToday('America/Los_Angeles') }), today = wx.today
  views = demoFields().map((field: any) => { const logs = emptyLogs(), rec = recommend(field, wx, logs, today), alerts = fieldAlerts(field, wx, logs, rec, today); return { field, logs, wx, wxState: 'ok', today, rec, est: rec.est, alerts, health: healthScore(field, wx, logs, today, rec), urgency: urgency(alerts, rec) } })
})
const say = (q: string, active = 'Hammer Throw') => { const a = A.localAnswer(q, views, views.find((v) => v.field.name === active), PRODUCTS); return { ...a, text: a.lines.map((l) => P.render(l, 'en', 'us')).join(' ') } }

test('sample questions reach the right topic and field', () => {
  expect(say('Should I water the baseball field today?').field).toBe('Baseball Field')
  expect(say('How many minutes should Station 2 run?').text).toMatch(/Station 2.*minutes.*rovisional/s)
  expect(say('Why is my soccer field turning yellow?')).toMatchObject({ field: 'Soccer Field' })
  expect(say('Why is my soccer field turning yellow?').text).toMatch(/not a diagnosis/)
  expect(say('Can I turn off the water for five days?').text).toMatch(/Risky|Yes|yes/)
  expect(say('How many bags of 21-7-14 should I apply?').text).toMatch(/bags of 21-7-14/)
  expect(say('Will my ryegrass germinate this week?').text).toMatch(/window|predict/)
  expect(say('When can I mow the new grass?').text).toMatch(/mow/i)
  expect(say('How can I improve color without causing excessive growth?').text).toMatch(/iron/i)
  expect(say('Is today a good day to overseed?').text).toMatch(/ryegrass|bermuda/i)
  expect(say('Should I shut off irrigation because of upcoming rain?').text).toMatch(/rain/i)
  expect(say('Which field needs attention first?').text).toMatch(/Start with/)
})
test('no answer leaves an unfilled placeholder', () => {
  for (const q of ['Should I water today?', 'How many minutes should station 2 run?', 'fertilize?', 'hello', 'station 9 minutes']) expect(say(q).text).not.toMatch(/\{\w+\}|undefined|NaN/)
})
test('a controller change is only claimed after hardware confirms it', () => {
  expect(controllerStatement(null)).toMatch(/nothing has been changed/)
  expect(controllerStatement({ id: '1', state: 'sent', at: '' })).toMatch(/waiting/)
  expect(controllerStatement({ id: '1', state: 'confirmed', at: '' })).toMatch(/waiting/)
  expect(controllerStatement({ id: '1', state: 'confirmed', at: '', confirmedBy: 'clock' })).toMatch(/confirmed/)
})
test('map boundary gives the right area', async () => {
  const { polyArea } = await import('../src/lib/demo'), lat = 37.64, ft = 1 / 364000, lonFt = 1 / (365228 * Math.cos((lat * Math.PI) / 180))
  const a = polyArea([[lat, -121], [lat, -121 + 100 * lonFt], [lat + 50 * ft, -121 + 100 * lonFt], [lat + 50 * ft, -121]])
  expect(a).toBeGreaterThan(4900); expect(a).toBeLessThan(5100)
})
