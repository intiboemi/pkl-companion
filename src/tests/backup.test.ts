import { beforeEach, describe, expect, it } from 'vitest'
import { PklDB } from '../db/db'
import { create, remove, saveSettings, update } from '../db/repo'
import { applyMerge, applyReplace, checkIntegrity, createBackup, parseBackup, planMerge, restoreSnapshot, summarizePlan } from '../lib/backup'

const act = (title: string) => ({ date: '2026-01-05', title, description: '', category: 'Development' as const, startTime: '', endTime: '', technologies: [], result: '', problems: '', solutions: '', status: 'Planned' as const })
const task = (title: string) => ({ title, description: '', weekId: 'w1', startDate: '', deadline: '', priority: 'Low' as const, status: 'Not Started' as const, progressNotes: '', finalResult: '', history: [] })

const mk = async () => {
  const d = new PklDB('t-' + crypto.randomUUID())
  await d.open()
  return d
}
const roundtrip = async (d: PklDB) => {
  const r = parseBackup(JSON.stringify(await createBackup(d)))
  if (!r.ok) throw new Error(r.errors.join())
  return r.backup
}
let a: PklDB, b: PklDB
beforeEach(async () => {
  a = await mk()
  b = await mk()
})

describe('export/validate', () => {
  it('exports metadata + counts, roundtrips', async () => {
    await create('activities', act('x'), a)
    await create('tasks', task('t'), a)
    const bk = await roundtrip(a)
    expect(bk.meta).toMatchObject({ formatVersion: 1, counts: { activities: 1, tasks: 1 } })
    expect(bk.meta.deviceId).toBeTruthy()
  })

  it('rejects bad input without throwing', async () => {
    expect(parseBackup('{oops').ok).toBe(false)
    expect(parseBackup('{}').ok).toBe(false)
    const bk = await createBackup(a)
    expect(parseBackup(JSON.stringify({ ...bk, meta: { ...bk.meta, formatVersion: 99 } })).ok).toBe(false)
    const r = await create('activities', act('x'), a)
    const good = await createBackup(a)
    const badId = JSON.parse(JSON.stringify(good))
    badId.data.activities[0].id = 'not-uuid'
    expect(parseBackup(JSON.stringify(badId)).ok).toBe(false)
    const dup = JSON.parse(JSON.stringify(good))
    dup.data.activities.push(dup.data.activities[0])
    expect(parseBackup(JSON.stringify(dup))).toMatchObject({ ok: false })
    expect(r.id).toBeTruthy()
  })
})

describe('replace', () => {
  it('replaces data and keeps a restorable safety snapshot', async () => {
    await create('activities', act('lokal'), b)
    await create('activities', act('impor'), a)
    const bk = await roundtrip(a)
    await applyReplace(bk, b)
    expect((await b.activities.toArray()).map((x) => x.title)).toEqual(['impor'])
    const h = (await b.import_history.toArray()).find((x) => x.snapshot)!
    expect(h.result).toBe('success')
    await restoreSnapshot(h.id, b)
    expect((await b.activities.toArray()).map((x) => x.title)).toEqual(['lokal'])
  })

  it('rolls back fully when the write fails', async () => {
    await create('activities', act('lokal'), b)
    await create('activities', act('impor'), a)
    const bk = await roundtrip(a)
    bk.data.tasks = [{ ...task('t'), id: 'dup', createdAt: '', updatedAt: '', deletedAt: null, schemaVersion: 1 } as never, { id: 'dup' } as never]
    await expect(applyReplace(bk, b)).rejects.toThrow()
    expect((await b.activities.toArray()).map((x) => x.title)).toEqual(['lokal'])
    const h = (await b.import_history.toArray()).find((x) => x.snapshot)!
    expect(h.result).toBe('failed')
  })
})

describe('merge', () => {
  it('inserts new, skips identical, flags conflict, never overwrites silently', async () => {
    const shared = await create('activities', act('sama'), a)
    await b.activities.add(shared)
    await create('activities', act('baru'), a)
    const diff = await create('activities', act('beda'), a)
    await b.activities.add(diff)
    await update('activities', diff.id, { title: 'beda-lokal' }, b)

    const bk = await roundtrip(a)
    const plan = await planMerge(bk, b)
    expect(summarizePlan(plan)).toMatchObject({ new: 1, existing: 1, conflicts: 1 })
    await expect(applyMerge(bk, plan, {}, b)).rejects.toThrow(/konflik/)
    expect(await b.activities.count()).toBe(2)

    await applyMerge(bk, plan, { [diff.id]: 'local' }, b)
    const titles = (await b.activities.toArray()).map((x) => x.title).sort()
    expect(titles).toEqual(['baru', 'beda-lokal', 'sama'])
  })

  it('use imported resolves conflict', async () => {
    const r = await create('activities', act('v1'), a)
    await b.activities.add(r)
    await update('activities', r.id, { title: 'v-lokal' }, b)
    await update('activities', r.id, { title: 'v-impor' }, a)
    const bk = await roundtrip(a)
    const plan = await planMerge(bk, b)
    await applyMerge(bk, plan, { [r.id]: 'imported' }, b)
    expect((await b.activities.get(r.id))?.title).toBe('v-impor')
  })
})

describe('tombstones', () => {
  it('deleted record does not resurrect from an older backup', async () => {
    const r = await create('activities', act('x'), a)
    const old = await roundtrip(a)
    await b.activities.add(r)
    await remove('activities', r.id, b)
    const plan = await planMerge(old, b)
    expect(plan[0].type).toBe('keepDeleted')
    await applyMerge(old, plan, {}, b)
    expect((await b.activities.get(r.id))?.deletedAt).toBeTruthy()
    expect(await b.deletion_tombstones.get(r.id)).toBeTruthy()
  })

  it('deletion in import propagates and tombstone survives merge', async () => {
    const r = await create('activities', act('x'), a)
    await b.activities.add(r)
    await remove('activities', r.id, a)
    const bk = await roundtrip(a)
    const plan = await planMerge(bk, b)
    expect(plan[0].type).toBe('deleted')
    await applyMerge(bk, plan, {}, b)
    expect((await b.activities.get(r.id))?.deletedAt).toBeTruthy()
    expect(await b.deletion_tombstones.get(r.id)).toBeTruthy()
  })

  it('edit newer than delete is a conflict, not silent', async () => {
    const r = await create('activities', act('x'), a)
    await b.activities.add(r)
    await remove('activities', r.id, a)
    await new Promise((res) => setTimeout(res, 5))
    await update('activities', r.id, { title: 'diedit' }, b)
    const plan = await planMerge(await roundtrip(a), b)
    expect(plan[0].type).toBe('conflict')
  })
})

describe('integrity', () => {
  it('clean DB ok, orphan week reported', async () => {
    await saveSettings({ weeks: [{ id: 'w1', label: 'M1', startDate: '2026-01-05', endDate: '2026-01-11' }] }, a)
    await create('tasks', task('t'), a)
    expect(await checkIntegrity(a)).toEqual([])
    await create('tasks', { ...task('orphan'), weekId: 'gone' }, a)
    expect((await checkIntegrity(a))[0]).toMatch(/gone/)
  })
})
