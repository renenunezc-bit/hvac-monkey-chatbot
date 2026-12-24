import { Camera, CalendarDays, CalendarOff, ChevronLeft, ChevronRight, FileText, FlaskConical, Leaf, Sprout, Wheat } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { useT } from '../lib/prefs'
import { useData } from '../lib/store'
import { FieldPicker, NoFields } from '../ui/shared'
const Overseed = lazy(() => import('./Overseed')), Seeds = lazy(() => import('./Seeds')), Fertilizer = lazy(() => import('./Fertilizer')), TurfCheck = lazy(() => import('./TurfCheck')), CalendarPage = lazy(() => import('./Calendar')), Reports = lazy(() => import('./Reports'))
const TOOLS = [
  ['overseed', 'Overseeding', 'Stage-by-stage plan from seed to first mowing', Sprout], ['seeds', 'Seed selector', 'Compare grasses, rates and cost', Wheat], ['fertilizer', 'Fertilizer', 'When to feed, how much and how many bags', FlaskConical], ['check', 'Turf Check', 'Photo and symptom check, before and after', Camera],
  ['calendar', 'Maintenance calendar', 'A year of work planned around events', CalendarDays], ['reports', 'Reports', 'PDF and Excel for supervisors and crews', FileText],
] as const
export default function Care({ tab }: { tab?: string }) {
  const { t } = useT(), { active: v } = useData()
  if (!v) return <NoFields />
  const tool = TOOLS.find((x) => x[0] === tab)
  if (!tool) return <div className="space-y-4"><h1 className="flex items-center gap-2 text-2xl font-bold"><Leaf aria-hidden className="text-turfink" />{t('Turf Care')}</h1><FieldPicker /><ul className="grid gap-3 sm:grid-cols-2">{[...TOOLS, ['away', 'Away mode', 'Weekends, holidays and campus closures', CalendarOff] as const].map(([id, n, d, I]) => <li key={id}><a href={id === 'away' ? '#/irrigation/away' : '#/care/' + id} className="flex items-center gap-4 rounded-2xl bg-card p-4 ring-1 ring-line"><I size={28} aria-hidden className="shrink-0 text-turfink" /><span className="flex-1"><b className="block text-lg leading-tight">{t(n)}</b><span className="text-[15px] text-soft">{t(d)}</span></span><ChevronRight aria-hidden className="text-soft" /></a></li>)}</ul></div>
  const P = { overseed: Overseed, seeds: Seeds, fertilizer: Fertilizer, check: TurfCheck, calendar: CalendarPage, reports: Reports }[tool[0]]
  return <div className="space-y-4"><a href="#/care" className="inline-flex min-h-10 items-center gap-1 font-semibold text-turfink"><ChevronLeft size={19} aria-hidden />{t('Turf Care')}</a><h1 className="text-2xl font-bold">{t(tool[1])}</h1><FieldPicker /><Suspense fallback={<p className="py-8 text-center text-soft">{t('Loading')}</p>}><P key={v.field.id} v={v} /></Suspense></div>
}
