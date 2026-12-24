import { useState } from 'react'
import { ALERT_LABEL } from '../engine/alerts'
import { useT } from '../lib/prefs'
import { useData } from '../lib/store'
import { Card, Note, Seg } from '../ui/kit'
export default function Alerts() {
  const { t, r } = useT(), { alerts, setActive } = useData(), [lv, setLv] = useState<'all' | 'urgent'>('all'), show = alerts.filter((a) => lv === 'all' || a.level !== 'info')
  return <div className="space-y-4"><h1 className="text-2xl font-bold">{t('Alerts')}</h1><Seg label={t('Show')} value={lv} onChange={setLv} options={[['all', t('All')], ['urgent', t('Warnings only')]]} />
    {show.length ? <ul className="space-y-2">{show.map((a) => <li key={a.id}><Note tone={a.level}><a href={`#/fields/${a.fieldId}`} onClick={() => setActive(a.fieldId)} className="font-bold underline underline-offset-2">{a.field}</a><span className="block">{r(a.msg)}</span><span className="text-[13px] text-soft">{t(ALERT_LABEL[a.kind])}</span></Note></li>)}</ul> : <Card><p className="text-soft">{t('Nothing needs attention right now.')}</p></Card>}
    <a className="inline-block font-semibold text-turfink underline" href="#/settings/notifications">{t('Notification settings')}</a></div>
}
