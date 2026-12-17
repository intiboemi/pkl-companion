import { z } from 'zod'
import { db as defaultDb, type PklDB } from '../db/db'
import { ActivitySchema, KINDS, LearningSchema, ReviewSchema, SCHEMA_VERSION, SettingsSchema, TaskSchema, TombstoneSchema, schemas, type Kind, type Settings } from '../db/models'
import { ensureDevice, newId, nowIso } from '../db/repo'

export const BACKUP_FORMAT = 1
export const APP_VERSION = '1.0.0'
export const MAX_BACKUP_BYTES = 200 * 1024 * 1024
export const SNAPSHOTS_KEPT = 3

const BackupSchema = z.object({
  meta: z.object({
    formatVersion: z.number().int(),
    appVersion: z.string(),
    exportedAt: z.iso.datetime(),
    deviceId: z.string(),
    counts: z.record(z.string(), z.number()),
  }),
  data: z.object({
    activities: z.array(ActivitySchema),
    tasks: z.array(TaskSchema),
    learning_entries: z.array(LearningSchema),
    weekly_reviews: z.array(ReviewSchema),
    deletion_tombstones: z.array(TombstoneSchema),
    app_settings: SettingsSchema.nullable(),
  }),
})
export type Backup = z.infer<typeof BackupSchema>
type AnyRec = Record<string, any> & { id: string; updatedAt: string; deletedAt: string | null }

export const backupFilename = (d = new Date()) => `pkl-companion-backup-${d.toISOString().slice(0, 10)}.json`

export async function createBackup(db: PklDB = defaultDb): Promise<Backup> {
  const device = await ensureDevice(db)
  const [activities, tasks, learning_entries, weekly_reviews, deletion_tombstones, settings] = await Promise.all([
    db.activities.toArray(),
    db.tasks.toArray(),
    db.learning_entries.toArray(),
    db.weekly_reviews.toArray(),
    db.deletion_tombstones.toArray(),
    db.app_settings.get('main'),
  ])
  const live = (r: { deletedAt: string | null }[]) => r.filter((x) => !x.deletedAt).length
  return {
    meta: {
      formatVersion: BACKUP_FORMAT,
      appVersion: APP_VERSION,
      exportedAt: nowIso(),
      deviceId: device.deviceId,
      counts: {
        activities: live(activities),
        tasks: live(tasks),
        learning_entries: live(learning_entries),
        weekly_reviews: live(weekly_reviews),
        deletion_tombstones: deletion_tombstones.length,
      },
    },
    data: { activities, tasks, learning_entries, weekly_reviews, deletion_tombstones, app_settings: settings ?? null },
  }
}

export async function markBackupDone(db: PklDB = defaultDb) {
  await ensureDevice(db)
  await db.device_metadata.update('device', { lastBackupAt: nowIso() })
}

export type ParseResult = { ok: true; backup: Backup } | { ok: false; errors: string[] }

