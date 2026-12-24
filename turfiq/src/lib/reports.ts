import { SPECIES } from '../data/species'
import { SOILS } from '../engine/soils'
import { annualPlan } from '../engine/calendar'
import { addDays } from '../engine/dates'
import { stageAdvice, stagePlan, STAGE_NAMES, type StageNo } from '../engine/establish'
import { fertAdvice } from '../engine/fert'
import { planRuns } from '../engine/recommend'
import { monthly, usage } from '../engine/tracking'
import { gallonsFor, kcFor } from '../engine/water'
import type { T } from './prefs'
import type { FieldView, Org, PhotoRec } from './store'
import { photoUrl } from './cloud'
import { OBS } from '../ui/shared'

export const REPORTS = [['daily', 'Daily irrigation recommendations'], ['weekly', 'Weekly watering schedule'], ['overseed', 'Overseeding program'], ['fert', 'Fertilizer applications'], ['history', 'Field maintenance history'], ['water', 'Water consumption'], ['cost', 'Material costs'], ['condition', 'Field condition assessment'], ['annual', 'Annual maintenance plan']] as const
export type ReportId = (typeof REPORTS)[number][0]
export interface Section { heading: string; note?: string; cols: string[]; rows: (string | number)[][] }
export interface Report { title: string; date: string; sections: Section[]; photos: { url: string; caption: string }[] }

