import { ArrowRight, MapPin, Plus } from 'lucide-react'
import { SPECIES } from '../data/species'
import { useT } from '../lib/prefs'
import { useData } from '../lib/store'
import { Btn, go, Tag } from '../ui/kit'
import { NoFields, useRole } from '../ui/shared'
const TONE = { 'WATER TODAY': 'info', 'REDUCE WATERING': 'info', 'RESUME IRRIGATION': 'info', 'CHECK SOIL MOISTURE': 'warn', 'SKIP WATERING': 'ok', 'RAIN DELAY': 'ok' } as const
export default function Fields() {
  const { views } = useData(), { t, u } = useT(), role = useRole()
  if (!views.length) return <NoFields />
  return <div className="space-y-4">
    <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">{t('My Fields')}</h1>{role.edit && <Btn icon={Plus} onClick={() => go('#/fields/new')}>{t('Add field')}</Btn>}</div>
    <ul className="grid gap-3 lg:grid-cols-2">{[...views].sort((a, b) => b.urgency.score - a.urgency.score).map((v) => <li key={v.field.id}><a href={`#/fields/${v.field.id}`} className="block rounded-2xl bg-card p-4 ring-1 ring-line">
      <div className="flex items-start justify-between gap-3"><h2 className="text-xl font-bold leading-tight">{v.field.name}</h2><Tag tone={TONE[v.rec.verdict]}>{t(v.rec.verdict)}</Tag></div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-soft"><span><b className="num text-xl text-ink">{u(v.field.sqft, 'sqft')}</b></span><span className="self-end">{t(SPECIES[v.field.species].name)}</span></div>
      <div className="mt-2 flex items-center justify-between text-[14px] text-soft"><span className="flex items-center gap-1"><MapPin size={15} aria-hidden />{v.field.locationName || (v.field.lat != null ? `${v.field.lat.toFixed(3)}, ${v.field.lon!.toFixed(3)}` : t('No location'))}</span><ArrowRight size={18} aria-hidden /></div>
      {v.field.demo && <p className="mt-2 text-[13px] text-soft">{t('Example field. Edit or delete it any time.')}</p>}
    </a></li>)}</ul>
  </div>
}
