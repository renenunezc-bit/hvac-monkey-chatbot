import { Bot, SendHorizontal, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Msg } from '../engine/msg'
import { aiContext, localAnswer } from '../lib/assistant'
import { callFn, cloudReady, useCloud } from '../lib/cloud'
import { useT } from '../lib/prefs'
import { useData } from '../lib/store'
import { Btn, cx, Note, Tag } from '../ui/kit'
import { FieldPicker, NoFields } from '../ui/shared'

type Turn = { q: string; lines?: Msg[]; basis?: Msg[]; field?: string | null; ai?: string; err?: string }
export const SAMPLES = ['Should I water the baseball field today?', 'How many minutes should Station 2 run?', 'Why is my soccer field turning yellow?', 'Can I turn off the water for five days?', 'How many bags of 21-7-14 should I apply?', 'Will my ryegrass germinate this week?', 'When can I mow the new grass?', 'How can I improve color without causing excessive growth?', 'Is today a good day to overseed?', 'Should I shut off irrigation because of upcoming rain?', 'Which field needs attention first?']
const KEY = () => 'turfiq.chat.' + (localStorage.getItem('turfiq.org') ?? 'local')
export default function Assistant() {
  const { t, r, lang, units } = useT(), { views, active, products } = useData(), cloud = useCloud(), ai = cloudReady && !!cloud.user && !!cloud.orgId
  const [log, setLog] = useState<Turn[]>(() => JSON.parse(localStorage.getItem(KEY()) ?? '[]')), [text, setText] = useState(''), [busy, setBusy] = useState(false), end = useRef<HTMLDivElement>(null)
  useEffect(() => { localStorage.setItem(KEY(), JSON.stringify(log.slice(-20))); if (log.length) end.current?.scrollIntoView({ block: 'end' }) }, [log])
  if (!active) return <NoFields />
  const ask = async (q0: string) => {
    const q = q0.trim(); if (!q || busy) return
    setText(''); const a = localAnswer(q, views, active, products), turn: Turn = { q, ...a }
    setLog((l) => [...l, turn])
    if (!ai || !navigator.onLine) return
    setBusy(true)
    try {
      const history = log.slice(-4).filter((x) => x.ai).flatMap((x) => [{ role: 'user', content: x.q }, { role: 'assistant', content: x.ai! }])
      const res = await callFn<{ text: string }>('assistant', { messages: [...history, { role: 'user', content: q }], context: aiContext(views, active, products), language: lang, units })
      setLog((l) => l.map((x) => (x === turn ? { ...x, ai: res.text } : x)))
    } catch (e: any) { setLog((l) => l.map((x) => (x === turn ? { ...x, err: String(e.message) } : x))) }
    setBusy(false)
  }
  return <div className="space-y-4"><div className="flex items-center gap-2"><h1 className="flex flex-1 items-center gap-2 text-2xl font-bold"><Bot aria-hidden className="text-turfink" />{t('AI Assistant')}</h1>{log.length > 0 && <Btn small kind="ghost" icon={Trash2} onClick={() => setLog([])}>{t('Clear')}</Btn>}</div><FieldPicker />
    {!ai && <Note>{t('Answers come from TurfIQ’s own calculations for your fields and work offline. Open-ended AI answers turn on after the cloud set-up.')} <a href="#/settings/account" className="font-semibold underline">{t('Set up')}</a></Note>}
    <ul className="space-y-6">{log.map((x, i) => <li key={i} className="space-y-2"><p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-forest px-4 py-2.5 text-white dark:bg-turf dark:text-[#06140b]">{x.q}</p>
      <div className="max-w-[95%] rounded-2xl rounded-bl-md bg-card p-4 ring-1 ring-line"><div className="mb-1 flex flex-wrap gap-2">{x.field && <Tag tone="ok">{x.field}</Tag>}<Tag>{t('From your field data')}</Tag></div>{x.lines?.map((l, j) => <p key={j} className={cx('mt-1.5', !j && 'text-lg font-semibold leading-snug')}>{r(l)}</p>)}{!!x.basis?.length && <p className="mt-3 text-[13px] text-soft">{t('Based on')}: {x.basis.map(r).join('. ')}</p>}</div>
      {(x.ai || x.err || (busy && i === log.length - 1)) && <div className="max-w-[95%] rounded-2xl bg-card p-4 ring-1 ring-line"><Tag tone="info">{t('AI answer')}</Tag>{x.ai ? <p className="mt-2 whitespace-pre-wrap">{x.ai}</p> : x.err ? <p className="mt-2 text-soft">{t('The AI service did not answer. {e}', { e: x.err })}</p> : <p className="mt-2 text-soft">{t('Thinking')}</p>}{x.ai && <p className="mt-3 text-[13px] text-soft">{t('Written by AI from your field data. Check it before acting.')}</p>}</div>}</li>)}</ul>
    <div><h2 className="mb-2 font-bold">{t(log.length ? 'Ask another' : 'Try asking')}</h2><ul className="flex flex-wrap gap-2">{SAMPLES.map((s) => <li key={s}><button className="min-h-10 rounded-xl bg-card px-3 py-2 text-left text-[15px] font-medium leading-snug ring-1 ring-line" onClick={() => ask(t(s))}>{t(s)}</button></li>)}</ul></div>
    <div ref={end} className="h-16" />
    <form className="fixed inset-x-0 bottom-[calc(4.1rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-bg px-4 py-2 md:bottom-0 md:left-56" onSubmit={(e) => { e.preventDefault(); ask(text) }}><div className="mx-auto flex max-w-5xl gap-2"><input className="inp flex-1" aria-label={t('Your question')} placeholder={t('Ask about your fields')} value={text} onChange={(e) => setText(e.target.value)} /><Btn type="submit" icon={SendHorizontal} label={t('Send')} disabled={!text.trim() || busy} /></div></form>
  </div>
}
