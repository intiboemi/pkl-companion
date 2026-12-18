import { useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { Empty, Field, Loading, PageHead } from '../../components/ui'
import { useLive, useSettings } from '../../hooks'
import { download, toCsv } from '../../lib/csv'
import { t } from '../../lib/labels'
import { LEVELS } from '../../lib/labels'
import { taskProgress } from '../../lib/stats'
import { fmtID, weekName } from '../../lib/weeks'

const TYPES = [
  ['activities', 'Aktivitas harian'], ['weekly', 'Ringkasan mingguan'], ['tasks', 'Penyelesaian tugas'], ['learning', 'Riwayat belajar'],
] as const
type Type = (typeof TYPES)[number][0]

export function ReportsPage() {
  const acts = useLive('activities')
  const tasks = useLive('tasks')
  const learning = useLive('learning_entries')
  const settings = useSettings()
  const [type, setType] = useState<Type>('activities')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [weekId, setWeekId] = useState('')
  const weeks = settings?.weeks ?? []

  const raw = useMemo(() => {
    if (!acts || !tasks || !learning) return null
    let lo = from, hi = to
    const w = weeks.find((x) => x.id === weekId)
    if (w) { lo = lo && lo > w.startDate ? lo : w.startDate; hi = hi && hi < w.endDate ? hi : w.endDate }
    const inR = (d: string) => (!lo || d >= lo) && (!hi || d <= hi)
    const A = acts.filter((a) => inR(a.date)).sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
    const L = learning.filter((l) => inR(l.date)).sort((a, b) => a.date.localeCompare(b.date))
    const T = tasks.filter((x) => (!weekId || x.weekId === weekId) && (!(from || to) || [x.startDate, x.deadline].some((d) => d && inR(d))))
    if (type === 'activities') return { headers: ['Tanggal', 'Mulai', 'Selesai', 'Judul', 'Kategori', 'Teknologi', 'Deskripsi', 'Hasil', 'Kendala', 'Solusi'], rows: A.map((a) => [a.date, a.startTime, a.endTime, a.title, t(a.category), a.technologies, a.description, a.result, a.problems, a.solutions]), summary: `${A.length} aktivitas pada ${new Set(A.map((a) => a.date)).size} hari` }
    if (type === 'weekly') return { headers: ['Minggu', 'Mulai', 'Selesai', 'Aktivitas', 'Hari aktif', 'Aktivitas selesai', 'Tugas selesai', 'Tugas total'], rows: weeks.filter((x) => !weekId || x.id === weekId).filter((x) => inR(x.startDate) || inR(x.endDate)).map((x) => { const wa = acts.filter((a) => a.date >= x.startDate && a.date <= x.endDate); const p = taskProgress(tasks.filter((k) => k.weekId === x.id)); return [x.label, x.startDate, x.endDate, wa.length, new Set(wa.map((a) => a.date)).size, wa.filter((a) => a.status === 'Completed').length, p.done, p.total] }), summary: 'Dihitung dari data tercatat per minggu' }
    if (type === 'tasks') { const p = taskProgress(T); return { headers: ['Minggu', 'Judul', 'Prioritas', 'Mulai', 'Deadline', 'Catatan progres', 'Hasil akhir'], rows: T.map((x) => [weekName(weeks, x.weekId), x.title, t(x.priority), x.startDate, x.deadline, x.progressNotes, x.finalResult]), summary: `${p.done} dari ${p.total} tugas selesai (${p.pct}%), tugas dibatalkan tidak dihitung` } }
    return { headers: ['Tanggal', 'Topik', 'Kategori', 'Pemahaman (1-5)', 'Ringkasan', 'Sudah dipahami', 'Perlu dipelajari', 'Referensi'], rows: L.map((l) => [l.date, l.topic, t(l.category), `${l.level} (${LEVELS[l.level]})`, l.summary, l.understood, l.toLearn, l.references]), summary: `${L.length} catatan belajar` }
  }, [acts, tasks, learning, type, from, to, weekId, weeks])

  // drop columns that are empty in every row (e.g. no times / problems recorded) so the table stays readable
  const rep = useMemo(() => {
    if (!raw) return null
    const keep = raw.headers.map((_, j) => raw.rows.length === 0 || raw.rows.some((r) => String(Array.isArray(r[j]) ? r[j].join('') : r[j] ?? '').trim() !== ''))
    return { summary: raw.summary, headers: raw.headers.filter((_, j) => keep[j]), rows: raw.rows.map((r) => r.filter((_, j) => keep[j])) }
  }, [raw])

  if (!rep || !settings) return <Loading />
  const title = TYPES.find((x) => x[0] === type)![1]
  const period = from || to ? `${fmtID(from)} – ${fmtID(to)}` : weekId ? weekName(weeks, weekId) : 'Seluruh periode'
  const fmtCell = (c: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(c)) ? fmtID(String(c)) : Array.isArray(c) ? c.join(', ') : String(c ?? ''))

  return (
    <>
      <PageHead title="Laporan">
        <button className="btn-ghost" disabled={!rep.rows.length} onClick={() => download(`pkl-laporan-${type}.csv`, toCsv(rep.headers, rep.rows), 'text/csv;charset=utf-8')}><Download size={16} />CSV</button>
        <button className="btn-primary" disabled={!rep.rows.length} onClick={() => window.print()}><Printer size={16} />Cetak / PDF</button>
      </PageHead>
      <div className="card no-print mb-4 grid gap-3 md:grid-cols-4">
        <Field label="Jenis laporan">{(id) => <select id={id} className="input" value={type} onChange={(e) => setType(e.target.value as Type)}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
        <Field label="Minggu">{(id) => <select id={id} className="input" value={weekId} onChange={(e) => setWeekId(e.target.value)}><option value="">Semua</option>{weeks.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}</select>}</Field>
        <Field label="Dari">{(id) => <input id={id} type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
        <Field label="Sampai">{(id) => <input id={id} type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
      </div>
      <p className="muted no-print mb-2 text-xs">Untuk PDF: klik Cetak / PDF, lalu pilih "Simpan sebagai PDF" di dialog cetak.</p>
      <article className="card print-area">
        <header className="mb-4 border-b border-neutral-300 pb-3">
          <h2 className="text-xl font-bold">Laporan {title}</h2>
          {settings.organization && <p>{settings.organization}</p>}
          <p className="text-sm">Periode: {period}</p>
          <p className="text-sm">{rep.summary} · dicetak {fmtID(new Date().toISOString().slice(0, 10))}</p>
        </header>
        {!rep.rows.length ? <Empty title="Tidak ada data pada filter ini" /> : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead><tr>{rep.headers.map((h) => <th key={h} className="border border-neutral-300 bg-neutral-100 p-2 dark:bg-neutral-800 print:bg-neutral-100">{h}</th>)}</tr></thead>
              <tbody>{rep.rows.map((r, i) => <tr key={i} className="align-top">{r.map((c, j) => <td key={j} className="whitespace-pre-wrap break-words border border-neutral-300 p-2">{fmtCell(c)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
      </article>
    </>
  )
}
