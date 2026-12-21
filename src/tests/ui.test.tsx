import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { saveSettings } from '../db/repo'
import { App } from '../App'
import { ActivityForm } from '../features/activities/ActivityForm'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  window.location.hash = '#/'
})

describe('wizard + app', () => {
  it('shows wizard first, skip leads to dashboard with real zero stats', async () => {
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /lewati/i }))
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(await screen.findByText('Belum ada data')).toBeInTheDocument()
    expect((await db.app_settings.get('main'))?.setupDone).toBe(true)
  })
})

describe('activity CRUD via UI', () => {
  it('create -> shows in list -> duplicate -> delete (confirm) -> gone', async () => {
    await saveSettings({ setupDone: true })
    window.location.hash = '#/aktivitas'
    render(<App />)
    const user = userEvent.setup()
    await user.click((await screen.findAllByRole('button', { name: /tambah/i }))[0])
    await user.type(await screen.findByLabelText(/judul aktivitas/i), 'Install Node')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Install Node')).toBeInTheDocument()
    expect(await db.activities.count()).toBe(1)

    await user.click(screen.getByRole('button', { name: /duplikat install node/i }))
    await waitFor(async () => expect(await db.activities.count()).toBe(2))

    await user.click(screen.getAllByRole('button', { name: /hapus install node/i })[0])
    await user.click(await screen.findByRole('button', { name: 'Hapus' }))
    await waitFor(async () => expect((await db.activities.filter((a) => !a.deletedAt).count())).toBe(1))
    expect(await db.deletion_tombstones.count()).toBe(1)
  })

  it('multi-day: one record per day sharing seriesId; edit range adds/removes days; list shows one entry', async () => {
    await saveSettings({ setupDone: true })
    const user = userEvent.setup()
    const { unmount } = render(<ActivityForm onDone={() => {}} />)
    await user.type(screen.getByLabelText(/judul aktivitas/i), 'Maintenance')
    fireEvent.change(screen.getByLabelText('Tanggal *'), { target: { value: '2026-08-12' } })
    fireEvent.change(screen.getByLabelText(/sampai tanggal/i), { target: { value: '2026-08-13' } })
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(async () => expect(await db.activities.count()).toBe(2))
    const rows = await db.activities.toArray()
    expect(new Set(rows.map((r) => r.seriesId)).size).toBe(1)
    expect(rows[0].seriesId).toBeTruthy()
    expect(rows.map((r) => r.date).sort()).toEqual(['2026-08-12', '2026-08-13'])
    unmount()

    window.location.hash = '#/aktivitas'
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Rabu - Kamis, 12 - 13 Agt 2026' })).toBeInTheDocument()
    expect(screen.getAllByText('Maintenance')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: /edit maintenance/i }))
    const dlg = within(await screen.findByRole('dialog'))
    fireEvent.change(dlg.getByLabelText(/sampai tanggal/i), { target: { value: '2026-08-14' } })
    await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }))
    await waitFor(async () => expect((await db.activities.filter((a) => !a.deletedAt).count())).toBe(3))
    expect(await screen.findByRole('heading', { name: 'Rabu - Jumat, 12 - 14 Agt 2026' })).toBeInTheDocument()
  })

  it('multi-day: skipped weekdays follow Settings and can be changed per activity', async () => {
    await saveSettings({ setupDone: true, offDays: [0, 5] }) // libur Minggu + Jumat, kerja sampai Sabtu
    const user = userEvent.setup()
    render(<ActivityForm onDone={() => {}} />)
    await user.type(screen.getByLabelText(/judul aktivitas/i), 'Shift')
    fireEvent.change(screen.getByLabelText('Tanggal *'), { target: { value: '2026-08-14' } }) // Jumat
    fireEvent.change(screen.getByLabelText(/sampai tanggal/i), { target: { value: '2026-08-17' } }) // Senin
    const jum = await screen.findByRole('checkbox', { name: 'Jum' })
    const min = screen.getByRole('checkbox', { name: 'Min' })
    await waitFor(() => { expect(jum).toBeChecked(); expect(min).toBeChecked() })
    expect(screen.getByRole('checkbox', { name: 'Sab' })).not.toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: 'Sen' })) // tanpa Senin
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(async () => expect(await db.activities.count()).toBe(1))
    expect((await db.activities.toArray())[0].date).toBe('2026-08-15') // hanya Sabtu
  })

  it('rejects end time before start time', async () => {
    render(<ActivityForm onDone={() => {}} />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/judul aktivitas/i), 'X')
    await user.type(screen.getByLabelText('Jam mulai'), '10:00')
    await user.type(screen.getByLabelText('Jam selesai'), '09:00')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/jam selesai/i)
    expect(await db.activities.count()).toBe(0)
  })

  it('renders HTML in user text as plain text', async () => {
    await saveSettings({ setupDone: true })
    window.location.hash = '#/aktivitas'
    render(<App />)
    const user = userEvent.setup()
    await user.click((await screen.findAllByRole('button', { name: /tambah/i }))[0])
    await user.type(await screen.findByLabelText(/judul aktivitas/i), '<img src=x onerror=alert(1)>')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument()
    expect(document.querySelector('img[src="x"]')).toBeNull()
  })
})
