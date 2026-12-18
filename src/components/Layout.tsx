import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { BookOpen, CalendarCheck, ClipboardList, Database, FileText, LayoutDashboard, ListChecks, Menu, Plus, Search, Settings as Cog, ShieldCheck, WifiOff } from 'lucide-react'
import { useSettings } from '../hooks'
import { Modal } from './ui'
import { ActivityForm } from '../features/activities/ActivityForm'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/aktivitas', label: 'Aktivitas', icon: ClipboardList },
  { to: '/tugas', label: 'Tugas', icon: ListChecks },
  { to: '/belajar', label: 'Belajar', icon: BookOpen },
  { to: '/review', label: 'Review', icon: CalendarCheck },
  { to: '/cari', label: 'Cari', icon: Search },
  { to: '/laporan', label: 'Laporan', icon: FileText },
  { to: '/data', label: 'Data', icon: Database },
  { to: '/pengaturan', label: 'Pengaturan', icon: Cog },
  { to: '/privasi', label: 'Privasi', icon: ShieldCheck },
]
const BOTTOM = ['/', '/aktivitas', '/tugas', '/cari']

const link = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium ${isActive ? 'bg-red-600 text-white' : 'hover:bg-neutral-200 dark:hover:bg-neutral-800'}`

function useOnline() {
  const [on, setOn] = useState(navigator.onLine)
  useEffect(() => {
    const u = () => setOn(navigator.onLine)
    window.addEventListener('online', u)
    window.addEventListener('offline', u)
    return () => { window.removeEventListener('online', u); window.removeEventListener('offline', u) }
  }, [])
  return on
}

export function Layout() {
  const { pathname } = useLocation()
  const online = useOnline()
  const settings = useSettings()
  const [menu, setMenu] = useState(false)
  const [quick, setQuick] = useState(false)

  useEffect(() => {
    if (!settings) return
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => document.documentElement.classList.toggle('dark', settings.theme === 'dark' || (settings.theme === 'system' && mq.matches))
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings?.theme]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="print-block min-h-dvh md:flex">
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-neutral-200 p-3 dark:border-neutral-800 md:flex">
        <div className="mb-4 px-3 pt-2">
          <p className="text-lg font-bold text-red-600">PKL Companion</p>
          <p className="muted truncate text-xs">{settings?.organization || 'Personal Internship Tracker'}</p>
        </div>
        <nav className="flex flex-1 flex-col gap-1" aria-label="Navigasi utama">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'} className={link}><n.icon size={18} />{n.label}</NavLink>)}
        </nav>
        <button className="btn-primary mt-3" onClick={() => setQuick(true)}><Plus size={18} />Catat cepat</button>
      </aside>

      <div className="min-w-0 flex-1">
        {!online && (
          <div role="status" className="no-print flex items-center justify-center gap-2 bg-amber-100 px-3 py-1.5 text-sm text-amber-900">
            <WifiOff size={16} />Offline. Data tetap tersimpan di perangkat ini.
          </div>
        )}
        <main className="mx-auto max-w-6xl p-4 pb-28 md:p-6 md:pb-6"><div key={pathname} className="page-in"><Outlet /></div></main>
      </div>

      <button className="btn-primary fab-in no-print fixed bottom-20 right-4 z-30 !h-14 !w-14 !rounded-full !p-0 shadow-lg md:hidden" onClick={() => setQuick(true)} aria-label="Catat aktivitas cepat"><Plus size={24} /></button>

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-neutral-800 dark:bg-neutral-900 md:hidden" aria-label="Navigasi bawah">
        {NAV.filter((n) => BOTTOM.includes(n.to)).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs ${isActive ? 'font-semibold text-red-600' : 'muted'}`}><n.icon size={20} />{n.label}</NavLink>
        ))}
        <button className="muted flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs" onClick={() => setMenu(true)}><Menu size={20} />Menu</button>
      </nav>

      {menu && (
        <Modal title="Menu" onClose={() => setMenu(false)}>
          <div className="grid grid-cols-2 gap-2" onClick={() => setMenu(false)}>
            {NAV.filter((n) => !BOTTOM.includes(n.to)).map((n) => <NavLink key={n.to} to={n.to} className="btn-ghost justify-start"><n.icon size={18} />{n.label}</NavLink>)}
          </div>
        </Modal>
      )}
      {quick && (
        <Modal title="Catat aktivitas" onClose={() => setQuick(false)}>
          <ActivityForm quick onDone={() => setQuick(false)} />
        </Modal>
      )}
    </div>
  )
}
