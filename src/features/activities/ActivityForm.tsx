import { useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { ACTIVITY_STATUSES, CATEGORIES, MAX_IMAGES, type Activity } from '../../db/models'
import { compressImage } from '../../lib/image'
import { create, update } from '../../db/repo'
import { Err, Field, Select, errMsg } from '../../components/ui'
import { useSettings } from '../../hooks'
import { eachDayOfInterval, isWeekend, parseISO } from 'date-fns'
import { fmt, today } from '../../lib/weeks'

const MAX_DAYS = 62

const parseTech = (s: string) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))]

export function ActivityForm({ initial, defaultDate, quick, onDone }: { initial?: Activity; defaultDate?: string; quick?: boolean; onDone: () => void }) {
  const settings = useSettings()
  const [f, setF] = useState(() => ({
    date: initial?.date ?? defaultDate ?? today(settings?.timezone),
    title: initial?.title ?? '',
    description: initial?.description ?? '',
    category: initial?.category ?? 'Development',
    startTime: initial?.startTime ?? '',
    endTime: initial?.endTime ?? '',
    tech: initial?.technologies.join(', ') ?? '',
    result: initial?.result ?? '',
    problems: initial?.problems ?? '',
    solutions: initial?.solutions ?? '',
    status: initial?.status ?? 'Completed',
  }))
  const [images, setImages] = useState<string[]>(initial?.images ?? [])
  const [until, setUntil] = useState('')
  const [skipWeekend, setSkipWeekend] = useState(true)
  const [more, setMore] = useState(!quick)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }))

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setErr('')
    setBusy(true)
    const next = [...images]
    const errors: string[] = []
    for (const file of Array.from(files)) {
      if (next.length >= MAX_IMAGES) { errors.push(`Maksimal ${MAX_IMAGES} foto per aktivitas.`); break }
      try { next.push(await compressImage(file)) } catch (e) { errors.push(errMsg(e)) }
    }
    setImages(next)
    setErr(errors.join(' '))
    setBusy(false)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    if (f.startTime && f.endTime && f.endTime < f.startTime) return setErr('Jam selesai harus setelah jam mulai.')
    if (until && until < f.date) return setErr('Tanggal akhir harus sama atau setelah tanggal mulai.')
    const range = until ? eachDayOfInterval({ start: parseISO(f.date), end: parseISO(until) }).filter((d) => !skipWeekend || !isWeekend(d)).map(fmt) : [f.date]
    const extra = initial ? range.filter((d) => d !== f.date) : range.slice(1)
    if (!initial && !range.length) return setErr('Tidak ada hari kerja pada rentang tanggal itu.')
    if (range.length > MAX_DAYS) return setErr(`Maksimal ${MAX_DAYS} hari sekali buat.`)
    setBusy(true)
    try {
      const { tech, ...rest } = f
      const data = { ...rest, images, technologies: parseTech(tech), category: f.category as Activity['category'], status: f.status as Activity['status'] }
      if (initial) await update('activities', initial.id, data)
      else await create('activities', { ...data, date: range[0] })
      for (const date of extra) await create('activities', { ...data, date, images: [] })
      onDone()
    } catch (e) { setErr(errMsg(e)); setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Judul aktivitas *">{(id) => <input id={id} className="input" required autoFocus value={f.title} onChange={(e) => set('title', e.target.value)} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tanggal *">{(id) => <input id={id} type="date" required className="input" value={f.date} onChange={(e) => set('date', e.target.value)} />}</Field>
        <Field label="Status">{(id) => <Select id={id} value={f.status} onChange={(v) => set('status', v)} options={ACTIVITY_STATUSES} />}</Field>
      </div>
      <div className="space-y-2">
        <Field label="Sampai tanggal" hint={initial ? 'Opsional. Isi untuk menyalin aktivitas ini ke hari-hari berikutnya; entri ini tetap, hari lain dibuat sebagai entri baru.' : 'Opsional. Isi untuk aktivitas sama selama beberapa hari; dibuat satu entri per hari.'}>{(id) => <input id={id} type="date" className="input" min={f.date} value={until} onChange={(e) => setUntil(e.target.value)} />}</Field>
        {until && (
          <>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={skipWeekend} onChange={(e) => setSkipWeekend(e.target.checked)} />Lewati Sabtu & Minggu</label>
            {images.length > 0 && <p className="muted text-xs">Foto hanya dilampirkan pada entri {initial ? 'ini' : 'hari pertama'}.</p>}
          </>
        )}
      </div>
      <Field label="Kategori">{(id) => <Select id={id} value={f.category} onChange={(v) => set('category', v)} options={CATEGORIES} />}</Field>
      <div className="space-y-2">
        <p className="text-sm font-medium">Foto dokumentasi ({images.length}/{MAX_IMAGES})</p>
        {images.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {images.map((src, i) => (
              <li key={i} className="relative">
                <img src={src} alt={`Foto ${i + 1}`} className="h-20 w-20 rounded-lg object-cover" />
                <button type="button" aria-label={`Hapus foto ${i + 1}`} className="absolute -right-2 -top-2 rounded-full bg-neutral-900 p-1 text-white" onClick={() => setImages(images.filter((_, j) => j !== i))}><X size={14} /></button>
              </li>
            ))}
          </ul>
        )}
        <label className={`btn-ghost cursor-pointer ${images.length >= MAX_IMAGES ? 'pointer-events-none opacity-50' : ''}`}>
          <ImagePlus size={16} />Tambah foto
          <input type="file" accept="image/*" multiple className="sr-only" disabled={busy || images.length >= MAX_IMAGES} onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
        </label>
        <p className="muted text-xs">Dikompres otomatis (maks 1280 px). Info lokasi/EXIF dibuang. Foto ikut dalam backup, jadi ukuran backup membesar.</p>
      </div>
      {quick && !more && <button type="button" className="btn-ghost w-full" onClick={() => setMore(true)}>Detail lainnya</button>}
      {more && (
        <>
          <Field label="Deskripsi">{(id) => <textarea id={id} rows={3} className="input" value={f.description} onChange={(e) => set('description', e.target.value)} />}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jam mulai">{(id) => <input id={id} type="time" className="input" value={f.startTime} onChange={(e) => set('startTime', e.target.value)} />}</Field>
            <Field label="Jam selesai">{(id) => <input id={id} type="time" className="input" value={f.endTime} onChange={(e) => set('endTime', e.target.value)} />}</Field>
          </div>
          <Field label="Teknologi / tools" hint="Pisahkan dengan koma">{(id) => <input id={id} className="input" value={f.tech} onChange={(e) => set('tech', e.target.value)} />}</Field>
          <Field label="Hasil kerja">{(id) => <textarea id={id} rows={2} className="input" value={f.result} onChange={(e) => set('result', e.target.value)} />}</Field>
          <Field label="Kendala">{(id) => <textarea id={id} rows={2} className="input" value={f.problems} onChange={(e) => set('problems', e.target.value)} />}</Field>
          <Field label="Solusi / tindakan">{(id) => <textarea id={id} rows={2} className="input" value={f.solutions} onChange={(e) => set('solutions', e.target.value)} />}</Field>
        </>
      )}
      <Err msg={err} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onDone}>Batal</button>
        <button className="btn-primary" disabled={busy}>{initial ? 'Simpan perubahan' : 'Simpan'}</button>
      </div>
    </form>
  )
}
