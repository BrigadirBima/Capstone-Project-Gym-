import { useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Users, Package, Dumbbell, CalendarCheck, Receipt, MessageSquare, BarChart3, LineChart, LogOut, Menu, X, RotateCcw, Search, Bell, ArrowRight } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { todayISO, formatDateLong, rupiah } from '../lib/data.js'
import { memberState } from '../lib/schedule.js'
import { Badge } from './AdminUi.jsx'

export const adminNav = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/members', label: 'Member & Token', icon: Users },
  { to: '/admin/plans', label: 'Paket Layanan', icon: Package },
  { to: '/admin/trainers', label: 'Trainer & Jadwal', icon: Dumbbell },
  { to: '/admin/bookings', label: 'Booking Private PT', icon: CalendarCheck, badgeKey: 'sessions' },
  { to: '/admin/payments', label: 'Transaksi Pembayaran', icon: Receipt },
  { to: '/admin/reminders', label: 'Pengingat WA & Risiko', icon: MessageSquare, badgeKey: 'reminders' },
  { to: '/admin/reports', label: 'Laporan', icon: BarChart3 },
  { to: '/admin/analytics', label: 'Analitik Streamlit', icon: LineChart },
]

export function RequireAdmin({ children }) {
  const { admin } = useApp()
  const location = useLocation()
  if (!admin) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  return children
}

