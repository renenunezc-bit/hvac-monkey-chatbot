import { useState } from 'react'
import { addDays, sum } from '../engine/dates'
import { gdd } from '../engine/openmeteo'
import { useT } from '../lib/prefs'
import type { FieldView } from '../lib/store'
import { Btn, Card, Num, Rows, Table } from './kit'
export function WeatherDetail({ v }: { v: FieldView }) {
  const { t, u, date, clock } = useT(), [open, setOpen] = useState(false), [base, setBase] = useState<number | undefined>(50), wx = v.wx
  if (!wx) return null
  const now = new Date(new Date().toLocaleString('sv-SE', { timeZone: wx.tz })), key = `${v.today}T${String(now.getHours()).padStart(2, '0')}`, from = Math.max(0, wx.hourly.findIndex((h) => h.time.startsWith(key))), h24 = wx.hourly.slice(from, from + 24), h = h24[0], tmr = addDays(v.today, 1)
  const night = wx.hourly.filter((x) => x.time >= `${v.today}T20` && x.time <= `${tmr}T07` && x.tempF != null).map((x) => x.tempF!), past = (n: number) => wx.daily.filter((d) => d.date < v.today && d.date >= addDays(v.today, -n)), day = wx.daily.find((d) => d.date === v.today), rain = (n: number) => sum(past(n).map((d) => d.precip ?? 0))
  return <Card title={t('Weather details')} action={<Btn small kind="ghost" onClick={() => setOpen(!open)}>{open ? t('Hide') : t('Show')}</Btn>}>
    <Rows rows={[[t('Overnight low'), night.length ? u(Math.min(...night), 'F') : '--'], [t('Rain, last 7 days'), u(rain(7), 'in', 2)], [t('Rain, last 30 days'), u(rain(30), 'in', 2)], [t('Solar radiation today'), day?.rad == null ? '--' : `${day.rad.toFixed(1)} MJ/m²`]]} />
    {open && <><h3 className="mb-1 mt-4 font-bold">{t('Soil temperature by depth')}</h3><Rows rows={[[t('Surface'), u(h?.st0, 'F')], [u(2.4, 'in', 1), u(h?.st6, 'F')], [u(7.1, 'in', 1), u(h?.st18, 'F')], [u(21.3, 'in', 1), u(h?.st54, 'F')]]} />
      <h3 className="mb-1 mt-4 font-bold">{t('Growing degree days')}</h3><div className="flex items-end gap-4"><div className="w-40"><Num label={t('Base temperature')} unit="F" value={base} onChange={setBase} d={0} /></div><p className="pb-2"><b className="num text-3xl">{base == null ? '--' : Math.round(gdd(past(30), base))}</b> {t('in the last 30 days (°F)')}</p></div>
      <h3 className="mb-1 mt-4 font-bold">{t('Next 24 hours')}</h3><Table caption={t('Next 24 hours')} head={[t('Time'), t('Air'), t('Soil'), t('Humidity'), t('Rain'), t('Wind'), t('Sun W/m²')]} rows={h24.map((x) => [`${x.time.slice(0, 10) === v.today ? '' : date(x.time.slice(0, 10), { weekday: 'short' }) + ' '}${clock(x.time.slice(11, 16))}`, u(x.tempF, 'F'), u(x.st6, 'F'), u(x.rh, 'pct'), `${u(x.precip, 'in', 2)} (${u(x.prob, 'pct')})`, u(x.wind, 'mph'), x.rad == null ? '--' : Math.round(x.rad)])} /></>}
    <p className="mt-3 text-[14px] text-soft">{t('Modeled by Open-Meteo, except where marked measured.')} {day?.etoSource === 'cimis' && 'CIMIS'}</p></Card>
}