export function buildReport(id: ReportId, views: FieldView[], x: T): Section[] {
  const { t, r, u, date, clock } = x, out: Section[] = [], d = (s: string) => date(s, { month: 'short', day: 'numeric', year: 'numeric' })
  for (const v of views) {
    const f = v.field, L = v.logs, rec = v.rec, year = addDays(v.today, -365), S = (heading: string, cols: string[], rows: Section['rows'], note?: string) => out.push({ heading: `${f.name}: ${heading}`, cols, rows, note }), prov = rec.final ? undefined : t('Provisional. Still to confirm:') + ' ' + rec.missing.map(r).join(', ')
    if (id === 'daily') { S(t('Today'), [t('Item'), t('Value')], [[t('Recommendation'), t(rec.verdict)], [t('Reason'), r(rec.why)], [t('Total minutes'), rec.waters ? rec.totalMinutes ?? '--' : rec.verdict === 'CHECK SOIL MOISTURE' ? '--' : 0], [t('Gallons'), rec.waters ? u(rec.gallons, 'gal') : rec.verdict === 'CHECK SOIL MOISTURE' ? '--' : u(0, 'gal')], [t('Reference ET'), u(rec.etoToday, 'in', 2)], [t('Soil moisture (estimate)'), rec.balance ? u(rec.balance.pct, 'pct') : '--'], [t('Weather source'), v.wx ? `${v.wx.sources.join(', ')} ${v.wx.fetchedAt.slice(0, 16).replace('T', ' ')} UTC` : t('Not available')]], rec.waters ? prov : undefined); if (rec.waters && rec.program) S(t('Clock settings'), [t('Station'), t('Minutes per start'), t('Start times')], rec.program.rows.map((p) => [p.station, p.minutes, rec.program!.starts.map(clock).join(', ')])) }
    if (id === 'weekly') { let dep = rec.balance?.depletion ?? 0; const rows: Section['rows'] = []; for (const day of (v.wx?.daily ?? []).filter((y) => y.date >= v.today).slice(0, 7)) { const seed = v.est && v.est.stage < 6 && day.eto != null ? stagePlan(f, v.est.stage, day.eto, day.wind ?? 0, L, v.today) : null, rain = (day.prob ?? 0) >= 50 ? day.precip ?? 0 : 0; let act: string, net = 0
      if (day.eto == null) act = t('Beyond forecast'); else if (seed) { net = Math.max(0, seed.netPerDay / seed.everyDays - rain * 0.8); act = net > 0.005 ? t('Water') : t('Rain covers it') } else { dep = Math.max(0, dep + day.eto * kcFor(f, day.date, day.soil) - rain * 0.8); if (rec.balance && dep >= rec.balance.raw) { net = dep; dep = 0; act = t('Water') } else act = t('No water') }
      if (day.date === v.today && !rec.waters) { net = 0; act = rec.verdict === 'CHECK SOIL MOISTURE' ? t('Check soil first') : t('No water') }
      const p = planRuns(f, net), gal = p.runs.length && p.runs.every((y) => y.gallons != null) ? p.runs.reduce((n, y) => n + y.gallons!, 0) : gallonsFor(p.gross, f.sqft); rows.push([d(day.date), act, net ? p.totalMinutes ?? '--' : 0, net ? u(gal, 'gal') : '--', u(day.eto, 'in', 2), u(day.precip, 'in', 2)]) } S(t('Next 7 days'), [t('Date'), t('Plan'), t('Total minutes'), t('Gallons'), t('ETo'), t('Rain forecast')], rows, [t('Forecast plan. Check the daily recommendation before each run.'), prov].filter(Boolean).join(' ')) }
    if (id === 'overseed' && v.est && f.seeding) { const day = v.wx?.daily.find((y) => y.date === v.today); S(t('Seeding'), [t('Item'), t('Value')], [[t('Seed'), t(SPECIES[f.seeding.species].name)], [t('Date seeded'), d(f.seeding.date!)], [t('Current stage'), t(STAGE_NAMES[v.est.stage - 1])], [v.est.observed === 'sprouts' ? t('Germination (observed)') : t('Germination (estimated)'), u(v.est.estPct, 'pct')], [t('Estimated window'), v.est.window ? `${d(v.est.window.from)} - ${d(v.est.window.to)}` : '--']]); S(t('Program'), [t('Stage'), t('Watering'), t('Fertilizer'), t('Mowing'), t('Traffic')], ([1, 2, 3, 4, 5, 6] as StageNo[]).map((n) => { const a = stageAdvice(f, n), p = day?.eto != null && n < 6 ? stagePlan(f, n, day.eto, day.wind ?? 0, L, v.today) : null; return [t(STAGE_NAMES[n - 1]), p ? (p.everyDays === 1 ? t('Times a day: {n}', { n: p.cyclesPerDay }) : t('Every {n} days', { n: p.everyDays })) : '--', r(a.fert), r(a.mow), r(a.traffic)] })) }
    if (id === 'fert') { const a = fertAdvice(f, v.wx, L, v.today, v.est); S(t('Applications'), [t('Date'), t('Product'), t('Amount'), t('N per 1,000'), t('P₂O₅ per 1,000').replace(/₂/g, '2').replace(/₅/g, '5'), t('K₂O per 1,000').replace(/₂/g, '2'), t('Cost'), t('Employee')], [...L.fert].sort((p, q) => q.date.localeCompare(p.date)).map((y) => [d(y.date), y.product, u(y.lbs, 'lb', 0), y.n.toFixed(2), y.p.toFixed(2), y.k.toFixed(2), y.cost != null ? u(y.cost, 'usd') : '--', y.by ?? '--']), `${r(a.headline)}. ${t('{n} of {t} lb N per 1,000 sq ft', { n: a.ytd.n.toFixed(2), t: a.annualTarget })}`) }
    if (id === 'history') S(t('Maintenance history'), [t('Date'), t('Work'), t('Note'), t('Employee')], [...L.tasks.filter((y) => y.done).map((y) => [y.done!, r(y.title), y.note ?? '', y.by ?? '']), ...L.observations.map((y) => [y.date, t(OBS.find((o) => o[0] === y.kind)![1]), y.note ?? '', y.by ?? '']), ...L.fert.map((y) => [y.date, y.product, u(y.lbs, 'lb', 0), y.by ?? '']), ...L.irrigation.map((y) => [y.date, y.kind === 'applied' ? t('Watered') : t('Skipped watering'), u(y.gallons, 'gal'), y.by ?? ''])].filter((y) => y[0] >= year).sort((p, q) => q[0].localeCompare(p[0])).map(([a, ...b]) => [d(a), ...b]))
    if (id === 'water') { const y = usage(f, L, v.today); S(t('Water use'), [t('Period'), t('Gallons')], [[t('Last 7 days'), u(y.week, 'gal')], [t('Last 30 days'), u(y.month, 'gal')], [t('Last 12 months'), u(y.year, 'gal')], [t('Saved by skipping'), u(y.saved, 'gal')], [t('Water cost'), y.water != null ? u(y.water, 'usd') : '--']], t('Totals come only from water you log.')); S(t('By month'), [t('Month'), t('Gallons'), t('Rating')], monthly(L, v.today).map((k) => [date(k.key + '-15', { month: 'short', year: 'numeric' }), u(k.gallons, 'gal'), k.rating == null ? '--' : Math.round(k.rating)])) }
    if (id === 'cost') { const y = usage(f, L, v.today); S(t('Costs, last 12 months'), [t('Category'), t('Cost')], [[t('Water'), y.water == null ? '--' : u(y.water, 'usd')], [t('Fertilizer'), u(y.fert, 'usd')], [t('Seed'), u(y.seed, 'usd')], [t('Labor, equipment and repairs'), u(y.other, 'usd')], [t('Total for this field'), u(y.total, 'usd')], [t('Cost per sq ft'), u(y.perSqft, 'usd', 4)]]) }
    if (id === 'condition') { S(t('Field condition'), [t('Item'), t('Value')], [[t('Area'), u(f.sqft, 'sqft')], [t('Grass species'), t(SPECIES[f.species].name)], [t('Soil type'), t(SOILS[f.soil].name) + (f.assumptions.includes('soil') ? ` (${t('Assumed')})` : '')], [t('Turf health score'), v.health.score ?? '--'], [t('Active warnings'), v.alerts.filter((a) => a.level !== 'info').map((a) => r(a.msg)).join(' ') || t('None')]]); S(t('Ratings (1 to 5)'), [t('Date'), t('Density'), t('Color'), t('Coverage'), t('Weeds'), t('Note')], [...L.assessments].sort((p, q) => q.date.localeCompare(p.date)).map((y) => [d(y.date), y.density, y.color, y.coverage, y.weeds, y.note ?? ''])) }
    if (id === 'annual') S(t('Next 12 months'), [t('Date'), t('Task'), t('Why'), t('Days off the field')], annualPlan(f, v.today).map((y) => [d(y.date), r(y.title), y.why ? r(y.why) : '', y.recoveryDays ?? 0]))
  }
  return out
}
export async function reportPhotos(views: FieldView[], photos: PhotoRec[], x: T) {
  const out: Report['photos'] = []
  for (const p of photos.filter((y) => views.some((v) => v.field.id === y.fieldId)).slice(0, 6)) { const url = await photoUrl(p.id); if (url) out.push({ url, caption: `${views.find((v) => v.field.id === p.fieldId)!.field.name}, ${x.date(p.date)}${p.caption ? ': ' + p.caption : ''}` }) }
  return out
}
const size = (url: string) => new Promise<[number, number]>((ok) => { const i = new Image(); i.onload = () => ok([i.width, i.height]); i.onerror = () => ok([1, 1]); i.src = url })
/** The built-in PDF font covers Western European text only, so swap the few symbols it lacks. */
const safe = (s: string | number) => String(s).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[₂]/g, '2').replace(/[₅]/g, '5').replace(/[\u202f\u2009]/g, ' ').replace(/[–—]/g, '-')

