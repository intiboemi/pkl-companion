import { describe, expect, it } from 'vitest'
import type { Activity, LearningEntry, Task } from '../db/models'
import { toCsv } from '../lib/csv'
import { emptyFilters, filterActivities, filterTasks } from '../lib/filter'
import { dashboardStats, draftReview, taskProgress, weeklyCounts } from '../lib/stats'
import { fmtRange, generateWeeks, seriesOff } from '../lib/weeks'

describe('seriesOff', () => {
  it('derives skipped weekdays from gaps in an existing series, falls back for days outside the span', () => {
    const d = (...x: string[]) => x.map((date) => ({ date }))
    // rentang Sen 10 - Jum 14 Agt 2026, Rabu tidak ada rekaman; Sabtu/Minggu di luar rentang ikut bawaan
    expect(seriesOff(d('2026-08-10', '2026-08-11', '2026-08-13', '2026-08-14'), [0, 6])).toEqual([3, 6, 0])
    expect(seriesOff(d('2026-08-10'), [0, 6])).toEqual([0, 6])
    expect(seriesOff(undefined, [3])).toEqual([3])
  })
})

describe('fmtRange', () => {
  it('formats multi-day ranges', () => {
    expect(fmtRange('2026-08-12', '2026-08-13')).toBe('Rabu - Kamis, 12 - 13 Agt 2026')
    expect(fmtRange('2026-08-28', '2026-09-02')).toBe('Jumat - Rabu, 28 Agt - 2 Sep 2026')
    expect(fmtRange('2026-12-30', '2027-01-04')).toBe('Rabu - Senin, 30 Des 2026 - 4 Jan 2027')
  })
})

const base = { id: crypto.randomUUID(), createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', deletedAt: null, schemaVersion: 1 as const }
const A = (o: Partial<Activity>): Activity => ({ ...base, id: crypto.randomUUID(), date: '2026-01-05', title: 'a', description: '', category: 'Development', startTime: '', endTime: '', technologies: [], images: [], result: '', problems: '', solutions: '', status: 'Completed', ...o })
const T = (o: Partial<Task>): Task => ({ ...base, id: crypto.randomUUID(), title: 't', description: '', weekId: 'w1', startDate: '', deadline: '', priority: 'Low', status: 'Not Started', progressNotes: '', finalResult: '', history: [], ...o })
const week = { id: 'w1', label: 'Minggu 1', startDate: '2026-01-05', endDate: '2026-01-11' }

describe('dashboard', () => {
  it('counts only real data', () => {
    const acts = [A({ date: '2026-01-05' }), A({ date: '2026-01-05' }), A({ date: '2026-01-06' })]
    const tasks = [T({ status: 'Completed' }), T({ status: 'In Progress' }), T({ status: 'On Hold' }), T({ status: 'Not Started', deadline: '2026-01-20' }), T({ status: 'Cancelled' })]
    const s = dashboardStats(acts, tasks, [] as LearningEntry[], '2026-01-10')
    expect(s).toMatchObject({ totalActivities: 3, activeDays: 2, completed: 1, inProgress: 1, pending: 2, learning: 0 })
    expect(s.upcoming).toHaveLength(1)
    expect(dashboardStats([], [], [], '2026-01-10')).toMatchObject({ totalActivities: 0, activeDays: 0 })
  })
  it('weekly counts Mon-Sun', () => {
    const w = weeklyCounts([A({ date: '2026-01-05' }), A({ date: '2026-01-11' })], '2026-01-08')
    expect(w.map((d) => d.count)).toEqual([1, 0, 0, 0, 0, 0, 1])
  })
  it('task progress ignores cancelled', () => {
    expect(taskProgress([T({ status: 'Completed' }), T({ status: 'Cancelled' }), T({})])).toEqual({ done: 1, total: 2, pct: 50 })
  })
})

describe('filters', () => {
  const list = [A({ title: 'Belajar React', technologies: ['React'], date: '2026-01-05' }), A({ title: 'Rapat', category: 'Meeting', status: 'Planned', date: '2026-02-01' })]
  it('text, category, status, tech, range, week', () => {
    expect(filterActivities(list, { ...emptyFilters, q: 'react' }, [])).toHaveLength(1)
    expect(filterActivities(list, { ...emptyFilters, category: 'Meeting' }, [])).toHaveLength(1)
    expect(filterActivities(list, { ...emptyFilters, status: 'Planned' }, [])).toHaveLength(1)
    expect(filterActivities(list, { ...emptyFilters, tech: 'react' }, [])).toHaveLength(1)
    expect(filterActivities(list, { ...emptyFilters, from: '2026-01-20' }, [])).toHaveLength(1)
    expect(filterActivities(list, { ...emptyFilters, weekId: 'w1' }, [week])).toHaveLength(1)
  })
  it('tasks by week and status', () => {
    const ts = [T({ weekId: 'w1', status: 'Completed' }), T({ weekId: 'w2' })]
    expect(filterTasks(ts, { ...emptyFilters, weekId: 'w1' })).toHaveLength(1)
    expect(filterTasks(ts, { ...emptyFilters, status: 'Completed' })).toHaveLength(1)
  })
})

describe('weekly review draft', () => {
  it('never claims unfinished tasks are done', () => {
    const d = draftReview(week, [A({ date: '2026-01-06', title: 'Kerja', problems: 'bug' })], [T({ title: 'Selesai', status: 'Completed' }), T({ title: 'Belum', status: 'In Progress' }), T({ title: 'Minggu lain', weekId: 'x', status: 'Completed' })], [])
    expect(d.completedTasks).toContain('Selesai')
    expect(d.completedTasks).not.toContain('Belum')
    expect(d.incompleteTasks).toContain('Belum')
    expect(d.completedTasks).not.toContain('Minggu lain')
    expect(d.challenges).toContain('bug')
  })
  it('empty week says so', () => {
    expect(draftReview(week, [], [], []).summary).toMatch(/Belum ada/)
  })
})

describe('csv', () => {
  it('escapes quotes/newlines and neutralizes formulas', () => {
    const c = toCsv(['a', 'b'], [['x,"y"', '=SUM(A1)'], ['l1\nl2', ['p', 'q']]])
    expect(c).toContain('"x,""y"""')
    expect(c).toContain("'=SUM(A1)")
    expect(c).toContain('"l1\nl2"')
    expect(c).toContain('p; q')
  })
})

describe('weeks', () => {
  it('generateWeeks 7-day blocks', () => {
    const w = generateWeeks('2026-01-05', '2026-01-25')
    expect(w).toHaveLength(3)
    expect(w[1].startDate).toBe('2026-01-12')
  })
})
