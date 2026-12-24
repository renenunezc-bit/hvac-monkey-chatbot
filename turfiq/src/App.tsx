import { Bell, Bot, Droplets, LayoutDashboard, Map as MapIcon, Settings, Sprout, WifiOff, type LucideIcon } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useCloud } from './lib/cloud'
import { localNotifications } from './lib/notify'
import { useT } from './lib/prefs'
import { useData } from './lib/store'
import Dashboard from './pages/Dashboard'
import { cx, Overlays } from './ui/kit'

const Fields = lazy(() => import('./pages/Fields')), FieldPage = lazy(() => import('./pages/FieldPage')), Irrigation = lazy(() => import('./pages/Irrigation')), Care = lazy(() => import('./pages/Care')), Assistant = lazy(() => import('./pages/Assistant')), SettingsPage = lazy(() => import('./pages/Settings')), Alerts = lazy(() => import('./pages/Alerts'))
const NAV: [string, string, LucideIcon][] = [['dashboard', 'Dashboard', LayoutDashboard], ['fields', 'My Fields', MapIcon], ['irrigation', 'Irrigation', Droplets], ['care', 'Turf Care', Sprout], ['assistant', 'AI Assistant', Bot]]

const route = () => location.hash.replace(/^#\/?/, '').split('/')
export default function App() {
  const [r, setR] = useState(route), { t } = useT(), { ready, views, alerts, org } = useData(), cloud = useCloud(), [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const h = () => { setR(route()); scrollTo(0, 0) }, o = () => setOnline(navigator.onLine)
    addEventListener('hashchange', h); addEventListener('online', o); addEventListener('offline', o)
    return () => { removeEventListener('hashchange', h); removeEventListener('online', o); removeEventListener('offline', o) }
  }, [])
  useEffect(() => { localNotifications(views) }, [views])
  const page = r[0] || 'dashboard', urgent = alerts.filter((a) => a.level !== 'info').length
  const Page = page === 'fields' && r[1] ? <FieldPage key={r[1]} id={r[1]} tab={r[2]} /> : page === 'fields' ? <Fields /> : page === 'irrigation' ? <Irrigation tab={r[1]} /> : page === 'care' ? <Care tab={r[1]} /> : page === 'assistant' ? <Assistant /> : page === 'settings' ? <SettingsPage tab={r[1]} /> : page === 'alerts' ? <Alerts /> : <Dashboard />
  const link = (id: string, name: string, I: LucideIcon) => { const on = page === id; return <a key={id} href={'#/' + id} aria-current={on ? 'page' : undefined} className={cx('flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-center text-[12px] font-semibold leading-tight md:flex-none md:flex-row md:gap-3 md:px-3 md:py-3 md:text-base', on ? 'text-turfink md:bg-white/12 md:text-white' : 'text-soft md:text-white/75')}><span className={cx('grid h-7 w-12 place-items-center rounded-full md:h-auto md:w-auto', on && 'bg-turfbg md:bg-transparent')}><I size={21} aria-hidden /></span>{t(name)}</a> }
  return <div className="min-h-dvh md:pl-56">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-3" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>{t('Skip to content')}</a>
    <header className="stripes sticky top-0 z-30 bg-forest pt-[env(safe-area-inset-top)] text-white">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4"><a href="#/dashboard" className="num text-2xl md:hidden">TurfIQ</a><span className="flex-1" />
        {!online && <span className="flex items-center gap-1.5 text-sm font-semibold"><WifiOff size={17} aria-hidden />{t('Offline')}</span>}
        {cloud.status === 'syncing' && <span className="text-sm text-white/80">{t('Syncing')}</span>}{cloud.status === 'error' && <a href="#/settings/account" className="text-sm font-semibold text-[#ffc58f] underline">{t('Sync problem')}</a>}
        <a href="#/alerts" aria-label={`${t('Alerts')}: ${urgent}`} className="relative grid size-11 place-items-center rounded-full"><Bell size={22} />{urgent > 0 && <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#c22121] px-1 text-[12px] font-bold">{urgent}</span>}</a>
        <a href="#/settings" aria-label={t('Settings')} className="grid size-11 place-items-center rounded-full"><Settings size={22} /></a></div>
    </header>
    <nav aria-label={t('Main')} className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-card px-1 pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:left-0 md:right-auto md:w-56 md:flex-col md:gap-1 md:border-0 md:bg-forest md:p-3">
      <a href="#/dashboard" className="num mb-3 hidden px-3 pt-2 text-3xl text-white md:block">TurfIQ</a>{NAV.map(([a, b, c]) => link(a, b, c))}
    </nav>
    <main id="main" tabIndex={-1} className="mx-auto max-w-5xl px-4 pb-28 pt-4 outline-none md:pb-12">{ready ? <Suspense fallback={<p className="py-10 text-center text-soft">{t('Loading')}</p>}>{Page}</Suspense> : <p className="py-10 text-center text-soft">{t('Loading')}</p>}</main>
    <datalist id="people">{org.people.map((p) => <option key={p} value={p} />)}</datalist><Overlays />
  </div>
}
