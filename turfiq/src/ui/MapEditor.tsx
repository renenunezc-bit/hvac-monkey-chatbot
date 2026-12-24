import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState } from 'react'
import { LocateFixed, Undo2 } from 'lucide-react'
import { polyArea } from '../lib/demo'
import { useT } from '../lib/prefs'
import { Btn } from './kit'

const dot = (n: number) => L.divIcon({ className: '', html: `<div style="width:26px;height:26px;border-radius:50%;background:#fff;border:3px solid #12382a;color:#12382a;font:700 13px/20px sans-serif;text-align:center">${n}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] })
/** Tap the corners of a field on satellite imagery; drag a corner to adjust it. */
export default function MapEditor({ lat, lon, boundary, onChange, locked }: { lat?: number; lon?: number; boundary?: [number, number][]; onChange: (b: [number, number][], area: number) => void; locked?: boolean }) {
  const el = useRef<HTMLDivElement>(null), map = useRef<L.Map>(null), layer = useRef<L.LayerGroup>(null), [pts, setPts] = useState<[number, number][]>(boundary ?? []), { t, u } = useT(), [bad, setBad] = useState(false), [msg, setMsg] = useState('')
  const area = polyArea(pts)
  useEffect(() => {
    const m = L.map(el.current!, { zoomControl: true }).setView([lat ?? 37.6391, lon ?? -120.9969], lat != null ? 18 : 9); map.current = m
    const tiles = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 19, attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics', crossOrigin: true }).addTo(m)
    tiles.on('tileerror', () => setBad(true)); tiles.on('tileload', () => setBad(false))
    layer.current = L.layerGroup().addTo(m)
    if (boundary && boundary.length > 2) m.fitBounds(L.latLngBounds(boundary), { padding: [30, 30] })
    if (!locked) m.on('click', (e) => setPts((p) => [...p, [e.latlng.lat, e.latlng.lng]]))
    const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(el.current!)
    return () => { ro.disconnect(); m.remove() }
  }, []) // eslint-disable-line
  useEffect(() => { if (map.current && lat != null && lon != null && !pts.length) map.current.setView([lat, lon], Math.max(17, map.current.getZoom())) }, [lat, lon]) // eslint-disable-line
  useEffect(() => {
    const g = layer.current!; g.clearLayers()
    if (pts.length > 1) (pts.length > 2 ? L.polygon(pts, { color: '#fff', weight: 3, fillColor: '#35a853', fillOpacity: 0.3 }) : L.polyline(pts, { color: '#fff', weight: 3 })).addTo(g)
    pts.forEach((p, i) => { const k = L.marker(p, { draggable: !locked, icon: dot(i + 1), keyboard: false }).addTo(g); k.on('dragend', () => { const q = k.getLatLng(); setPts((a) => a.map((x, j) => (j === i ? [q.lat, q.lng] : x))) }) })
  }, [pts, locked])
  return <div>
    <div ref={el} className="h-[52dvh] min-h-72 w-full overflow-hidden rounded-2xl ring-1 ring-line" aria-label={t('Satellite map')} role="application" />
    {bad && <p className="mt-2 text-[14px] text-warn">{t('Satellite images could not be loaded. You can still place corners or type the area.')}</p>}
    {!locked && <><p className="mt-2 text-[15px] text-soft">{t('Tap each corner of the field. Drag a corner to adjust it.')}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2"><Btn small kind="alt" icon={LocateFixed} onClick={() => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => map.current?.setView([p.coords.latitude, p.coords.longitude], 19), () => setMsg(t('Location is blocked. Allow it in your browser, or search for a place.')), { enableHighAccuracy: true }) : setMsg(t('This device has no GPS.'))}>{t('Go to my location')}</Btn><Btn small kind="alt" icon={Undo2} disabled={!pts.length} onClick={() => setPts(pts.slice(0, -1))}>{t('Undo')}</Btn><Btn small kind="alt" disabled={!pts.length} onClick={() => setPts([])}>{t('Clear')}</Btn></div>{msg && <p className="mt-2 text-warn">{msg}</p>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sunk p-3"><div><div className="num text-2xl">{u(area, 'sqft')}</div><div className="text-[14px] text-soft">{t('{a} acres', { a: (area / 43560).toFixed(2) })}</div></div><Btn disabled={pts.length < 3} onClick={() => onChange(pts, area)}>{t('Use this boundary')}</Btn></div></>}
  </div>
}
