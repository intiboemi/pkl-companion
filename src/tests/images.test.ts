import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { PklDB } from '../db/db'
import { MAX_IMAGES } from '../db/models'
import { create, update } from '../db/repo'
import { applyReplace, createBackup, parseBackup } from '../lib/backup'

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const act = { date: '2026-01-05', title: 'Foto', description: '', category: 'Development' as const, startTime: '', endTime: '', technologies: [], result: '', problems: '', solutions: '', status: 'Planned' as const }

const mk = async () => { const d = new PklDB('t-' + crypto.randomUUID()); await d.open(); return d }

describe('activity images', () => {
  it('stores images, defaults to []', async () => {
    const db = await mk()
    expect((await create('activities', act, db)).images).toEqual([])
    const a = await create('activities', { ...act, images: [PNG] }, db)
    expect((await db.activities.get(a.id))?.images).toEqual([PNG])
  })

  it('rejects non-image / unsafe URLs and too many images', async () => {
    const db = await mk()
    for (const bad of ['javascript:alert(1)', 'http://evil.test/x.png', 'data:text/html;base64,PHNjcmlwdD4=', 'data:image/svg+xml;base64,PHN2Zz4=']) {
      await expect(create('activities', { ...act, images: [bad] }, db)).rejects.toThrow()
    }
    await expect(create('activities', { ...act, images: Array(MAX_IMAGES + 1).fill(PNG) }, db)).rejects.toThrow()
    expect(await db.activities.count()).toBe(0)
  })

  it('survives backup -> replace roundtrip; unsafe image in a backup file is rejected', async () => {
    const a = await mk(), b = await mk()
    await create('activities', { ...act, images: [PNG] }, a)
    const bk = await createBackup(a)
    const parsed = parseBackup(JSON.stringify(bk))
    if (!parsed.ok) throw new Error(parsed.errors.join())
    await applyReplace(parsed.backup, b)
    expect((await b.activities.toArray())[0].images).toEqual([PNG])

    const evil = JSON.parse(JSON.stringify(bk))
    evil.data.activities[0].images = ['javascript:alert(1)']
    expect(parseBackup(JSON.stringify(evil)).ok).toBe(false)
  })

  it('migration v2 -> v3 backfills images on old rows', async () => {
    const name = 'mig3-' + crypto.randomUUID()
    const old = new Dexie(name)
    old.version(1).stores({ activities: 'id, date, status, category, updatedAt, deletedAt' })
    old.version(2).stores({ activities: 'id, date, status, category, updatedAt, deletedAt, *technologies' })
    await old.table('activities').add({ id: crypto.randomUUID(), title: 'lama', date: '2026-01-01', technologies: [] })
    old.close()
    const next = new PklDB(name)
    expect((await next.activities.toArray())[0].images).toEqual([])
  })

  it('old backup without images field still imports (images -> [])', async () => {
    const db = await mk()
    await create('activities', act, db)
    const bk = JSON.parse(JSON.stringify(await createBackup(db)))
    delete bk.data.activities[0].images
    const r = parseBackup(JSON.stringify(bk))
    expect(r.ok && r.backup.data.activities[0].images).toEqual([])
  })

  it('update can remove images', async () => {
    const db = await mk()
    const a = await create('activities', { ...act, images: [PNG, PNG] }, db)
    expect((await update('activities', a.id, { images: [PNG] }, db)).images).toHaveLength(1)
  })
})
