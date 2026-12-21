import { useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { ACTIVITY_STATUSES, CATEGORIES, MAX_IMAGES, type Activity } from '../../db/models'
import { compressImage } from '../../lib/image'
import { create, newId, remove, update } from '../../db/repo'
import { Err, Field, Select, errMsg } from '../../components/ui'
import { useSettings } from '../../hooks'
import { differenceInCalendarDays, eachDayOfInterval, parseISO } from 'date-fns'
import { DOW, fmt, seriesOff, today } from '../../lib/weeks'

const MAX_DAYS = 62

const parseTech = (s: string) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))]

/** `series` = semua entri sehari-hari dengan seriesId sama (urut tanggal); `initial` = entri pertama. */
export function ActivityForm({ initial, series, defaultDate, quick, onDone }: { initial?: Activity; series?: Activity[]; defaultDate?: string; quick?: boolean; onDone: () => void }) {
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
  const [until, setUntil] = useState(() => (series && series.length > 1 ? series[series.length - 1].date : ''))
  const [offPick, setOffPick] = useState<number[] | null>(null)
  const off = offPick ?? seriesOff(series, settings?.offDays ?? [0, 6])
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
    if (until && differenceInCalendarDays(parseISO(until), parseISO(f.date)) >= MAX_DAYS) return setErr(`Maksimal ${MAX_DAYS} hari.`)
    const range = until ? eachDayOfInterval({ start: parseISO(f.date), end: parseISO(until) }).filter((d) => !off.includes(d.getDay())).map(fmt) : [f.date]
    if (!range.length) return setErr('Semua hari dalam rentang itu dikecualikan. Kurangi hari yang dilewati.')
    setBusy(true)
    try {
      const { tech, ...rest } = f
      const data = { ...rest, technologies: parseTech(tech), category: f.category as Activity['category'], status: f.status as Activity['status'] }
      // satu rekaman per hari (laporan tetap per hari); seriesId hanya untuk menampilkan sebagai satu entri di tab Aktivitas
      const sid = range.length > 1 ? (initial?.seriesId ?? newId()) : undefined
      const slot = (date: string, i: number) => ({ ...data, date, seriesId: sid, images: i ? [] : images })
      const old = [...(series ?? (initial ? [initial] : []))].sort((a, b) => a.date.localeCompare(b.date))
      const spare = old.filter((a) => !range.includes(a.date)) // dipakai ulang agar id tetap bila tanggal digeser
      for (const [i, d] of range.entries()) {
        const cur = old.find((a) => a.date === d) ?? spare.shift()
        if (cur) await update('activities', cur.id, slot(d, i))
        else await create('activities', slot(d, i))
      }
      for (const a of spare) await remove('activities', a.id)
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
        <Field label="Sampai tanggal" hint="Opsional. Isi untuk aktivitas sama selama beberapa hari. Tampil sebagai satu entri di tab Aktivitas, tetap dihitung per hari di laporan.">{(id) => <input id={id} type="date" className="input" min={f.date} value={until} onChange={(e) => setUntil(e.target.value)} />}</Field>
        {until && (
          <>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">Hari yang dilewati</legend>
              <div className="flex flex-wrap gap-2">
                {DOW.map(([d, l]) => (
                  <label key={d} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-xl border border-neutral-300 px-3 text-sm dark:border-neutral-700">
                    <input type="checkbox" checked={off.includes(d)} onChange={(e) => setOffPick(e.target.checked ? [...off, d] : off.filter((x) => x !== d))} />{l}
                  </label>
                ))}
              </div>
              <p className="muted mt-1 text-xs">Bawaan dari Pengaturan. Hanya berlaku untuk aktivitas ini.</p>
            </fieldset>
            {series && series.length > 1 && <p className="muted text-xs">Mengubah rentang menambah atau menghapus hari di ujungnya. Semua hari ikut berubah sesuai isian form ini.</p>}
            {images.length > 0 && <p className="muted text-xs">Foto hanya dilampirkan pada hari pertama.</p>}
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
