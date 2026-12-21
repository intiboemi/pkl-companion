import { useMemo, useState } from 'react'
import { addMonths, endOfMonth, format, getDay, parseISO, startOfMonth } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import { CalendarDays, ChevronLeft, ChevronRight, Copy, List, Pencil, Plus, Trash2 } from 'lucide-react'
import { ACTIVITY_STATUSES, CATEGORIES, type Activity } from '../../db/models'
import { duplicate, remove } from '../../db/repo'
import { Badge, Empty, Loading, Modal, PageHead, Text, errMsg, useConfirm } from '../../components/ui'
import { FilterBar } from '../../components/FilterBar'
import { useLive, useSettings } from '../../hooks'
import { emptyFilters, filterActivities, type Filters } from '../../lib/filter'
import { fmt, fmtID, fmtLong, fmtRange, today } from '../../lib/weeks'
import { t } from '../../lib/labels'
import { ActivityForm } from './ActivityForm'

type Editing = { a?: Activity; series?: Activity[]; date?: string } | null

/** Satu tampilan = satu aktivitas, atau beberapa hari berurutan dengan seriesId sama. Data tetap satu rekaman per hari. */
type Entry = { a: Activity; days: Activity[] }

function Item({ a, days, onEdit }: Entry & { onEdit: () => void }) {
  const [confirm, node] = useConfirm()
  const [err, setErr] = useState('')
  const [zoom, setZoom] = useState('')
  const multi = days.length > 1
  const del = async () => {
    const msg = multi ? `Hapus aktivitas "${a.title}" (${days.length} hari)?` : `Hapus aktivitas "${a.title}"?`
    if (await confirm(msg, 'Hapus')) Promise.all(days.map((d) => remove('activities', d.id))).catch((e) => setErr(errMsg(e)))
  }
  const dup = () => duplicate('activities', a.id).catch((e) => setErr(errMsg(e)))
  return (
    <li className="card space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-medium">{a.title}</p>
          <p className="muted text-xs">{multi ? fmtRange(days[0].date, days[days.length - 1].date) : fmtID(a.date)}{a.startTime && ` · ${a.startTime}${a.endTime ? '–' + a.endTime : ''}`}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button className="btn-ghost !min-h-9 !px-2" aria-label={`Edit ${a.title}`} onClick={onEdit}><Pencil size={16} /></button>
          {!multi && <button className="btn-ghost !min-h-9 !px-2" aria-label={`Duplikat ${a.title}`} onClick={dup}><Copy size={16} /></button>}
          <button className="btn-ghost !min-h-9 !px-2" aria-label={`Hapus ${a.title}`} onClick={del}><Trash2 size={16} /></button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1"><Badge v={a.status} /><Badge v={a.category} />{a.technologies.map((x) => <span key={x} className="rounded-full border border-neutral-300 px-2 py-0.5 text-xs dark:border-neutral-700">{x}</span>)}</div>
      <dl className="space-y-1">
        <Text label="Deskripsi" v={a.description} /><Text label="Hasil" v={a.result} /><Text label="Kendala" v={a.problems} /><Text label="Solusi" v={a.solutions} />
      </dl>
      {a.images.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {a.images.map((src, i) => (
            <li key={i}><button className="block rounded-lg" aria-label={`Perbesar foto ${i + 1} ${a.title}`} onClick={() => setZoom(src)}><img src={src} alt={`Foto ${i + 1} untuk ${a.title}`} loading="lazy" className="h-20 w-20 rounded-lg object-cover" /></button></li>
          ))}
        </ul>
      )}
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {node}
      {zoom && <Modal title="Foto" onClose={() => setZoom('')} wide><img src={zoom} alt="Foto dokumentasi diperbesar" className="mx-auto max-h-[75dvh] max-w-full rounded-lg" /></Modal>}
    </li>
  )
}

