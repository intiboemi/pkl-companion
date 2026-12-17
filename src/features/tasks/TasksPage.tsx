import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { History, Pencil, Plus, Trash2 } from 'lucide-react'
import { PRIORITIES, TASK_STATUSES, type Task } from '../../db/models'
import { create, remove, update } from '../../db/repo'
import { Badge, Empty, Err, Field, Loading, Modal, PageHead, Select, Text, errMsg, useConfirm } from '../../components/ui'
import { FilterBar } from '../../components/FilterBar'
import { useLive, useSettings } from '../../hooks'
import { emptyFilters, filterTasks, type Filters } from '../../lib/filter'
import { fmtID, today, weekName } from '../../lib/weeks'
import { taskProgress } from '../../lib/stats'

function TaskForm({ initial, weekId, onDone }: { initial?: Task; weekId: string; onDone: () => void }) {
  const settings = useSettings()
  const weeks = settings?.weeks ?? []
  const [f, setF] = useState({
    title: initial?.title ?? '', description: initial?.description ?? '', weekId: initial?.weekId ?? weekId,
    startDate: initial?.startDate ?? '', deadline: initial?.deadline ?? '', priority: initial?.priority ?? 'Medium',
    status: initial?.status ?? 'Not Started', progressNotes: initial?.progressNotes ?? '', finalResult: initial?.finalResult ?? '',
  })
  const [err, setErr] = useState('')
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }))
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    if (f.startDate && f.deadline && f.deadline < f.startDate) return setErr('Deadline harus setelah tanggal mulai.')
    try {
      const data = { ...f, priority: f.priority as Task['priority'], status: f.status as Task['status'] }
      if (initial) {
        const history = initial.status === data.status ? initial.history : [...initial.history, { at: new Date().toISOString(), status: data.status }]
        await update('tasks', initial.id, { ...data, history })
      } else await create('tasks', { ...data, history: [{ at: new Date().toISOString(), status: data.status }] })
      onDone()
    } catch (e) { setErr(errMsg(e)) }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Judul tugas *">{(id) => <input id={id} className="input" required autoFocus value={f.title} onChange={(e) => set('title', e.target.value)} />}</Field>
      <Field label="Minggu">{(id) => (
        <select id={id} className="input" value={f.weekId} onChange={(e) => set('weekId', e.target.value)}>
          <option value="">Tanpa minggu</option>
          {weeks.map((w) => <option key={w.id} value={w.id}>{w.label} ({fmtID(w.startDate)} – {fmtID(w.endDate)})</option>)}
        </select>)}
      </Field>
      <Field label="Deskripsi">{(id) => <textarea id={id} rows={3} className="input" value={f.description} onChange={(e) => set('description', e.target.value)} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tanggal mulai">{(id) => <input id={id} type="date" className="input" value={f.startDate} onChange={(e) => set('startDate', e.target.value)} />}</Field>
        <Field label="Deadline">{(id) => <input id={id} type="date" className="input" value={f.deadline} onChange={(e) => set('deadline', e.target.value)} />}</Field>
        <Field label="Prioritas">{(id) => <Select id={id} value={f.priority} onChange={(v) => set('priority', v)} options={PRIORITIES} />}</Field>
        <Field label="Status">{(id) => <Select id={id} value={f.status} onChange={(v) => set('status', v)} options={TASK_STATUSES} />}</Field>
      </div>
      <Field label="Catatan progres">{(id) => <textarea id={id} rows={3} className="input" value={f.progressNotes} onChange={(e) => set('progressNotes', e.target.value)} />}</Field>
      <Field label="Hasil akhir">{(id) => <textarea id={id} rows={2} className="input" value={f.finalResult} onChange={(e) => set('finalResult', e.target.value)} />}</Field>
      <Err msg={err} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onDone}>Batal</button>
        <button className="btn-primary">{initial ? 'Simpan perubahan' : 'Simpan'}</button>
      </div>
    </form>
  )
}

const stripe: Record<string, string> = { High: 'border-l-red-600', Medium: 'border-l-amber-500', Low: 'border-l-neutral-400' }

