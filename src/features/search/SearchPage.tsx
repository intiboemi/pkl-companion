import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Empty, Loading, PageHead } from '../../components/ui'
import { FilterBar } from '../../components/FilterBar'
import { useLive, useSettings } from '../../hooks'
import { emptyFilters, filterActivities, filterLearning, filterReviews, filterTasks, type Filters } from '../../lib/filter'
import { ACTIVITY_STATUSES, CATEGORIES, LEARNING_CATEGORIES, TASK_STATUSES } from '../../db/models'
import { fmtID, weekName } from '../../lib/weeks'

const ALL_CATS = [...new Set([...CATEGORIES, ...LEARNING_CATEGORIES])]
const ALL_STATUS = [...new Set([...ACTIVITY_STATUSES, ...TASK_STATUSES])]

export function SearchPage() {
  const acts = useLive('activities')
  const tasks = useLive('tasks')
  const learning = useLive('learning_entries')
  const reviews = useLive('weekly_reviews')
  const settings = useSettings()
  const [f, setF] = useState<Filters>(emptyFilters)
  const weeks = settings?.weeks ?? []
  const tech = useMemo(() => [...new Set((acts ?? []).flatMap((a) => a.technologies))].sort(), [acts])
  const r = useMemo(() => {
    if (!acts || !tasks || !learning || !reviews) return null
    // category/status/tech only apply to types that have those fields; types without the field are excluded when the filter is set
    const a = filterActivities(acts, f, weeks)
    const t = f.category || f.tech ? [] : filterTasks(tasks, f)
    const l = f.status || f.tech ? [] : filterLearning(learning, f, weeks)
    const w = f.category || f.status || f.tech || f.from || f.to ? [] : filterReviews(reviews, f)
    return { a, t, l, w }
  }, [acts, tasks, learning, reviews, f, weeks])
  if (!r || !settings) return <Loading />
  const total = r.a.length + r.t.length + r.l.length + r.w.length
  const none = !f.q && !f.category && !f.status && !f.tech && !f.from && !f.to && !f.weekId
  return (
    <>
      <PageHead title="Cari & Riwayat" />
      <FilterBar f={f} set={(p) => setF({ ...f, ...p })} weeks={weeks} categories={ALL_CATS} statuses={ALL_STATUS} tech={tech} showTech />
      <p className="muted mb-3 text-sm" role="status">{none ? 'Menampilkan seluruh riwayat.' : `${total} hasil.`} Filter kategori/status/teknologi hanya berlaku pada jenis data yang memilikinya.</p>
      {total === 0 ? <Empty title="Tidak ada hasil" hint="Coba kata kunci atau filter lain." /> : (
        <div className="space-y-6">
          {r.a.length > 0 && <section><h2 className="mb-2 font-semibold">Aktivitas ({r.a.length})</h2><ul className="space-y-2">{r.a.map((x) => <li key={x.id} className="card"><Link to="/aktivitas" className="font-medium">{x.title}</Link><p className="muted text-xs">{fmtID(x.date)}</p><div className="mt-1 flex gap-1"><Badge v={x.status} /><Badge v={x.category} /></div></li>)}</ul></section>}
          {r.t.length > 0 && <section><h2 className="mb-2 font-semibold">Tugas ({r.t.length})</h2><ul className="space-y-2">{r.t.map((x) => <li key={x.id} className="card"><Link to="/tugas" className="font-medium">{x.title}</Link><p className="muted text-xs">{weekName(weeks, x.weekId)} · Deadline {fmtID(x.deadline)}</p><div className="mt-1"><Badge v={x.status} /></div></li>)}</ul></section>}
          {r.l.length > 0 && <section><h2 className="mb-2 font-semibold">Belajar ({r.l.length})</h2><ul className="space-y-2">{r.l.map((x) => <li key={x.id} className="card"><Link to="/belajar" className="font-medium">{x.topic}</Link><p className="muted text-xs">{fmtID(x.date)}</p><div className="mt-1"><Badge v={x.category} /></div></li>)}</ul></section>}
          {r.w.length > 0 && <section><h2 className="mb-2 font-semibold">Review ({r.w.length})</h2><ul className="space-y-2">{r.w.map((x) => <li key={x.id} className="card"><Link to="/review" className="font-medium">{weekName(weeks, x.weekId)}</Link><p className="muted line-clamp-2 text-sm">{x.summary}</p></li>)}</ul></section>}
        </div>
      )}
    </>
  )
}