/** Never touches the DB. Any problem => ok:false. */
export function parseBackup(text: string): ParseResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, errors: ['Berkas terlalu besar (maks 200 MB).'] }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, errors: ['Berkas bukan JSON yang valid (rusak atau terpotong).'] }
  }
  const fv = (raw as { meta?: { formatVersion?: unknown } } | null)?.meta?.formatVersion
  if (typeof fv !== 'number') return { ok: false, errors: ['Bukan berkas backup PKL Companion (meta.formatVersion tidak ada).'] }
  if (fv > BACKUP_FORMAT) return { ok: false, errors: [`Format backup v${fv} dibuat oleh aplikasi yang lebih baru. Perbarui aplikasi dulu.`] }
  if (fv < 1) return { ok: false, errors: [`Format backup v${fv} tidak didukung.`] }
  const r = BackupSchema.safeParse(raw)
  if (!r.success) {
    const errors = r.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`)
    if (r.error.issues.length > 8) errors.push(`…dan ${r.error.issues.length - 8} masalah lain`)
    return { ok: false, errors }
  }
  const seen = new Set<string>()
  const dups: string[] = []
  for (const k of KINDS)
    for (const rec of r.data.data[k]) {
      if (seen.has(rec.id)) dups.push(rec.id)
      seen.add(rec.id)
    }
  const tombSeen = new Set<string>()
  for (const t of r.data.data.deletion_tombstones) {
    if (tombSeen.has(t.id)) dups.push(t.id)
    tombSeen.add(t.id)
  }
  if (dups.length) return { ok: false, errors: [`ID ganda ditemukan (${dups.length}): ${dups.slice(0, 3).join(', ')}`] }
  return { ok: true, backup: r.data }
}

// ---------- Merge planning ----------

export type PlanType = 'new' | 'same' | 'deleted' | 'keepDeleted' | 'conflict'
export type PlanItem = { kind: Kind; id: string; type: PlanType; local?: AnyRec; imported?: AnyRec; tombstoneOnly?: boolean }

const stable = (v: unknown): string =>
  JSON.stringify(v, (_k, val) => (val && typeof val === 'object' && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b))) : val))

export async function planMerge(backup: Backup, db: PklDB = defaultDb): Promise<PlanItem[]> {
  const plan: PlanItem[] = []
  for (const kind of KINDS) {
    const impRows = new Map<string, AnyRec>(backup.data[kind].map((r) => [r.id, r as AnyRec]))
    for (const t of backup.data.deletion_tombstones) {
      if (t.table === kind && !impRows.has(t.id)) {
        const local = (await db.table(kind).get(t.id)) as AnyRec | undefined
        if (local) impRows.set(t.id, { ...local, deletedAt: t.deletedAt, updatedAt: t.deletedAt })
        else plan.push({ kind, id: t.id, type: 'new', tombstoneOnly: true, imported: { id: t.id, updatedAt: t.deletedAt, deletedAt: t.deletedAt } })
      }
    }
    for (const imp of impRows.values()) {
      const local = (await db.table(kind).get(imp.id)) as AnyRec | undefined
      const item = (type: PlanType): PlanItem => ({ kind, id: imp.id, type, local, imported: imp })
      if (!local) plan.push(item('new'))
      else if (stable(local) === stable(imp)) plan.push(item('same'))
      else if (local.deletedAt && imp.deletedAt) plan.push(item('same'))
      else if (imp.deletedAt) plan.push(item(imp.deletedAt >= local.updatedAt ? 'deleted' : 'conflict'))
      else if (local.deletedAt) plan.push(item(local.deletedAt >= imp.updatedAt ? 'keepDeleted' : 'conflict'))
      else plan.push(item('conflict'))
    }
  }
  return plan
}

export function summarizePlan(plan: PlanItem[]) {
  const c = (f: (p: PlanItem) => boolean) => plan.filter(f).length
  return {
    new: c((p) => p.type === 'new' && !p.imported?.deletedAt),
    existing: c((p) => p.type === 'same' || p.type === 'keepDeleted'),
    updated: c((p) => p.type === 'conflict' && !p.local?.deletedAt && !p.imported?.deletedAt && p.imported!.updatedAt > p.local!.updatedAt),
    conflicts: c((p) => p.type === 'conflict'),
    deleted: c((p) => p.type === 'deleted' || (p.type === 'new' && !!p.imported?.deletedAt)),
  }
}

export const conflictsOf = (plan: PlanItem[]) => plan.filter((p) => p.type === 'conflict')

async function applyRec(db: PklDB, kind: Kind, rec: AnyRec, tombstoneOnly = false) {
  if (!tombstoneOnly) await db.table(kind).put(rec)
  if (rec.deletedAt) await db.deletion_tombstones.put({ id: rec.id, table: kind, deletedAt: rec.deletedAt })
  else await db.deletion_tombstones.delete(rec.id)
}

const writeTables = (db: PklDB) => [db.activities, db.tasks, db.learning_entries, db.weekly_reviews, db.app_settings, db.import_history, db.deletion_tombstones]

async function addHistory(db: PklDB, e: { mode: 'replace' | 'merge'; result: 'success' | 'failed'; backup: Backup; note: string; snapshot?: string }) {
  const id = newId()
  await db.import_history.add({ id, at: nowIso(), mode: e.mode, result: e.result, sourceDeviceId: e.backup.meta.deviceId, backupCreatedAt: e.backup.meta.exportedAt, note: e.note, snapshot: e.snapshot })
  return id
}

async function pruneSnapshots(db: PklDB) {
  const withSnap = (await db.import_history.orderBy('at').reverse().toArray()).filter((h) => h.snapshot)
  for (const h of withSnap.slice(SNAPSHOTS_KEPT)) await db.import_history.update(h.id, { snapshot: undefined })
}

/** Unresolved conflicts throw before anything is written. One transaction: all or nothing. */
export async function applyMerge(backup: Backup, plan: PlanItem[], resolutions: Record<string, 'local' | 'imported'>, db: PklDB = defaultDb) {
  const unresolved = conflictsOf(plan).filter((p) => !resolutions[p.id])
  if (unresolved.length) throw new Error(`${unresolved.length} konflik belum diselesaikan`)
  let applied = 0
  await db.transaction('rw', writeTables(db), async () => {
    for (const p of plan) {
      const take = p.type === 'new' || p.type === 'deleted' || (p.type === 'conflict' && resolutions[p.id] === 'imported')
      if (!take) continue
      await applyRec(db, p.kind, p.imported!, p.tombstoneOnly)
      applied++
    }
    // weeks referenced by imported records must exist: union by id, local wins
    const local = await db.app_settings.get('main')
    const imp = backup.data.app_settings
    if (imp && !local) await db.app_settings.put(imp)
    else if (imp && local) {
      const have = new Set(local.weeks.map((w) => w.id))
      const extra = imp.weeks.filter((w) => !have.has(w.id))
      if (extra.length) await db.app_settings.put({ ...local, weeks: [...local.weeks, ...extra], updatedAt: nowIso() })
    }
    await addHistory(db, { mode: 'merge', result: 'success', backup, note: `${applied} rekaman diterapkan, ${conflictsOf(plan).length} konflik diselesaikan` })
  })
  return applied
}

export async function applyReplace(backup: Backup, db: PklDB = defaultDb): Promise<{ safety: Backup }> {
  const safety = await createBackup(db)
  // safety snapshot is persisted BEFORE any destructive step; stays as recovery point if replace fails
  const snapId = await addHistory(db, { mode: 'replace', result: 'failed', backup, note: 'Cadangan pengaman sebelum Replace (operasi belum selesai)', snapshot: JSON.stringify(safety) })
  await db.transaction('rw', writeTables(db), async () => {
    await Promise.all([db.activities.clear(), db.tasks.clear(), db.learning_entries.clear(), db.weekly_reviews.clear(), db.deletion_tombstones.clear()])
    await db.activities.bulkAdd(backup.data.activities)
    await db.tasks.bulkAdd(backup.data.tasks)
    await db.learning_entries.bulkAdd(backup.data.learning_entries)
    await db.weekly_reviews.bulkAdd(backup.data.weekly_reviews)
    await db.deletion_tombstones.bulkAdd(backup.data.deletion_tombstones)
    if (backup.data.app_settings) await db.app_settings.put(backup.data.app_settings)
    await db.import_history.update(snapId, { result: 'success', note: 'Replace berhasil. Cadangan pengaman data sebelumnya tersimpan.' })
  })
  await pruneSnapshots(db)
  return { safety }
}

export async function restoreSnapshot(historyId: string, db: PklDB = defaultDb) {
  const h = await db.import_history.get(historyId)
  if (!h?.snapshot) throw new Error('Snapshot tidak tersedia')
  const r = parseBackup(h.snapshot)
  if (!r.ok) throw new Error('Snapshot rusak: ' + r.errors[0])
  return applyReplace(r.backup, db)
}

// ---------- Integrity ----------

export async function checkIntegrity(db: PklDB = defaultDb): Promise<string[]> {
  const issues: string[] = []
  const settings = (await db.app_settings.get('main')) as Settings | undefined
  const weekIds = new Set(settings?.weeks.map((w) => w.id) ?? [])
  const tombs = new Map((await db.deletion_tombstones.toArray()).map((t) => [t.id, t]))
  for (const kind of KINDS) {
    for (const r of (await db.table(kind).toArray()) as AnyRec[]) {
      const p = schemas[kind].safeParse(r)
      if (!p.success) issues.push(`${kind} ${r.id}: ${p.error.issues[0].path.join('.')} tidak valid`)
      if (r.deletedAt && !tombs.has(r.id)) issues.push(`${kind} ${r.id}: terhapus tapi tanpa tombstone`)
      if (!r.deletedAt && tombs.has(r.id)) issues.push(`${kind} ${r.id}: aktif tapi punya tombstone`)
      if (r.schemaVersion !== SCHEMA_VERSION) issues.push(`${kind} ${r.id}: schemaVersion ${r.schemaVersion}`)
      if (!r.deletedAt && (kind === 'tasks' || kind === 'weekly_reviews') && r.weekId && !weekIds.has(r.weekId)) issues.push(`${kind} ${r.id}: minggu "${r.weekId}" tidak ada di pengaturan`)
    }
  }
  return issues
}
