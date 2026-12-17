import type { Activity, LearningEntry, Task, Week, WeeklyReview } from '../db/models'
import { weekById } from './weeks'

export type Filters = { q: string; category: string; status: string; tech: string; from: string; to: string; weekId: string }
export const emptyFilters: Filters = { q: '', category: '', status: '', tech: '', from: '', to: '', weekId: '' }

const has = (q: string, ...fields: (string | string[])[]) => {
  const n = q.trim().toLowerCase()
  return !n || fields.flat().some((f) => f.toLowerCase().includes(n))
}

/** Intersect explicit from/to with the selected week's range. */
export function resolveRange(f: Filters, weeks: Week[]): { from: string; to: string } {
  let { from, to } = f
  const w = f.weekId ? weekById(weeks, f.weekId) : undefined
  if (w) {
    if (!from || from < w.startDate) from = w.startDate
    if (!to || to > w.endDate) to = w.endDate
  }
  return { from, to }
}
const inRange = (d: string, from: string, to: string) => (!from || d >= from) && (!to || d <= to)

export function filterActivities(list: Activity[], f: Filters, weeks: Week[]): Activity[] {
  const { from, to } = resolveRange(f, weeks)
  return list
    .filter(
      (a) =>
        inRange(a.date, from, to) &&
        (!f.category || a.category === f.category) &&
        (!f.status || a.status === f.status) &&
        (!f.tech || a.technologies.some((x) => x.toLowerCase() === f.tech.toLowerCase())) &&
        has(f.q, a.title, a.description, a.result, a.problems, a.solutions, a.technologies),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.startTime.localeCompare(a.startTime) || b.createdAt.localeCompare(a.createdAt))
}

export function filterTasks(list: Task[], f: Filters, priority = ''): Task[] {
  return list
    .filter(
      (t) =>
        (!f.weekId || t.weekId === f.weekId) &&
        (!f.status || t.status === f.status) &&
        (!priority || t.priority === priority) &&
        (!(f.from || f.to) || [t.startDate, t.deadline].some((d) => d && inRange(d, f.from, f.to))) &&
        has(f.q, t.title, t.description, t.progressNotes, t.finalResult),
    )
    .sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999') || a.title.localeCompare(b.title))
}

export function filterLearning(list: LearningEntry[], f: Filters, weeks: Week[]): LearningEntry[] {
  const { from, to } = resolveRange(f, weeks)
  return list
    .filter(
      (l) =>
        inRange(l.date, from, to) &&
        (!f.category || l.category === f.category) &&
        has(f.q, l.topic, l.description, l.summary, l.understood, l.toLearn, l.references),
    )
    .sort((a, b) => b.date.localeCompare(a.date))
}

export function filterReviews(list: WeeklyReview[], f: Filters): WeeklyReview[] {
  return list.filter(
    (r) =>
      (!f.weekId || r.weekId === f.weekId) &&
      has(f.q, r.summary, r.completedTasks, r.incompleteTasks, r.newKnowledge, r.challenges, r.solutions, r.evaluation, r.nextTargets),
  )
}
