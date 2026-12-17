import { useState } from 'react'
import { Filter, Search } from 'lucide-react'
import type { Filters } from '../lib/filter'
import type { Week } from '../db/models'
import { Select } from './ui'

type Opt = readonly string[]
export function FilterBar({ f, set, weeks, categories, statuses, tech, showTech }: { f: Filters; set: (p: Partial<Filters>) => void; weeks: Week[]; categories?: Opt; statuses?: Opt; tech?: string[]; showTech?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="no-print mb-4 space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" aria-label="Cari" placeholder="Cari…" className="input !pl-9" value={f.q} onChange={(e) => set({ q: e.target.value })} />
        </div>
        <button className="btn-ghost md:hidden" aria-expanded={open} onClick={() => setOpen(!open)}><Filter size={16} />Filter</button>
      </div>
      <div className={`${open ? 'grid' : 'hidden'} grid-cols-2 gap-2 md:grid md:grid-cols-4 lg:grid-cols-7`}>
        {categories && <Select value={f.category} onChange={(v) => set({ category: v })} options={categories} blank="Semua kategori" />}
        {statuses && <Select value={f.status} onChange={(v) => set({ status: v })} options={statuses} blank="Semua status" />}
        {showTech && (
          <select aria-label="Teknologi" className="input" value={f.tech} onChange={(e) => set({ tech: e.target.value })}>
            <option value="">Semua teknologi</option>
            {tech?.map((x) => <option key={x}>{x}</option>)}
          </select>
        )}
        <select aria-label="Minggu" className="input" value={f.weekId} onChange={(e) => set({ weekId: e.target.value })}>
          <option value="">Semua minggu</option>
          {weeks.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
        </select>
        <input aria-label="Dari tanggal" type="date" className="input" value={f.from} onChange={(e) => set({ from: e.target.value })} />
        <input aria-label="Sampai tanggal" type="date" className="input" value={f.to} onChange={(e) => set({ to: e.target.value })} />
      </div>
    </div>
  )
}
