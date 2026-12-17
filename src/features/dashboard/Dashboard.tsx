import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Empty, Loading, PageHead } from '../../components/ui'
import { useLive, useSettings } from '../../hooks'
import { dashboardStats, weeklyCounts } from '../../lib/stats'
import { fmtID, today } from '../../lib/weeks'

const Stat = ({ label, value, to }: { label: string; value: number; to: string }) => (
  <Link to={to} className="card block hover:border-red-400">
    <p className="text-3xl font-semibold">{value}</p>
    <p className="muted text-sm">{label}</p>
  </Link>
)

export function Dashboard() {
  const acts = useLive('activities')
  const tasks = useLive('tasks')
  const learning = useLive('learning_entries')
  const settings = useSettings()
  const td = today(settings?.timezone)
  const s = useMemo(() => acts && tasks && learning ? dashboardStats(acts, tasks, learning, td) : null, [acts, tasks, learning, td])
  const week = useMemo(() => acts ? weeklyCounts(acts, td) : [], [acts, td])
  if (!s || !acts || !settings) return <Loading />
  const recent = [...acts].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
  const weekTotal = week.reduce((n, d) => n + d.count, 0)

  return (
    <>
      <PageHead title="Dashboard" />
      {acts.length === 0 && tasks!.length === 0 && (
        <Empty title="Belum ada data" hint="Mulai dengan mencatat aktivitas pertama, atau impor backup dari perangkat lain di menu Data." action={<Link to="/aktivitas" className="btn-primary">Catat aktivitas</Link>} />
      )}
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Total aktivitas" value={s.totalActivities} to="/aktivitas" />
        <Stat label="Hari aktif PKL" value={s.activeDays} to="/aktivitas" />
        <Stat label="Tugas selesai" value={s.completed} to="/tugas" />
        <Stat label="Tugas berjalan" value={s.inProgress} to="/tugas" />
        <Stat label="Tugas tertunda" value={s.pending} to="/tugas" />
        <Stat label="Catatan belajar" value={s.learning} to="/belajar" />
      </div>
      <p className="muted mt-1 text-xs">Tertunda = Belum Mulai + Ditahan. Hari aktif = hari berbeda yang punya aktivitas tercatat.</p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-2 font-semibold">Aktivitas minggu ini (Sen–Min) · {weekTotal}</h2>
          <div className="h-48" role="img" aria-label={`Grafik aktivitas per hari minggu ini, total ${weekTotal}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={week}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.3} />
                <XAxis dataKey="label" /><YAxis allowDecimals={false} width={28} />
                <Tooltip /><Bar dataKey="count" name="Aktivitas" fill="#dc2626" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <h2 className="mb-2 font-semibold">Deadline terdekat {s.overdue > 0 && <span className="text-sm font-normal text-red-600">· {s.overdue} terlambat</span>}</h2>
          {s.upcoming.length ? (
            <ul className="space-y-2">{s.upcoming.map((x) => <li key={x.id} className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate">{x.title}</span><span className="muted shrink-0">{fmtID(x.deadline)}</span></li>)}</ul>
          ) : <p className="muted text-sm">Tidak ada deadline mendatang.</p>}
        </section>

        <section className="card lg:col-span-2">
          <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Aktivitas terbaru</h2><Link to="/aktivitas" className="text-sm text-red-600 underline">Lihat semua / kalender</Link></div>
          {recent.length ? (
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {recent.map((a) => <li key={a.id} className="flex items-center justify-between gap-2 py-2"><div className="min-w-0"><p className="truncate text-sm font-medium">{a.title}</p><p className="muted text-xs">{fmtID(a.date)}</p></div><Badge v={a.status} /></li>)}
            </ul>
          ) : <p className="muted text-sm">Belum ada aktivitas.</p>}
        </section>
      </div>
    </>
  )
}