function Calendar({ list, onPick, selected }: { list: Activity[]; onPick: (d: string) => void; selected: string }) {
  const [month, setMonth] = useState(() => startOfMonth(parseISO(selected)))
  const counts = useMemo(() => { const m = new Map<string, number>(); list.forEach((a) => m.set(a.date, (m.get(a.date) ?? 0) + 1)); return m }, [list])
  const lead = (getDay(month) + 6) % 7
  const days = endOfMonth(month).getDate()
  return (
    <div className="card">
      <div className="mb-2 flex items-center justify-between">
        <button className="btn-ghost !px-2" aria-label="Bulan sebelumnya" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={18} /></button>
        <p className="font-semibold capitalize">{format(month, 'MMMM yyyy', { locale: idLocale })}</p>
        <button className="btn-ghost !px-2" aria-label="Bulan berikutnya" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => <div key={d} className="muted py-1">{d}</div>)}
        {Array.from({ length: lead }, (_, i) => <div key={'e' + i} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = fmt(new Date(month.getFullYear(), month.getMonth(), i + 1))
          const n = counts.get(d) ?? 0
          return (
            <button key={d} onClick={() => onPick(d)} aria-label={`${fmtID(d)}, ${n} aktivitas`} aria-pressed={d === selected}
              className={`flex min-h-11 flex-col items-center justify-center rounded-lg border text-sm ${d === selected ? 'border-red-600 bg-red-50 dark:bg-red-950' : 'border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}>
              {i + 1}
              {n > 0 && <span className="rounded-full bg-red-600 px-1.5 text-[10px] leading-4 text-white">{n}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function ActivitiesPage() {
  const all = useLive('activities')
  const settings = useSettings()
  const [f, setF] = useState<Filters>(emptyFilters)
  const [view, setView] = useState<'list' | 'cal'>('list')
  const [editing, setEditing] = useState<Editing>(null)
  const [day, setDay] = useState('')
  const sel = day || today(settings?.timezone)
  const weeks = settings?.weeks ?? []
  const tech = useMemo(() => [...new Set((all ?? []).flatMap((a) => a.technologies))].sort(), [all])
  const list = useMemo(() => filterActivities(all ?? [], f, weeks), [all, f, weeks])
  const series = useMemo(() => {
    const m = new Map<string, Activity[]>()
    for (const a of all ?? []) if (a.seriesId) m.set(a.seriesId, [...(m.get(a.seriesId) ?? []), a])
    m.forEach((v) => v.sort((a, b) => a.date.localeCompare(b.date)))
    return m
  }, [all])
  if (!all || !settings) return <Loading />

  const shown = view === 'cal' ? list.filter((a) => a.date === sel) : list
  const seen = new Set<string>()
  const entries: (Entry & { at: string })[] = []
  for (const a of shown) {
    const key = a.seriesId ?? a.id
    if (seen.has(key)) continue
    seen.add(key)
    const days = a.seriesId ? series.get(a.seriesId)! : [a]
    entries.push({ a: days[0], days, at: view === 'cal' ? sel : `${days[0].date}|${days[days.length - 1].date}` })
  }
  const groups = [...new Set(entries.map((e) => e.at))].sort().reverse()
  return (
    <>
      <PageHead title="Jurnal Aktivitas">
        <div className="flex rounded-xl border border-neutral-300 dark:border-neutral-700" role="group" aria-label="Tampilan">
          <button className={`btn !rounded-r-none ${view === 'list' ? 'bg-neutral-200 dark:bg-neutral-800' : ''}`} aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={16} />Daftar</button>
          <button className={`btn !rounded-l-none ${view === 'cal' ? 'bg-neutral-200 dark:bg-neutral-800' : ''}`} aria-pressed={view === 'cal'} onClick={() => setView('cal')}><CalendarDays size={16} />Kalender</button>
        </div>
        <button className="btn-primary" onClick={() => setEditing({ date: view === 'cal' ? sel : undefined })}><Plus size={16} />Tambah</button>
      </PageHead>
      <FilterBar f={f} set={(p) => setF({ ...f, ...p })} weeks={weeks} categories={CATEGORIES} statuses={ACTIVITY_STATUSES} tech={tech} showTech />
      <div className={view === 'cal' ? 'grid gap-4 lg:grid-cols-[360px_1fr]' : ''}>
        {view === 'cal' && <Calendar list={list} selected={sel} onPick={setDay} />}
        <div className="space-y-4">
          {view === 'cal' && <h2 className="font-semibold">{fmtLong(sel)}</h2>}
          {!shown.length ? (
            <Empty title={all.length ? 'Tidak ada aktivitas yang cocok' : 'Belum ada aktivitas'} hint={all.length ? 'Ubah filter atau pencarian.' : 'Catat aktivitas pertama. Tanggal lampau boleh diisi untuk mengisi riwayat.'}
              action={<button className="btn-primary" onClick={() => setEditing({ date: view === 'cal' ? sel : undefined })}><Plus size={16} />Tambah aktivitas</button>} />
          ) : groups.map((d) => (
            <section key={d}>
              {view === 'list' && <h2 className="muted mb-2 text-sm font-semibold">{fmtRange(...(d.split('|') as [string, string]))}</h2>}
              <ul className="space-y-2">{entries.filter((e) => e.at === d).map((e) => <Item key={e.a.id} a={e.a} days={e.days} onEdit={() => setEditing({ a: e.a, series: e.days })} />)}</ul>
            </section>
          ))}
          <p className="muted text-xs">{list.length} dari {all.length} aktivitas{f.status || f.category ? ` · filter: ${[f.status && t(f.status), f.category && t(f.category)].filter(Boolean).join(', ')}` : ''}</p>
        </div>
      </div>
      {editing && (
        <Modal title={editing.a ? 'Edit aktivitas' : 'Tambah aktivitas'} onClose={() => setEditing(null)} wide>
          <ActivityForm initial={editing.a} series={editing.series} defaultDate={editing.date} onDone={() => setEditing(null)} />
        </Modal>
      )}
    </>
  )
}
