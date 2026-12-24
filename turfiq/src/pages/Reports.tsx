import { FileSpreadsheet, FileText, Share2 } from 'lucide-react'
import { useState } from 'react'
import { save } from '../lib/db'
import { squareLogo } from '../lib/photo'
import { useT } from '../lib/prefs'
import { buildReport, reportPhotos, REPORTS, toExcel, toPdf, type ReportId } from '../lib/reports'
import { useData, type FieldView } from '../lib/store'
import { Btn, Card, Check, Grid, Note, Sel, Table, Txt } from '../ui/kit'
import { useRole } from '../ui/shared'

export default function Reports({ v }: { v: FieldView }) {
  const x = useT(), { t, date } = x, { views, org, photos } = useData(), role = useRole(), [id, setId] = useState<ReportId>('daily'), [scope, setScope] = useState<'one' | 'all'>('one'), [pics, setPics] = useState(false), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [by, setBy] = useState(org.preparedBy ?? '')
  const use = scope === 'one' ? [v] : views, sections = buildReport(id, use, x), title = t(REPORTS.find((r) => r[0] === id)![1])
  const make = async (kind: 'pdf' | 'xlsx', share: boolean) => {
    setBusy(kind); setErr('')
    try {
      const rep = { title, date: date(v.today, { month: 'long', day: 'numeric', year: 'numeric' }), sections, photos: pics ? await reportPhotos(use, photos, x) : [] }
      const blob = await (kind === 'pdf' ? toPdf : toExcel)(rep, org, by, x), name = `TurfIQ-${id}-${v.today}.${kind}`, file = new File([blob], name, { type: kind === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      if (share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title })
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); if (share) setErr(t('This browser cannot share files directly, so the report was downloaded.')) }
    } catch (e: any) { if (e?.name !== 'AbortError') setErr(t('The report could not be created. {e}', { e: String(e?.message ?? e) })) }
    setBusy('')
  }
  return <>
    <Card title={t('Build a report')}><div className="space-y-4"><Grid><Sel label={t('Report')} value={id} onChange={setId} options={REPORTS.map(([a, b]) => [a, t(b)])} /><Sel label={t('Fields')} value={scope} onChange={setScope} options={[['one', v.field.name], ['all', t('All fields')]]} /><Txt label={t('Prepared by')} value={by} onChange={setBy} list="people" /></Grid><Check label={t('Include field photos (PDF)')} checked={pics} onChange={setPics} />
      <div className="flex flex-wrap gap-2"><Btn icon={FileText} disabled={!!busy || !sections.length} onClick={() => make('pdf', false)}>{busy === 'pdf' ? t('Working') : 'PDF'}</Btn><Btn icon={FileSpreadsheet} disabled={!!busy || !sections.length} onClick={() => make('xlsx', false)}>{busy === 'xlsx' ? t('Working') : 'Excel'}</Btn><Btn kind="alt" icon={Share2} disabled={!!busy || !sections.length} onClick={() => make('pdf', true)}>{t('Share PDF')}</Btn></div>{err && <Note tone="warn">{err}</Note>}</div></Card>
    <Card title={t('Preview')}>{sections.length ? <div className="space-y-6">{sections.map((s, i) => <div key={i}><h3 className="font-bold">{s.heading}</h3>{s.note && <p className="text-[14px] text-soft">{s.note}</p>}{s.rows.length ? <div className="[&_td]:!text-left [&_th]:!text-left"><Table head={s.cols} rows={s.rows} /></div> : <p className="mt-2 text-soft">{t('No records yet')}</p>}</div>)}</div> : <p className="text-soft">{t('Nothing to report for this field yet.')}</p>}</Card>
    {role.edit && <Card title={t('Organization details')}><div className="space-y-4"><Txt label={t('Organization name')} value={org.name} onChange={(name) => save('org', { ...org, name })} /><Txt label={t('Default employee name')} value={org.preparedBy} onChange={(preparedBy) => { save('org', { ...org, preparedBy }); setBy(preparedBy) }} /><div className="flex items-center gap-4">{org.logo && <img src={org.logo} alt={t('Logo')} className="h-14 rounded bg-white p-1" />}<label className="inline-flex min-h-12 cursor-pointer items-center rounded-xl px-4 font-semibold ring-[1.5px] ring-line">{org.logo ? t('Change logo') : t('Add logo')}<input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) save('org', { ...org, logo: await squareLogo(f) }) }} /></label>{org.logo && <Btn kind="ghost" onClick={() => save('org', { ...org, logo: undefined })}>{t('Remove')}</Btn>}</div></div></Card>}
  </>
}