// Palet perintah: pindah halaman atau buka profil member dengan cepat
function CommandPalette({ open, onClose, members }) {
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const navigate = useNavigate()
  const inputRef = useRef(null)

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const pages = adminNav.map((n) => ({ key: n.to, label: n.label, hint: 'Halaman', go: () => navigate(n.to) }))
    const mem = members.map((m) => ({ key: m.username, label: m.name, hint: m.phone, go: () => navigate(`/admin/members?q=${encodeURIComponent(m.name)}`) }))
    return [...pages, ...mem].filter((i) => !needle || `${i.label} ${i.hint}`.toLowerCase().includes(needle)).slice(0, 8)
  }, [q, members, navigate])

  useEffect(() => { if (open) { setQ(''); setIdx(0); setTimeout(() => inputRef.current?.focus(), 30) } }, [open])
  useEffect(() => setIdx(0), [q])

  if (!open) return null
  const run = (item) => { item?.go(); onClose() }
  const onKey = (e) => {
    if (e.key === 'Escape') onClose()
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)) }
    if (e.key === 'Enter') run(items[idx])
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[14vh]">
      <div className="absolute inset-0 bg-maroon-950/50 animate-fade-in" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Cari" className="animate-pop-in relative w-full max-w-xl overflow-hidden rounded-3xl bg-white shadow-[0_40px_80px_-30px_rgba(30,8,20,.6)]">
        <div className="flex items-center gap-3 border-b border-maroon-900/10 px-5 py-4">
          <Search className="h-4 w-4 text-pink" />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Cari halaman atau nama member…" className="flex-1 bg-transparent text-sm outline-none placeholder:text-maroon-900/35" />
          <kbd className="rounded-md bg-blush px-2 py-1 text-[10px] font-semibold text-maroon-900/50">ESC</kbd>
        </div>
        <ul className="max-h-[360px] overflow-y-auto p-2">
          {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-maroon-900/50">Tidak ada hasil.</li>}
          {items.map((it, i) => (
            <li key={it.key + i}>
              <button
                onMouseEnter={() => setIdx(i)}
                onClick={() => run(it)}
                className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-sm transition ${i === idx ? 'bg-pink-50 text-pink-600' : 'text-maroon-900 hover:bg-blush'}`}
              >
                <span className="font-semibold">{it.label}</span>
                <span className="flex items-center gap-2 text-xs text-maroon-900/50">{it.hint}{i === idx && <ArrowRight className="h-3.5 w-3.5" />}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex gap-4 border-t border-maroon-900/10 bg-blush px-5 py-3 text-[11px] text-maroon-900/50">
          <span>↑↓ pilih</span><span>Enter buka</span><span>Esc tutup</span>
        </div>
      </div>
    </div>
  )
}

export default function AdminLayout() {
  const { admin, adminLogout, refreshAdminData, toast, db, allBookings } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [palette, setPalette] = useState(false)
  const [bell, setBell] = useState(false)
  const bellRef = useRef(null)

  const members = useMemo(() => db.users.map((u) => ({ username: u.username, name: u.name, phone: u.phone, st: memberState(db.records[u.username]) })), [db])
  const needs = members.filter((m) => m.st.key === 'AKAN_HABIS' || m.st.key === 'KEDALUWARSA')
  const sessionsToday = allBookings.filter((b) => b.date === todayISO() && b.status === 'BOOKED').length
  const badges = { sessions: sessionsToday, reminders: needs.length }

  // Ctrl/⌘ + K untuk palet perintah
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p) }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // tutup popover lonceng saat klik di luar
  useEffect(() => {
    const onClick = (e) => { if (bellRef.current && !bellRef.current.contains(e.target)) setBell(false) }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => { setOpen(false); setBell(false) }, [location.pathname])

  const logout = () => { adminLogout(); navigate('/admin/login') }
  const refresh = async () => {
    await refreshAdminData()
    toast('Data dashboard diperbarui dari server.', 'success')
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-maroon-900 text-white">
      <div className="px-6 pb-6 pt-7">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-pink text-sm font-black shadow-[0_8px_20px_-8px_rgba(238,45,132,.9)]">A</span>
          <div>
            <p className="text-sm font-black tracking-tight">AISYAH GYM</p>
            <span className="mt-1 inline-block text-[10px] font-semibold uppercase tracking-[0.14em] text-pink-300">Admin space</span>
          </div>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {adminNav.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition duration-300 ${isActive ? 'bg-pink text-white shadow-[0_10px_24px_-12px_rgba(238,45,132,.9)]' : 'text-white/70 hover:translate-x-1 hover:bg-white/5 hover:text-white'}`}
          >
            <n.icon className="h-4 w-4 shrink-0" />
            <span className="flex-1">{n.label}</span>
            {n.badgeKey && badges[n.badgeKey] > 0 && (
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white group-hover:bg-white/25">{badges[n.badgeKey]}</span>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-2 p-4">
        <button onClick={refresh} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs text-white/50 transition hover:bg-white/5 hover:text-white">
          <RotateCcw className="h-3.5 w-3.5" /> Refresh data server
        </button>
        <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-pink text-xs font-black">{admin?.name.slice(0, 2).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{admin?.name}</p>
            <p className="text-[11px] text-white/50">{admin?.role} • Aktif</p>
          </div>
          <button onClick={logout} aria-label="Keluar" className="grid h-8 w-8 place-items-center rounded-lg text-white/60 transition hover:bg-white/10 hover:text-white">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-blush text-maroon-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-maroon-950/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 animate-fade-up">{sidebar}</aside>
        </div>
      )}

      <CommandPalette open={palette} onClose={() => setPalette(false)} members={members} />

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-maroon-900/10 bg-white/90 px-5 py-4 backdrop-blur md:px-8">
          <div className="flex items-center gap-3">
            <button onClick={() => setOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg lg:hidden" aria-label="Buka menu">
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <button onClick={() => setPalette(true)} className="hidden min-w-[260px] items-center gap-3 rounded-full border border-maroon-900/10 bg-blush px-4 py-2 text-left text-sm text-maroon-900/50 transition hover:border-pink/40 hover:text-maroon-900 md:flex">
              <Search className="h-4 w-4" /> Cari halaman atau member…
              <kbd className="ml-auto rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-maroon-900/45 shadow-sm">Ctrl K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 text-xs text-maroon-900/55 xl:inline-flex">{formatDateLong(todayISO())}</span>
            <span className="hidden items-center gap-2 rounded-full border border-mint-600/20 bg-mint-50 px-3 py-1.5 text-xs font-semibold text-mint-600 sm:inline-flex">
              <span className="h-2 w-2 animate-pulse rounded-full bg-mint-600" /> Live
            </span>
            <div ref={bellRef} className="relative">
              <button onClick={() => setBell((b) => !b)} aria-label="Notifikasi" className="relative grid h-10 w-10 place-items-center rounded-full border border-maroon-900/10 bg-white transition hover:border-pink hover:text-pink">
                <Bell className="h-4 w-4" />
                {needs.length > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-[20px] place-items-center rounded-full bg-pink px-1 text-[10px] font-bold text-white">{needs.length}</span>}
              </button>
              {bell && (
                <div className="animate-pop-in absolute right-0 top-12 w-80 origin-top-right overflow-hidden rounded-2xl border border-maroon-900/10 bg-white shadow-[0_24px_50px_-20px_rgba(46,14,34,.4)]">
                  <div className="border-b border-maroon-900/10 px-5 py-4">
                    <p className="text-sm font-bold">Perlu tindak lanjut</p>
                    <p className="text-xs text-maroon-900/55">{needs.length} member akan habis atau kedaluwarsa</p>
                  </div>
                  <ul className="max-h-72 divide-y divide-maroon-900/10 overflow-y-auto">
                    {needs.length === 0 && <li className="px-5 py-6 text-center text-sm text-maroon-900/50">Semua aman.</li>}
                    {needs.map((m) => (
                      <li key={m.username}>
                        <button onClick={() => { setBell(false); navigate('/admin/reminders') }} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-blush">
                          <span>
                            <span className="block text-sm font-semibold">{m.name}</span>
                            <span className="text-xs text-maroon-900/50">{m.st.key === 'KEDALUWARSA' ? 'Sudah kedaluwarsa' : `Sisa ${m.st.daysLeft} hari`}</span>
                          </span>
                          <Badge tone={m.st.key === 'KEDALUWARSA' ? 'red' : 'amber'}>{m.st.key === 'KEDALUWARSA' ? 'Lewat' : 'Segera'}</Badge>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {needs.length > 0 && (
                    <button onClick={() => { setBell(false); navigate('/admin/reminders') }} className="w-full bg-blush px-5 py-3 text-xs font-semibold text-pink-600 transition hover:bg-pink-50">Buka pusat pengingat →</button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="px-5 py-8 md:px-8">
          <div key={location.pathname} className="animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
