import { addDays, differenceInCalendarDays, eachDayOfInterval, format, parseISO } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import type { Week } from '../db/models'

export const fmt = (d: Date) => format(d, 'yyyy-MM-dd')
export const fmtID = (s: string) => (s ? format(parseISO(s), 'd MMM yyyy', { locale: idLocale }) : '-')
export const fmtLong = (s: string) => format(parseISO(s), 'EEEE, d MMM yyyy', { locale: idLocale })

/** Urutan Senin-Minggu; angka = getDay() (0 = Minggu). */
export const DOW = [[1, 'Sen'], [2, 'Sel'], [3, 'Rab'], [4, 'Kam'], [5, 'Jum'], [6, 'Sab'], [0, 'Min']] as const

/** Hari yang dilewati pada seri yang sudah ada: hari dalam rentang tanpa rekaman. Hari yang tidak muncul di rentang pakai `fallback`. */
export function seriesOff(series: { date: string }[] | undefined, fallback: number[]): number[] {
  if (!series || series.length < 2) return fallback
  const have = new Set(series.map((a) => parseISO(a.date).getDay()))
  const span = new Set(eachDayOfInterval({ start: parseISO(series[0].date), end: parseISO(series[series.length - 1].date) }).map((d) => d.getDay()))
  return DOW.map(([d]) => d as number).filter((d) => (span.has(d) ? !have.has(d) : fallback.includes(d)))
}

/** "Rabu - Kamis, 15 - 16 Agu 2026" */
export function fmtRange(a: string, b: string): string {
  if (a === b) return fmtLong(a)
  const [x, y] = [parseISO(a), parseISO(b)]
  const f = (d: Date, p: string) => format(d, p, { locale: idLocale })
  const dates = f(x, 'yyyy-MM') === f(y, 'yyyy-MM') ? `${f(x, 'd')} - ${f(y, 'd MMM yyyy')}` : f(x, 'yyyy') === f(y, 'yyyy') ? `${f(x, 'd MMM')} - ${f(y, 'd MMM yyyy')}` : `${fmtID(a)} - ${fmtID(b)}`
  return `${f(x, 'EEEE')} - ${f(y, 'EEEE')}, ${dates}`
}

/** Today as yyyy-MM-dd in the given IANA timezone. */
export function today(tz = 'Asia/Jakarta'): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date())
  } catch {
    return fmt(new Date())
  }
}

/** Default 7-day blocks from start until `until`. Editable afterwards; not a fixed rule. */
export function generateWeeks(start: string, until: string): Week[] {
  const out: Week[] = []
  let s = parseISO(start)
  const end = parseISO(until)
  while (s <= end && out.length < 200) {
    out.push({ id: crypto.randomUUID(), label: `Minggu ${out.length + 1}`, startDate: fmt(s), endDate: fmt(addDays(s, 6)) })
    s = addDays(s, 7)
  }
  return out
}

export const weekById = (weeks: Week[], id: string) => weeks.find((w) => w.id === id)
export const weekOf = (weeks: Week[], date: string) => weeks.find((w) => w.startDate <= date && date <= w.endDate)
export const weekName = (weeks: Week[], id: string) => weekById(weeks, id)?.label ?? 'Tanpa minggu'
export const weekDays = (w: Week) => differenceInCalendarDays(parseISO(w.endDate), parseISO(w.startDate)) + 1
