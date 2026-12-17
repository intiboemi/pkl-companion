import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, CheckCircle2, Download, RotateCcw, Upload } from 'lucide-react'
import { db } from '../../db/db'
import { Badge, Err, Loading, Modal, PageHead, errMsg, useConfirm } from '../../components/ui'
import { useDevice } from '../../hooks'
import { KIND_LABEL } from '../../lib/labels'
import { download } from '../../lib/csv'
import { applyMerge, applyReplace, backupFilename, checkIntegrity, conflictsOf, createBackup, markBackupDone, parseBackup, planMerge, restoreSnapshot, summarizePlan, type Backup, type PlanItem } from '../../lib/backup'
import { KINDS } from '../../db/models'

const dt = (s?: string | null) => (s ? new Date(s).toLocaleString('id-ID') : '-')
const label = (p: PlanItem) => (p.imported as { title?: string; topic?: string } | undefined)?.title ?? (p.imported as { topic?: string })?.topic ?? (p.local as { title?: string; topic?: string } | undefined)?.title ?? p.id.slice(0, 8)
const SKIP = new Set(['id', 'createdAt', 'schemaVersion'])

function Diff({ p }: { p: PlanItem }) {
  const keys = [...new Set([...Object.keys(p.local ?? {}), ...Object.keys(p.imported ?? {})])].filter((k) => !SKIP.has(k))
  const show = (v: unknown) => Array.isArray(v) && v.some((x) => typeof x === 'string' && x.startsWith('data:image/')) ? `${v.length} foto (${v.reduce((n: number, x: string) => n + x.length, 0)} karakter)` : (v === null || v === '' || v === undefined ? '—' : Array.isArray(v) || typeof v === 'object' ? JSON.stringify(v) : String(v))
  return (
    <div className="overflow-x-auto"><table className="w-full text-left text-xs">
      <thead><tr><th className="p-1">Field</th><th className="p-1">Lokal</th><th className="p-1">Impor</th></tr></thead>
      <tbody>{keys.map((k) => { const a = show((p.local as Record<string, unknown>)?.[k]), b = show((p.imported as Record<string, unknown>)?.[k]); return (
        <tr key={k} className={a !== b ? 'bg-amber-50 dark:bg-amber-950' : ''}><td className="p-1 font-medium">{k}</td><td className="whitespace-pre-wrap break-words p-1">{a}</td><td className="whitespace-pre-wrap break-words p-1">{b}</td></tr>) })}</tbody>
    </table></div>
  )
}

