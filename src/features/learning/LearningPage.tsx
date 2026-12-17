import { useMemo, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { LEARNING_CATEGORIES, type LearningEntry } from '../../db/models'
import { create, remove, update } from '../../db/repo'
import { Badge, Empty, Err, Field, Loading, Modal, PageHead, Select, Text, errMsg, useConfirm } from '../../components/ui'
import { FilterBar } from '../../components/FilterBar'
import { useLive, useSettings } from '../../hooks'
import { emptyFilters, filterLearning, type Filters } from '../../lib/filter'
import { LEVELS } from '../../lib/labels'
import { fmtID, today } from '../../lib/weeks'

function LearningForm({ initial, onDone }: { initial?: LearningEntry; onDone: () => void }) {
  const settings = useSettings()
  const [f, setF] = useState({
    topic: initial?.topic ?? '', category: initial?.category ?? 'Programming', date: initial?.date ?? today(settings?.timezone),
    description: initial?.description ?? '', summary: initial?.summary ?? '', understood: initial?.understood ?? '',
    toLearn: initial?.toLearn ?? '', references: initial?.references ?? '', level: initial?.level ?? 3,
  })
  const [err, setErr] = useState('')
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))
  const area = (k: 'description' | 'summary' | 'understood' | 'toLearn' | 'references', label: string) => (
    <Field label={label}>{(id) => <textarea id={id} rows={2} className="input" value={f[k]} onChange={(e) => set(k, e.target.value)} />}</Field>
  )
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const data = { ...f, category: f.category as LearningEntry['category'] }
      if (initial) await update('learning_entries', initial.id, data)
      else await create('learning_entries', data)
      onDone()
    } catch (e) { setErr(errMsg(e)) }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Topik *">{(id) => <input id={id} required autoFocus className="input" value={f.topic} onChange={(e) => set('topic', e.target.value)} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kategori">{(id) => <Select id={id} value={f.category} onChange={(v) => set('category', v as LearningEntry['category'])} options={LEARNING_CATEGORIES} />}</Field>
        <Field label="Tanggal belajar">{(id) => <input id={id} type="date" required className="input" value={f.date} onChange={(e) => set('date', e.target.value)} />}</Field>
      </div>
      {area('description', 'Deskripsi')}{area('summary', 'Ringkasan')}{area('understood', 'Yang sudah saya pahami')}{area('toLearn', 'Yang masih perlu dipelajari')}{area('references', 'Referensi')}
      <Field label="Tingkat pemahaman (penilaian sendiri)">{(id) => (
        <select id={id} className="input" value={f.level} onChange={(e) => set('level', Number(e.target.value))}>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} — {LEVELS[n]}</option>)}
        </select>)}
      </Field>
      <Err msg={err} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onDone}>Batal</button>
        <button className="btn-primary">{initial ? 'Simpan perubahan' : 'Simpan'}</button>
      </div>
    </form>
  )
}

export function LearningPage() {
  const all = useLive('learning_entries')
  const settings = useSettings()
  const [f, setF] = useState<Filters>(emptyFilters)
  const [editing, setEditing] = useState<{ l?: LearningEntry } | null>(null)
  const [confirm, node] = useConfirm()
  const weeks = settings?.weeks ?? []
  const list = useMemo(() => filterLearning(all ?? [], f, weeks), [all, f, weeks])
  if (!all || !settings) return <Loading />
  return (
    <>
      <PageHead title="Jurnal Belajar"><button className="btn-primary" onClick={() => setEditing({})}><Plus size={16} />Tambah</button></PageHead>
      <FilterBar f={f} set={(p) => setF({ ...f, ...p })} weeks={weeks} categories={LEARNING_CATEGORIES} />
      {!list.length ? <Empty title={all.length ? 'Tidak ada catatan yang cocok' : 'Belum ada catatan belajar'} hint={all.length ? 'Ubah filter.' : 'Catat hal teknis maupun non-teknis yang kamu pelajari.'} /> : (
        <ul className="space-y-2">
          {list.map((l) => (
            <li key={l.id} className="card space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><p className="break-words font-medium">{l.topic}</p><p className="muted text-xs">{fmtID(l.date)} · Pemahaman {l.level}/5 ({LEVELS[l.level]})</p></div>
                <div className="flex shrink-0 gap-1">
                  <button className="btn-ghost !min-h-9 !px-2" aria-label={`Edit ${l.topic}`} onClick={() => setEditing({ l })}><Pencil size={16} /></button>
                  <button className="btn-ghost !min-h-9 !px-2" aria-label={`Hapus ${l.topic}`} onClick={async () => { if (await confirm(`Hapus catatan "${l.topic}"?`, 'Hapus')) remove('learning_entries', l.id) }}><Trash2 size={16} /></button>
                </div>
              </div>
              <Badge v={l.category} />
              <dl className="space-y-1"><Text label="Deskripsi" v={l.description} /><Text label="Ringkasan" v={l.summary} /><Text label="Sudah dipahami" v={l.understood} /><Text label="Perlu dipelajari" v={l.toLearn} /><Text label="Referensi" v={l.references} /></dl>
            </li>
          ))}
        </ul>
      )}
      {editing && <Modal title={editing.l ? 'Edit catatan belajar' : 'Tambah catatan belajar'} onClose={() => setEditing(null)} wide><LearningForm initial={editing.l} onDone={() => setEditing(null)} /></Modal>}
      {node}
    </>
  )
}
