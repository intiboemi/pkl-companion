import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { PklDB } from '../db/db'
import { create, duplicate, ensureDevice, getSettings, listLive, remove, saveSettings, update } from '../db/repo'

let db: PklDB
beforeEach(async () => {
  db = new PklDB('t-' + crypto.randomUUID())
  await db.open()
})

const act = { date: '2026-01-05', title: 'Setup', description: '', category: 'Development' as const, startTime: '', endTime: '', technologies: ['React'], result: '', problems: '', solutions: '', status: 'Planned' as const }

describe('repo', () => {
  it('create/update/duplicate/list', async () => {
    const a = await create('activities', act, db)
    expect(a.deletedAt).toBeNull()
    const u = await update('activities', a.id, { title: 'Baru' }, db)
    expect(u.title).toBe('Baru')
    const d = await duplicate('activities', a.id, db)
    expect(d.id).not.toBe(a.id)
    expect(await listLive('activities', db)).toHaveLength(2)
  })

  it('rejects invalid data', async () => {
    await expect(create('activities', { ...act, title: ' ' }, db)).rejects.toThrow()
    await expect(create('activities', { ...act, date: '5/1/2026' }, db)).rejects.toThrow()
  })

  it('remove = soft delete + tombstone', async () => {
    const a = await create('activities', act, db)
    await remove('activities', a.id, db)
    expect(await listLive('activities', db)).toHaveLength(0)
    expect((await db.activities.get(a.id))?.deletedAt).toBeTruthy()
    expect(await db.deletion_tombstones.get(a.id)).toMatchObject({ table: 'activities' })
    await expect(update('activities', a.id, { title: 'x' }, db)).rejects.toThrow()
  })

  it('settings + device persist', async () => {
    expect((await getSettings(db)).timezone).toBe('Asia/Jakarta')
    await saveSettings({ organization: 'Org' }, db)
    expect((await getSettings(db)).organization).toBe('Org')
    const d1 = await ensureDevice(db)
    expect((await ensureDevice(db)).deviceId).toBe(d1.deviceId)
  })
})

describe('migration', () => {
  it('v1 -> v2 backfills technologies', async () => {
    const name = 'mig-' + crypto.randomUUID()
    const old = new Dexie(name)
    old.version(1).stores({ activities: 'id, date, status, category, updatedAt, deletedAt' })
    await old.table('activities').add({ id: crypto.randomUUID(), title: 'lama', date: '2026-01-01' })
    old.close()
    const next = new PklDB(name)
    const rows = await next.activities.toArray()
    expect(rows[0].technologies).toEqual([])
    expect(rows[0].title).toBe('lama')
  })
})
