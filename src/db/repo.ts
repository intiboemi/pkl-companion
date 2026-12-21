import type { z } from 'zod'
import { db as defaultDb, type PklDB } from './db'
import { SCHEMA_VERSION, schemas, type DeviceMeta, type Kind, type RecordOf, type Settings } from './models'

export const nowIso = () => new Date().toISOString()
export const newId = () => crypto.randomUUID()

export type Draft<K extends Kind> = Omit<z.input<(typeof schemas)[K]>, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'schemaVersion'>

export async function create<K extends Kind>(kind: K, data: Draft<K>, db: PklDB = defaultDb): Promise<RecordOf[K]> {
  const t = nowIso()
  const rec = schemas[kind].parse({ ...data, id: newId(), createdAt: t, updatedAt: t, deletedAt: null, schemaVersion: SCHEMA_VERSION }) as RecordOf[K]
  await db.table(kind).add(rec)
  return rec
}

export async function update<K extends Kind>(kind: K, id: string, patch: Partial<Draft<K>>, db: PklDB = defaultDb): Promise<RecordOf[K]> {
  return db.transaction('rw', db.table(kind), async () => {
    const cur = await db.table(kind).get(id)
    if (!cur || cur.deletedAt) throw new Error('Data tidak ditemukan')
    const next = schemas[kind].parse({ ...cur, ...patch, id, updatedAt: nowIso() }) as RecordOf[K]
    await db.table(kind).put(next)
    return next
  })
}

/** Soft delete + tombstone, atomically. */
export async function remove(kind: Kind, id: string, db: PklDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.table(kind), db.deletion_tombstones, async () => {
    const cur = await db.table(kind).get(id)
    if (!cur || cur.deletedAt) return
    const t = nowIso()
    await db.table(kind).put({ ...cur, deletedAt: t, updatedAt: t })
    await db.deletion_tombstones.put({ id, table: kind, deletedAt: t })
  })
}

export async function duplicate<K extends Kind>(kind: K, id: string, db: PklDB = defaultDb): Promise<RecordOf[K]> {
  const cur = (await db.table(kind).get(id)) as RecordOf[K] | undefined
  if (!cur) throw new Error('Data tidak ditemukan')
  const { id: _i, createdAt: _c, updatedAt: _u, deletedAt: _d, schemaVersion: _s, seriesId: _sid, ...rest } = cur as RecordOf[K] & { seriesId?: string }
  return create(kind, rest as unknown as Draft<K>, db)
}

export async function listLive<K extends Kind>(kind: K, db: PklDB = defaultDb): Promise<RecordOf[K][]> {
  return (await db.table(kind).filter((r) => !r.deletedAt).toArray()) as RecordOf[K][]
}

export const defaultSettings = (): Settings => ({
  key: 'main',
  setupDone: false,
  startDate: '',
  endDate: '',
  organization: '',
  timezone: 'Asia/Jakarta',
  offDays: [0, 6],
  theme: 'system',
  weeks: [],
  updatedAt: nowIso(),
})

export async function getSettings(db: PklDB = defaultDb): Promise<Settings> {
  return { ...defaultSettings(), ...(await db.app_settings.get('main')) }
}

export async function saveSettings(patch: Partial<Omit<Settings, 'key' | 'updatedAt'>>, db: PklDB = defaultDb): Promise<Settings> {
  const next = { ...(await getSettings(db)), ...patch, updatedAt: nowIso() }
  await db.app_settings.put(next)
  return next
}

export async function ensureDevice(db: PklDB = defaultDb): Promise<DeviceMeta> {
  return db.transaction('rw', db.device_metadata, async () => {
    const cur = await db.device_metadata.get('device')
    if (cur) return cur
    const d: DeviceMeta = { key: 'device', deviceId: newId(), createdAt: nowIso(), lastBackupAt: null }
    await db.device_metadata.add(d)
    return d
  })
}