export function DataPage() {
  const device = useDevice()
  const history = useLiveQuery(() => db.import_history.orderBy('at').reverse().toArray(), [])
  const integrity = useLiveQuery(async () => ({ issues: await checkIntegrity(), counts: await Promise.all(KINDS.map(async (k) => [k, await db.table(k).filter((r) => !r.deletedAt).count()] as const)) }), [])
  const fileRef = useRef<HTMLInputElement>(null)
  const [backup, setBackup] = useState<Backup | null>(null)
  const [plan, setPlan] = useState<PlanItem[]>([])
  const [res, setRes] = useState<Record<string, 'local' | 'imported'>>({})
  const [errs, setErrs] = useState<string[]>([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [review, setReview] = useState<PlanItem | null>(null)
  const [confirm, node] = useConfirm()
  if (!history || !integrity) return <Loading />

  const exportAll = async () => {
    setMsg(''); setErrs([])
    try {
      const b = await createBackup()
      download(backupFilename(), JSON.stringify(b, null, 2), 'application/json')
      await markBackupDone()
      setMsg('Backup diunduh. Simpan berkasnya di tempat aman (bukan hanya di perangkat ini).')
    } catch (e) { setErrs([errMsg(e)]) }
  }

  const pick = async (file?: File) => {
    setMsg(''); setBackup(null); setErrs([])
    if (!file) return
    try {
      const r = parseBackup(await file.text())
      if (!r.ok) return setErrs(r.errors)
      setBackup(r.backup)
      setPlan(await planMerge(r.backup)); setRes({})
    } catch (e) { setErrs([errMsg(e)]) }
    finally { if (fileRef.current) fileRef.current.value = '' }
  }

  const doMerge = async () => {
    if (!backup) return
    if (!(await confirm('Gabungkan data impor ke database lokal? Data lokal tidak ditimpa tanpa pilihanmu pada konflik.', 'Gabungkan', false))) return
    setBusy(true)
    try { const n = await applyMerge(backup, plan, res); setMsg(`Merge selesai: ${n} rekaman diterapkan.`); setBackup(null) }
    catch (e) { setErrs([errMsg(e)]) } finally { setBusy(false) }
  }

  const doReplace = async () => {
    if (!backup) return
    const c = Object.values(backup.meta.counts).slice(0, 4).reduce((a, b) => a + b, 0)
    if (!(await confirm(`REPLACE akan MENGHAPUS seluruh data lokal dan menggantinya dengan ${c} rekaman dari backup (${dt(backup.meta.exportedAt)}).\n\nCadangan pengaman data saat ini otomatis disimpan di Riwayat Impor dan bisa dipulihkan.`, 'Ya, ganti database'))) return
    setBusy(true)
    try {
      const { safety } = await applyReplace(backup)
      download(`pkl-companion-safety-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`, JSON.stringify(safety, null, 2), 'application/json')
      setMsg('Replace selesai. Cadangan pengaman juga diunduh sebagai berkas.'); setBackup(null)
    } catch (e) { setErrs([`Replace gagal, data lokal tidak berubah. Detail: ${errMsg(e)}`]) } finally { setBusy(false) }
  }

  const restore = async (id: string) => {
    if (!(await confirm('Pulihkan database ke snapshot ini? Data saat ini akan diganti (snapshot baru dibuat dulu).', 'Pulihkan'))) return
    try { await restoreSnapshot(id); setMsg('Snapshot dipulihkan.') } catch (e) { setErrs([errMsg(e)]) }
  }

  const sum = plan.length ? summarizePlan(plan) : null
  const conflicts = conflictsOf(plan)
  const unresolved = conflicts.filter((c) => !res[c.id]).length

  return (
    <>
      <PageHead title="Manajemen Data" />
      <p className="card mb-4 text-sm">Data tersimpan <strong>hanya di browser perangkat ini</strong>. Menginstal PWA di perangkat lain tidak membagikan data. Pindahkan data lewat backup JSON. Tidak ada sinkronisasi otomatis.</p>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card space-y-2">
          <h2 className="font-semibold">Export backup lengkap</h2>
          <p className="muted text-sm">Terakhir backup: {dt(device?.lastBackupAt)}</p>
          <button className="btn-primary" onClick={exportAll}><Download size={16} />Unduh backup</button>
        </section>
        <section className="card space-y-2">
          <h2 className="font-semibold">Impor backup</h2>
          <p className="muted text-sm">Berkas divalidasi dulu. Tidak ada yang berubah sebelum kamu mengonfirmasi.</p>
          <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" id="file" onChange={(e) => pick(e.target.files?.[0])} />
          <label htmlFor="file" className="btn-ghost cursor-pointer"><Upload size={16} />Pilih berkas…</label>
        </section>
      </div>

      {errs.length > 0 && <div className="mt-4 space-y-1" role="alert"><p className="flex items-center gap-2 font-medium text-red-700"><AlertTriangle size={16} />Impor ditolak. Data lokal tidak berubah.</p>{errs.map((e, i) => <Err key={i} msg={e} />)}</div>}
      {msg && <p role="status" className="mt-4 rounded-xl bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-200">{msg}</p>}

      {backup && sum && (
        <section className="card mt-4 space-y-3">
          <h2 className="font-semibold">Pratinjau impor</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
            <div><dt className="muted">Dibuat</dt><dd>{dt(backup.meta.exportedAt)}</dd></div>
            <div><dt className="muted">Perangkat sumber</dt><dd className="break-all">{backup.meta.deviceId.slice(0, 8)}{backup.meta.deviceId === device?.deviceId && ' (perangkat ini)'}</dd></div>
            <div><dt className="muted">Versi format / app</dt><dd>v{backup.meta.formatVersion} / {backup.meta.appVersion}</dd></div>
            <div><dt className="muted">Isi</dt><dd>{KINDS.map((k) => `${KIND_LABEL[k]} ${backup.meta.counts[k] ?? 0}`).join(' · ')}</dd></div>
          </dl>
          <div className="grid grid-cols-2 gap-2 text-center md:grid-cols-5">
            {([['Baru', sum.new], ['Sudah ada', sum.existing], ['Lebih baru', sum.updated], ['Konflik', sum.conflicts], ['Terhapus', sum.deleted]] as const).map(([l, n]) => <div key={l} className="rounded-xl border border-neutral-200 p-2 dark:border-neutral-800"><p className="text-2xl font-semibold">{n}</p><p className="muted text-xs">{l}</p></div>)}
          </div>

          {conflicts.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-medium">Konflik ({unresolved} belum dipilih)</h3>
              <div className="flex gap-2"><button className="btn-ghost" onClick={() => setRes(Object.fromEntries(conflicts.map((c) => [c.id, 'local'])))}>Semua: pertahankan lokal</button><button className="btn-ghost" onClick={() => setRes(Object.fromEntries(conflicts.map((c) => [c.id, 'imported'])))}>Semua: pakai impor</button></div>
              <ul className="space-y-2">{conflicts.map((c) => (
                <li key={c.id} className="rounded-xl border border-neutral-200 p-2 dark:border-neutral-800">
                  <p className="text-sm font-medium">{KIND_LABEL[c.kind]}: {label(c)}</p>
                  <p className="muted text-xs">Lokal diubah {dt(c.local?.updatedAt)}{c.local?.deletedAt && ' (dihapus)'} · Impor diubah {dt(c.imported?.updatedAt)}{c.imported?.deletedAt && ' (dihapus)'}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button className={res[c.id] === 'local' ? 'btn-primary' : 'btn-ghost'} aria-pressed={res[c.id] === 'local'} onClick={() => setRes({ ...res, [c.id]: 'local' })}>Pertahankan lokal</button>
                    <button className={res[c.id] === 'imported' ? 'btn-primary' : 'btn-ghost'} aria-pressed={res[c.id] === 'imported'} onClick={() => setRes({ ...res, [c.id]: 'imported' })}>Pakai impor</button>
                    <button className="btn-ghost" onClick={() => setReview(c)}>Bandingkan</button>
                  </div>
                </li>))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button className="btn-primary" disabled={busy || unresolved > 0} onClick={doMerge}>Merge (gabungkan){unresolved > 0 && ` · selesaikan ${unresolved} konflik`}</button>
            <button className="btn-danger" disabled={busy} onClick={doReplace}>Replace (ganti seluruh database)</button>
            <button className="btn-ghost" onClick={() => setBackup(null)}>Batal</button>
          </div>
        </section>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="card space-y-2">
          <h2 className="font-semibold">Status integritas</h2>
          {integrity.issues.length === 0 ? <p className="flex items-center gap-2 text-sm text-green-700 dark:text-green-400"><CheckCircle2 size={16} />Tidak ada masalah ditemukan.</p> : (
            <><p className="flex items-center gap-2 text-sm text-red-700"><AlertTriangle size={16} />{integrity.issues.length} masalah:</p><ul className="list-disc pl-5 text-sm">{integrity.issues.slice(0, 10).map((i, k) => <li key={k} className="break-all">{i}</li>)}</ul></>
          )}
          <p className="muted text-xs">{integrity.counts.map(([k, n]) => `${KIND_LABEL[k]}: ${n}`).join(' · ')}</p>
          <p className="muted text-xs">ID perangkat: {device?.deviceId ?? '-'}</p>
        </section>

        <section className="card space-y-2">
          <h2 className="font-semibold">Riwayat impor</h2>
          {history.length === 0 ? <p className="muted text-sm">Belum ada impor.</p> : (
            <ul className="space-y-2">{history.slice(0, 10).map((h) => (
              <li key={h.id} className="rounded-xl border border-neutral-200 p-2 text-sm dark:border-neutral-800">
                <div className="flex items-center justify-between gap-2"><span>{dt(h.at)} · {h.mode === 'merge' ? 'Merge' : 'Replace'}</span><Badge v={h.result === 'success' ? 'Completed' : 'Blocked'} /></div>
                <p className="muted text-xs">{h.note} · sumber {h.sourceDeviceId.slice(0, 8)}</p>
                {h.snapshot && <button className="btn-ghost mt-1 !min-h-9" onClick={() => restore(h.id)}><RotateCcw size={14} />Pulihkan snapshot sebelum impor</button>}
              </li>))}
            </ul>
          )}
        </section>
      </div>

      {review && (
        <Modal title={`Bandingkan: ${label(review)}`} onClose={() => setReview(null)} wide>
          <Diff p={review} />
          <div className="mt-3 flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => { setRes({ ...res, [review.id]: 'local' }); setReview(null) }}>Pertahankan lokal</button>
            <button className="btn-primary" onClick={() => { setRes({ ...res, [review.id]: 'imported' }); setReview(null) }}>Pakai impor</button>
          </div>
        </Modal>
      )}
      {node}
    </>
  )
}
