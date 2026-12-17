import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { t } from '../lib/labels'

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', k)
    return () => {
      document.removeEventListener('keydown', k)
      prev?.focus()
    }
  }, [onClose])
  return (
    <div className="no-print overlay-in fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={`card sheet-in flex max-h-[92dvh] w-full flex-col rounded-b-none p-0 outline-none md:rounded-b-2xl ${wide ? 'md:max-w-3xl' : 'md:max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="btn-ghost !min-h-9 !px-2" onClick={onClose} aria-label="Tutup"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  )
}

type Pending = { msg: string; danger?: boolean; label: string; resolve: (v: boolean) => void }
export function useConfirm() {
  const [p, setP] = useState<Pending | null>(null)
  const confirm = useCallback((msg: string, label = 'Ya, lanjutkan', danger = true) => new Promise<boolean>((resolve) => setP({ msg, label, danger, resolve })), [])
  const done = (v: boolean) => { p?.resolve(v); setP(null) }
  const node = p && (
    <Modal title="Konfirmasi" onClose={() => done(false)}>
      <p className="mb-4 whitespace-pre-wrap">{p.msg}</p>
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={() => done(false)}>Batal</button>
        <button className={p.danger ? 'btn-danger' : 'btn-primary'} onClick={() => done(true)}>{p.label}</button>
      </div>
    </Modal>
  )
  return [confirm, node] as const
}

export function Field({ label, children, hint }: { label: string; children: (id: string) => ReactNode; hint?: string }) {
  const id = useId()
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children(id)}
      {hint && <p className="muted text-xs">{hint}</p>}
    </div>
  )
}

export const Select = ({ value, onChange, options, id, blank }: { value: string; onChange: (v: string) => void; options: readonly string[]; id?: string; blank?: string }) => (
  <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
    {blank !== undefined && <option value="">{blank}</option>}
    {options.map((o) => <option key={o} value={o}>{t(o)}</option>)}
  </select>
)

const tone: Record<string, string> = {
  Completed: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
  'In Progress': 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
  Blocked: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  High: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  Medium: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
}
export const Badge = ({ v }: { v: string }) => (
  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${tone[v] ?? 'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200'}`}>{t(v)}</span>
)

export const Empty = ({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) => (
  <div className="card flex flex-col items-center gap-2 py-10 text-center">
    <p className="font-medium">{title}</p>
    {hint && <p className="muted max-w-sm text-sm">{hint}</p>}
    {action}
  </div>
)

export const Loading = () => <p className="muted p-6 text-center" role="status">Memuat…</p>

export const PageHead = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
    <h1 className="text-2xl font-semibold">{title}</h1>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
)

export const Err = ({ msg }: { msg: string }) => msg ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{msg}</p> : null

export const errMsg = (e: unknown) => {
  const i = (e as { issues?: { message: string; path: (string | number)[] }[] })?.issues
  if (i?.length) return i.map((x) => x.message).join('; ')
  return e instanceof Error ? e.message : String(e)
}

/** Click-to-expand multi-line text. React escapes content; no HTML is ever injected. */
export const Text = ({ label, v }: { label: string; v: string }) => v.trim() ? (
  <div><dt className="muted text-xs font-medium uppercase">{label}</dt><dd className="whitespace-pre-wrap break-words text-sm">{v}</dd></div>
) : null