export async function toPdf(rep: Report, org: Org, by: string, x: T): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'pt', format: 'letter' }), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 40; let y = 46, tx = M
  if (org.logo) { const [w, h] = await size(org.logo), s = Math.min(90 / w, 48 / h); doc.addImage(org.logo, 'JPEG', M, 28, w * s, h * s); tx = M + w * s + 14 }
  doc.setFont('helvetica', 'bold').setFontSize(17).setTextColor(18, 56, 42).text(safe(rep.title), tx, y); y += 17
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(70).text(safe([org.name, rep.date, by && `${x.t('Prepared by')} ${by}`].filter(Boolean).join('  |  ')), tx, y); y = 92
  doc.setDrawColor(43, 138, 69).setLineWidth(2).line(M, y - 8, W - M, y - 8)
  for (const s of rep.sections) {
    if (y > H - 110) { doc.addPage(); y = 50 }
    doc.setFont('helvetica', 'bold').setFontSize(12.5).setTextColor(29, 38, 34).text(safe(s.heading), M, (y += 14)); y += 6
    if (s.note) { doc.setFont('helvetica', 'normal').setFontSize(9.5).setTextColor(90); const l = doc.splitTextToSize(safe(s.note), W - 2 * M); doc.text(l, M, (y += 8)); y += l.length * 11 - 4 }
    autoTable(doc, { startY: y, margin: { left: M, right: M, bottom: 48 }, head: [s.cols.map(safe)], body: s.rows.length ? s.rows.map((q) => q.map(safe)) : [[safe(x.t('No records yet'))]], styles: { fontSize: 9, cellPadding: 5, textColor: [29, 38, 34] }, headStyles: { fillColor: [18, 56, 42], textColor: 255 }, alternateRowStyles: { fillColor: [242, 245, 239] }, rowPageBreak: 'avoid' })
    y = (doc as any).lastAutoTable.finalY + 16
  }
  for (const [i, p] of rep.photos.entries()) { if (i % 2 === 0) { doc.addPage(); y = 50 } const [w, h] = await size(p.url), k = Math.min((W - 2 * M) / w, 290 / h); doc.addImage(p.url, 'JPEG', M, y, w * k, h * k); doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(60).text(safe(p.caption), M, y + h * k + 14); y += h * k + 40 }
  const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i).setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(110); doc.text(safe(x.t('Recommendations only. Estimates depend on the data entered. Follow product labels and local rules.')), M, H - 24); doc.text(`${i} / ${n}`, W - M, H - 24, { align: 'right' }) }
  return doc.output('blob')
}
export async function toExcel(rep: Report, org: Org, by: string, x: T): Promise<Blob> {
  const write = (await import('write-excel-file/browser')).default, used = new Set<string>()
  const sheets = rep.sections.map((s, i) => { let name = `${i + 1} ${s.heading}`.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim(); while (used.has(name)) name = name.slice(0, 28) + ' ' + i; used.add(name)
    const data: any[] = [[{ value: rep.title, fontWeight: 'bold', fontSize: 14 }], [{ value: [org.name, rep.date, by && `${x.t('Prepared by')} ${by}`].filter(Boolean).join(' | ') }], [{ value: s.heading, fontWeight: 'bold' }], ...(s.note ? [[{ value: s.note }]] : []), [], s.cols.map((c) => ({ value: c, fontWeight: 'bold', backgroundColor: '#12382A', textColor: '#FFFFFF' })), ...s.rows.map((r) => r.map((c) => (typeof c === 'number' ? { value: c, type: Number } : { value: String(c), type: String, wrap: true })))]
    return { sheet: name, data, columns: s.cols.map((c, k) => ({ width: Math.min(48, Math.max(12, c.length + 2, ...s.rows.map((r) => String(r[k] ?? '').length + 2))) })) } })
  return write(sheets.length ? sheets : [{ sheet: 'TurfIQ', data: [[{ value: x.t('No records yet') }]] }]).toBlob()
}