export function TasksPage() {
  const all = useLive('tasks')
  const settings = useSettings()
  const [f, setF] = useState<Filters>(emptyFilters)
  const [prio, setPrio] = useState('')
  const [editing, setEditing] = useState<{ t?: Task } | null>(null)
  const [hist, setHist] = useState<Task | null>(null)
  const [err, setErr] = useState('')
  const [confirm, node] = useConfirm()
  const weeks = settings?.weeks ?? []
  const list = useMemo(() => filterTasks(all ?? [], f, prio), [all, f, prio])
  if (!all || !settings) return <Loading />
  const todayStr = today(settings.timezone)
  const overall = taskProgress(list)
  const byWeek = [...new Set(list.map((x) => x.weekId))].sort((a, b) => (weeks.find((w) => w.id === a)?.startDate ?? '9999').localeCompare(weeks.find((w) => w.id === b)?.startDate ?? '9999'))
  const del = async (x: Task) => { if (await confirm(`Hapus tugas "${x.title}"?`, 'Hapus')) remove('tasks', x.id).catch((e) => setErr(errMsg(e))) }

  return (
    <>
      <PageHead title="Tugas Mingguan"><button className="btn-primary" onClick={() => setEditing({})}><Plus size={16} />Tambah tugas</button></PageHead>
      {!weeks.length && <p className="card mb-4 text-sm">Belum ada minggu. <Link className="font-medium text-red-600 underline" to="/pengaturan">Atur minggu kerja</Link> agar tugas bisa dikelompokkan.</p>}
      <FilterBar f={f} set={(p) => setF({ ...f, ...p })} weeks={weeks} statuses={TASK_STATUSES} />
      <div className="no-print mb-4"><select aria-label="Prioritas" className="input md:max-w-xs" value={prio} onChange={(e) => setPrio(e.target.value)}><option value="">Semua prioritas</option>{PRIORITIES.map((p) => <option key={p} value={p}>{p === 'High' ? 'Tinggi' : p === 'Medium' ? 'Sedang' : 'Rendah'}</option>)}</select></div>
      {overall.total > 0 && (
        <div className="card mb-4">
          <div className="mb-1 flex justify-between text-sm"><span>Progres (tanpa yang dibatalkan)</span><span>{overall.done}/{overall.total} · {overall.pct}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800" role="progressbar" aria-valuenow={overall.pct} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-red-600 transition-[width] duration-500 ease-out" style={{ width: `${overall.pct}%` }} /></div>
        </div>
      )}
      <Err msg={err} />
      {!list.length ? (
        <Empty title={all.length ? 'Tidak ada tugas yang cocok' : 'Belum ada tugas'} hint={all.length ? 'Ubah filter.' : 'Tambahkan tugas dan tetapkan minggunya.'} />
      ) : byWeek.map((wid) => {
        const items = list.filter((x) => x.weekId === wid)
        const p = taskProgress(items)
        return (
          <section key={wid} className="mb-6">
            <h2 className="mb-2 flex flex-wrap items-baseline gap-2 font-semibold">{weekName(weeks, wid)}<span className="muted text-sm font-normal">{p.done}/{p.total} selesai</span></h2>
            <ul className="space-y-2">
              {items.map((x) => (
                <li key={x.id} className={`card border-l-4 ${stripe[x.priority]}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className={`break-words font-medium ${x.status === 'Cancelled' ? 'line-through' : ''}`}>{x.title}</p>
                      <p className="muted text-xs">{x.startDate && `Mulai ${fmtID(x.startDate)} · `}Deadline {fmtID(x.deadline)}{x.deadline && x.deadline < todayStr && x.status !== 'Completed' && x.status !== 'Cancelled' && <strong className="text-red-600"> · terlambat</strong>}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button className="btn-ghost !min-h-9 !px-2" aria-label={`Riwayat ${x.title}`} onClick={() => setHist(x)}><History size={16} /></button>
                      <button className="btn-ghost !min-h-9 !px-2" aria-label={`Edit ${x.title}`} onClick={() => setEditing({ t: x })}><Pencil size={16} /></button>
                      <button className="btn-ghost !min-h-9 !px-2" aria-label={`Hapus ${x.title}`} onClick={() => del(x)}><Trash2 size={16} /></button>
                    </div>
                  </div>
                  <div className="my-2 flex flex-wrap gap-1"><Badge v={x.status} /><span className="text-xs">Prioritas: <Badge v={x.priority} /></span></div>
                  <dl className="space-y-1"><Text label="Deskripsi" v={x.description} /><Text label="Catatan progres" v={x.progressNotes} /><Text label="Hasil akhir" v={x.finalResult} /></dl>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      {editing && <Modal title={editing.t ? 'Edit tugas' : 'Tambah tugas'} onClose={() => setEditing(null)} wide><TaskForm initial={editing.t} weekId={f.weekId} onDone={() => setEditing(null)} /></Modal>}
      {hist && (
        <Modal title={`Riwayat: ${hist.title}`} onClose={() => setHist(null)}>
          <ol className="space-y-2 text-sm">
            {hist.history.length ? hist.history.map((h, i) => <li key={i}>{new Date(h.at).toLocaleString('id-ID')} — <Badge v={h.status} /></li>) : <li className="muted">Belum ada riwayat.</li>}
          </ol>
          <p className="muted mt-3 text-xs">Dibuat {new Date(hist.createdAt).toLocaleString('id-ID')} · diubah {new Date(hist.updatedAt).toLocaleString('id-ID')}</p>
        </Modal>
      )}
      {node}
    </>
  )
}
