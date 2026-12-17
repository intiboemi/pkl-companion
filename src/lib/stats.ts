import { parseISO, startOfWeek, addDays } from 'date-fns'
import type { Activity, LearningEntry, Task, Week, WeeklyReview } from '../db/models'
import { fmt, fmtID, weekById } from './weeks'
import { t } from './labels'

export function dashboardStats(activities: Activity[], tasks: Task[], learning: LearningEntry[], today: string) {
  const live = tasks.filter((x) => x.status !== 'Cancelled')
  return {
    totalActivities: activities.length,
    activeDays: new Set(activities.map((a) => a.date)).size,
    completed: tasks.filter((x) => x.status === 'Completed').length,
    pending: tasks.filter((x) => x.status === 'Not Started' || x.status === 'On Hold').length,
    inProgress: tasks.filter((x) => x.status === 'In Progress').length,
    learning: learning.length,
    upcoming: live
      .filter((x) => x.deadline && x.deadline >= today && x.status !== 'Completed')
      .sort((a, b) => a.deadline.localeCompare(b.deadline))
      .slice(0, 5),
    overdue: live.filter((x) => x.deadline && x.deadline < today && x.status !== 'Completed').length,
  }
}

/** Activity counts per day for the 7 days (Mon-Sun) containing `today`. */
export function weeklyCounts(activities: Activity[], today: string) {
  const mon = startOfWeek(parseISO(today), { weekStartsOn: 1 })
  return Array.from({ length: 7 }, (_, i) => {
    const d = fmt(addDays(mon, i))
    return { date: d, label: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'][i], count: activities.filter((a) => a.date === d).length }
  })
}

const bullets = (items: string[]) => items.map((s) => `- ${s}`).join('\n')

/** Draft from real records only. Unfinished tasks are always listed as unfinished. */
export function draftReview(week: Week, activities: Activity[], tasks: Task[], learning: LearningEntry[]) {
  const acts = activities.filter((a) => a.date >= week.startDate && a.date <= week.endDate).sort((a, b) => a.date.localeCompare(b.date))
  const wt = tasks.filter((x) => x.weekId === week.id)
  const done = wt.filter((x) => x.status === 'Completed')
  const open = wt.filter((x) => x.status !== 'Completed' && x.status !== 'Cancelled')
  const learned = learning.filter((l) => l.date >= week.startDate && l.date <= week.endDate)
  const doneActs = acts.filter((a) => a.status === 'Completed').length
  const days = new Set(acts.map((a) => a.date)).size
  const problems = acts.filter((a) => a.problems.trim())
  return {
    summary: acts.length
      ? `Tercatat ${acts.length} aktivitas pada ${days} hari (${doneActs} berstatus selesai).\n${bullets(acts.map((a) => `${fmtID(a.date)}: ${a.title} [${t(a.status)}]`))}`
      : 'Belum ada aktivitas tercatat pada minggu ini.',
    completedTasks: done.length ? bullets(done.map((x) => x.title)) : 'Tidak ada tugas berstatus selesai.',
    incompleteTasks: open.length ? bullets(open.map((x) => `${x.title} [${t(x.status)}]`)) : 'Tidak ada tugas yang belum selesai.',
    newKnowledge: learned.length ? bullets(learned.map((l) => l.topic)) : '',
    challenges: problems.length ? bullets(problems.map((a) => `${a.title}: ${a.problems.trim()}`)) : '',
    solutions: problems.filter((a) => a.solutions.trim()).length ? bullets(problems.filter((a) => a.solutions.trim()).map((a) => `${a.title}: ${a.solutions.trim()}`)) : '',
  }
}

export function taskProgress(tasks: Task[]) {
  const counted = tasks.filter((x) => x.status !== 'Cancelled')
  const done = counted.filter((x) => x.status === 'Completed').length
  return { done, total: counted.length, pct: counted.length ? Math.round((done / counted.length) * 100) : 0 }
}

export const reviewWeekLabel = (r: WeeklyReview, weeks: Week[]) => weekById(weeks, r.weekId)?.label ?? 'Tanpa minggu'
