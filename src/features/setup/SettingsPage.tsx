import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import { saveSettings } from '../../db/repo'
import type { Settings, Week } from '../../db/models'
import { Err, Field, Loading, PageHead, errMsg } from '../../components/ui'
import { useSettings } from '../../hooks'
import { DOW, generateWeeks } from '../../lib/weeks'

const THEMES = [['light', 'Terang'], ['dark', 'Gelap'], ['system', 'Ikuti sistem']] as const
const ZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'UTC']
const iso = /^\d{4}-\d{2}-\d{2}$/

export function SettingsForm({ initial, wizard }: { initial: Settings; wizard?: boolean }) {
  const nav = useNavigate()
  const [s, setS] = useState(initial)
  const [err, setErr] = useState('')
  const [saved, setSaved] = useState(false)
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => { setSaved(false); setS((p) => ({ ...p, [k]: v })) }
  const setWeek = (i: number, patch: Partial<Week>) => set('weeks', s.weeks.map((w, j) => (j === i ? { ...w, ...patch } : w)))

  const save = async (skip = false) => {
    setErr('')
    try {
      if (s.startDate && s.endDate && s.endDate < s.startDate) throw new Error('Tanggal selesai harus setelah tanggal mulai.')
      for (const w of s.weeks) {
        if (!iso.test(w.startDate) || !iso.test(w.endDate) || w.endDate < w.startDate) throw new Error(`Rentang "${w.label || 'minggu'}" tidak valid.`)
      }
      const { key: _k, updatedAt: _u, ...patch } = s
      await saveSettings({ ...patch, setupDone: true })
      setSaved(true)
      if (wizard) nav(skip ? '/' : '/aktivitas', { replace: true })
    } catch (e) { setErr(errMsg(e)) }
  }

  const gen = () => {
    if (!s.startDate || !s.endDate) return setErr('Isi tanggal mulai dan selesai PKL dulu.')
    setErr('')
    set('weeks', generateWeeks(s.startDate, s.endDate))
  }

  return (
    <div className="space-y-4">
      <section className="card grid gap-3 md:grid-cols-2">
        <Field label="Tanggal mulai PKL">{(id) => <input id={id} type="date" className="input" value={s.startDate} onChange={(e) => set('startDate', e.target.value)} />}</Field>
        <Field label="Perkiraan tanggal selesai PKL">{(id) => <input id={id} type="date" className="input" value={s.endDate} onChange={(e) => set('endDate', e.target.value)} />}</Field>
        <Field label="Nama instansi / tempat PKL">{(id) => <input id={id} className="input" value={s.organization} onChange={(e) => set('organization', e.target.value)} />}</Field>
        <Field label="Zona waktu">{(id) => <select id={id} className="input" value={s.timezone} onChange={(e) => set('timezone', e.target.value)}>{ZONES.map((z) => <option key={z}>{z}</option>)}</select>}</Field>
        <Field label="Tema">{(id) => <select id={id} className="input" value={s.theme} onChange={(e) => set('theme', e.target.value as Settings['theme'])}>{THEMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
        <fieldset className="space-y-1 md:col-span-2">
          <legend className="text-sm font-medium">Hari libur / tidak masuk</legend>
          <div className="flex flex-wrap gap-2">
            {DOW.map(([d, l]) => (
              <label key={d} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-xl border border-neutral-300 px-3 text-sm dark:border-neutral-700">
                <input type="checkbox" checked={s.offDays.includes(d)} onChange={(e) => set('offDays', e.target.checked ? [...s.offDays, d] : s.offDays.filter((x) => x !== d))} />{l}
              </label>
            ))}
          </div>
          <p className="muted text-xs">Hari yang dicentang dilewati saat mengisi aktivitas beberapa hari sekaligus. Bisa diubah lagi di tiap aktivitas.</p>
        </fieldset>
      </section>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Minggu kerja</h2>
            <p className="muted text-sm">Atur sendiri rentang tiap minggu. Jumlah hari boleh berbeda.</p>
          </div>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={gen}>Buat otomatis (7 hari)</button>
            <button className="btn-ghost" onClick={() => set('weeks', [...s.weeks, { id: crypto.randomUUID(), label: `Minggu ${s.weeks.length + 1}`, startDate: '', endDate: '' }])}><Plus size={16} />Tambah</button>
          </div>
        </div>
        {s.weeks.length === 0 && <p className="muted text-sm">Belum ada minggu. Tugas dan review membutuhkan minggu.</p>}
        {s.weeks.map((w, i) => (
          <div key={w.id} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-neutral-200 p-2 dark:border-neutral-800 md:grid-cols-[1fr_1fr_1fr_auto]">
            <input aria-label="Nama minggu" className="input col-span-2 md:col-span-1" value={w.label} onChange={(e) => setWeek(i, { label: e.target.value })} />
            <input aria-label="Mulai" type="date" className="input" value={w.startDate} onChange={(e) => setWeek(i, { startDate: e.target.value })} />
            <input aria-label="Selesai" type="date" className="input" value={w.endDate} onChange={(e) => setWeek(i, { endDate: e.target.value })} />
            <button className="btn-ghost" aria-label={`Hapus ${w.label}`} onClick={() => set('weeks', s.weeks.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
          </div>
        ))}
        <p className="muted text-xs">Menghapus minggu tidak menghapus tugas/review yang memakainya; keduanya tampil sebagai "Tanpa minggu".</p>
      </section>

      <Err msg={err} />
      {saved && <p role="status" className="text-sm text-green-700 dark:text-green-400">Tersimpan.</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => save()}>{wizard ? 'Simpan & mulai' : 'Simpan'}</button>
        {wizard && <button className="btn-ghost" onClick={() => save(true)}>Lewati, atur nanti</button>}
      </div>
    </div>
  )
}

export function SettingsPage() {
  const s = useSettings()
  if (!s) return <Loading />
  return (
    <>
      <PageHead title="Pengaturan" />
      <SettingsForm initial={s} />
    </>
  )
}

export function Wizard() {
  const s = useSettings()
  if (!s) return <Loading />
  return (
    <div className="mx-auto max-w-2xl p-4 md:p-8">
      <h1 className="text-2xl font-bold text-red-600">Selamat datang di PKL Companion</h1>
      <p className="muted mb-1 mt-1">Catatan PKL pribadi. Semua data tersimpan hanya di browser perangkat ini, tanpa server.</p>
      <p className="muted mb-4 text-sm">Semua isian opsional dan bisa diubah nanti di Pengaturan.</p>
      <SettingsForm initial={s} wizard />
    </div>
  )
}
