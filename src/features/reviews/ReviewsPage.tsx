import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, RefreshCw, Trash2 } from 'lucide-react'
import type { Week, WeeklyReview } from '../../db/models'
import { create, remove, update } from '../../db/repo'
import { Empty, Err, Field, Loading, Modal, PageHead, Text, errMsg, useConfirm } from '../../components/ui'
import { useLive, useSettings } from '../../hooks'
import { draftReview } from '../../lib/stats'
import { fmtID } from '../../lib/weeks'

const FIELDS = [
  ['summary', 'Ringkasan aktivitas minggu ini'], ['completedTasks', 'Tugas selesai'], ['incompleteTasks', 'Tugas belum selesai'],
  ['newKnowledge', 'Pengetahuan baru'], ['challenges', 'Tantangan'], ['solutions', 'Solusi'], ['evaluation', 'Evaluasi pribadi'], ['nextTargets', 'Target minggu depan'],
] as const
type Body = Pick<WeeklyReview, (typeof FIELDS)[number][0]>

function ReviewForm({ week, initial, onDone }: { week: Week; initial?: WeeklyReview; onDone: () => void }) {
  const acts = useLive('activities')
  const tasks = useLive('tasks')
  const learning = useLive('learning_entries')
  const [body, setBody] = useState<Body | null>(() => initial ?? null)
  const [err, setErr] = useState('')
  const ready = acts && tasks && learning
  const draft = () => {
    if (!ready) return
    const d = draftReview(week, acts, tasks, learning)
    setBody((p) => ({ evaluation: '', nextTargets: '', ...p, ...d }))
  }
  const cur: Body = body ?? { summary: '', completedTasks: '', incompleteTasks: '', newKnowledge: '', challenges: '', solutions: '', evaluation: '', nextTargets: '' }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (initial) await update('weekly_reviews', initial.id, cur)
      else await create('weekly_reviews', { weekId: week.id, ...cur })
      onDone()
    } catch (e) { setErr(errMsg(e)) }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="card flex flex-wrap items-center justify-between gap-2 !bg-neutral-50 dark:!bg-neutral-800">
        <p className="text-sm">Draf diambil dari aktivitas, tugas, dan catatan belajar {week.label}. Hanya data tercatat; tugas belum selesai tetap tertulis belum selesai.</p>
        <button type="button" className="btn-ghost" disabled={!ready} onClick={draft}><RefreshCw size={16} />{initial ? 'Isi ulang dari data' : 'Buat draf'}</button>
      </div>
      {initial && <p className="muted text-xs">"Isi ulang" menimpa isian ringkasan, tugas, pengetahuan, tantangan, dan solusi di form ini (belum tersimpan sampai kamu menekan Simpan).</p>}
      {FIELDS.map(([k, label]) => (
        <Field key={k} label={label}>{(id) => <textarea id={id} rows={k === 'summary' ? 6 : 3} className="input" value={cur[k]} onChange={(e) => setBody({ ...cur, [k]: e.target.value })} />}</Field>
      ))}
      <Err msg={err} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onDone}>Batal</button>
        <button className="btn-primary">Simpan review</button>
      </div>
    </form>
  )
}

export function ReviewsPage() {
  const reviews = useLive('weekly_reviews')
  const settings = useSettings()
  const [editing, setEditing] = useState<{ week: Week; r?: WeeklyReview } | null>(null)
  const [confirm, node] = useConfirm()
  if (!reviews || !settings) return <Loading />
  const weeks = settings.weeks
  if (!weeks.length) return (<><PageHead title="Review Mingguan" /><Empty title="Belum ada minggu" hint="Review dibuat per minggu. Atur minggu kerja di Pengaturan." action={<Link className="btn-primary" to="/pengaturan">Buka Pengaturan</Link>} /></>)
  const orphan = reviews.filter((r) => !weeks.some((w) => w.id === r.weekId))
  return (
    <>
      <PageHead title="Review Mingguan" />
      <ul className="space-y-3">
        {weeks.map((w) => {
          const r = reviews.find((x) => x.weekId === w.id)
          return (
            <li key={w.id} className="card space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><p className="font-medium">{w.label}</p><p className="muted text-xs">{fmtID(w.startDate)} – {fmtID(w.endDate)}</p></div>
                <div className="flex gap-1">
                  <button className="btn-primary" onClick={() => setEditing({ week: w, r })}>{r ? <><Pencil size={16} />Edit</> : 'Tulis review'}</button>
                  {r && <button className="btn-ghost" aria-label={`Hapus review ${w.label}`} onClick={async () => { if (await confirm(`Hapus review ${w.label}?`, 'Hapus')) remove('weekly_reviews', r.id) }}><Trash2 size={16} /></button>}
                </div>
              </div>
              {r ? <dl className="space-y-2">{FIELDS.map(([k, l]) => <Text key={k} label={l} v={r[k]} />)}</dl> : <p className="muted text-sm">Belum direview.</p>}
            </li>
          )
        })}
      </ul>
      {orphan.length > 0 && <p className="muted mt-4 text-sm">{orphan.length} review terkait minggu yang sudah dihapus dari pengaturan. Tambahkan kembali minggunya atau ekspor lewat Laporan/Data.</p>}
      {editing && <Modal title={`Review ${editing.week.label}`} onClose={() => setEditing(null)} wide><ReviewForm week={editing.week} initial={editing.r} onDone={() => setEditing(null)} /></Modal>}
      {node}
    </>
  )
}
