import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { ADMIN_ACCOUNT, seedPlans, seedRecords, seedTrainers, seedUsers } from '../lib/seed.js'
import { addMinutes, normalizePhone } from '../lib/data.js'

// Satu store untuk member & admin. Disimpan di localStorage dan disinkronkan antar tab.
const KEY = 'aisyah-gym-v2'
const AppContext = createContext(null)

const emptyRecord = () => ({ membership: null, ptTokens: 0, dailyTokens: 0, dailyVisits: [], bookings: [], payments: [] })
const uid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

const initialState = () => ({
  users: seedUsers(),
  admins: [ADMIN_ACCOUNT],
  records: seedRecords(),
  plans: seedPlans(),
  trainers: seedTrainers(),
  adjustments: [],
  reminders: {},
  session: null, // username member yang login
  adminSession: null, // username admin yang login
})

function loadState() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch (e) {
    /* data rusak: pakai seed */
  }
  return initialState()
}

// Update satu record booking; refund token jika dibatalkan sebelum sesi berjalan
const applyBooking = (r, id, status) => {
  const b = r.bookings.find((x) => x.id === id)
  if (!b || b.status === status) return r
  const refund = status === 'CANCELLED' && b.status === 'BOOKED' && b.paidWith === 'Token PT'
  return {
    ...r,
    bookings: r.bookings.map((x) => (x.id === id ? { ...x, status, updatedAt: new Date().toISOString() } : x)),
    ptTokens: (r.ptTokens || 0) + (refund ? 1 : 0),
  }
}

export function AppProvider({ children }) {
  const [state, setState] = useState(loadState)
  const [toasts, setToasts] = useState([])

  // simpan & sinkron antar tab (member di satu tab, admin di tab lain)
  useEffect(() => {
    const s = JSON.stringify(state)
    if (localStorage.getItem(KEY) !== s) localStorage.setItem(KEY, s)
  }, [state])

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === KEY && e.newValue) {
        try {
          setState(JSON.parse(e.newValue))
        } catch (err) {
          /* abaikan */
        }
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const toast = useCallback((message, tone = 'default') => {
    const id = uid('t')
    setToasts((t) => [...t.slice(-2), { id, message, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3400)
  }, [])

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  // ---------- derived ----------
  const user = useMemo(() => {
    const u = state.users.find((x) => x.username === state.session)
    return u ? { username: u.username, name: u.name, phone: u.phone } : null
  }, [state.session, state.users])

  const admin = useMemo(() => {
    const a = state.admins.find((x) => x.username === state.adminSession)
    return a ? { username: a.username, name: a.name, role: a.role } : null
  }, [state.adminSession, state.admins])

  const record = useMemo(
    () => (user ? { ...emptyRecord(), ...(state.records[user.username] || {}) } : emptyRecord()),
    [user, state.records],
  )

  const isMemberActive = !!(record.membership && new Date(record.membership.expiresAt) > new Date())

  // semua booking dari semua member (untuk jadwal & admin)
  const allBookings = useMemo(
    () =>
      Object.entries(state.records).flatMap(([username, r]) =>
        (r.bookings || []).map((b) => ({ ...b, username, memberName: state.users.find((u) => u.username === username)?.name || username })),
      ),
    [state.records, state.users],
  )

  // ---------- member auth ----------
  // Login member memakai nomor HP + password. `username` tetap dipakai sebagai ID internal.
  const login = useCallback(
    (phone, password) => {
      const target = normalizePhone(phone)
      const u = state.users.find((x) => normalizePhone(x.phone) === target)
      if (!u) return { ok: false, error: 'Nomor HP belum terdaftar. Silakan daftar member dulu.' }
      if (u.password !== password) return { ok: false, error: 'Password yang kamu masukkan salah.' }
      setState((s) => ({ ...s, session: u.username }))
      return { ok: true }
    },
    [state.users],
  )

  const register = useCallback(
    ({ name, phone, password }) => {
      const cleanPhone = normalizePhone(phone)
      if (state.users.some((x) => normalizePhone(x.phone) === cleanPhone)) {
        return { ok: false, error: 'Nomor HP sudah terdaftar. Silakan login.' }
      }
      // ID internal dibuat otomatis dari nomor HP (tidak ditampilkan ke member)
      let key = `m${cleanPhone}`
      while (state.users.some((x) => x.username === key)) key = `${key}_`
      setState((s) => ({
        ...s,
        users: [...s.users, { username: key, password, name: name.trim(), phone: cleanPhone, createdAt: new Date().toISOString() }],
        records: { ...s.records, [key]: emptyRecord() },
        session: key,
      }))
      return { ok: true }
    },
    [state.users],
  )

  const logout = useCallback(() => setState((s) => ({ ...s, session: null })), [])

  // ---------- admin auth ----------
  const adminLogin = useCallback(
    (identifier, password) => {
      const a = state.admins.find((x) => x.username === identifier.trim().toLowerCase())
      if (!a) return { ok: false, error: 'Akun admin tidak ditemukan.' }
      if (a.password !== password) return { ok: false, error: 'Password admin salah.' }
      setState((s) => ({ ...s, adminSession: a.username }))
      return { ok: true }
    },
    [state.admins],
  )

  const adminLogout = useCallback(() => setState((s) => ({ ...s, adminSession: null })), [])

  // ---------- member actions ----------
  // Beli paket / top-up. Token harian & PT ditambah sesuai paket (qty sudah dikali di halaman paket)
  const purchase = useCallback(
    ({ durationDays, ptTokens, dailyTokens, unlimited, total, label, method, planId }) => {
      if (!user) return
      const now = new Date()
      setState((s) => {
        const r = { ...emptyRecord(), ...(s.records[user.username] || {}) }
        let membership = r.membership
        if (durationDays > 0) {
          const active = membership && new Date(membership.expiresAt) > now
          const base = active ? new Date(membership.expiresAt) : now
          const expires = new Date(base)
          expires.setDate(expires.getDate() + durationDays)
          membership = {
            label,
            startedAt: active ? membership.startedAt : now.toISOString(),
            expiresAt: expires.toISOString(),
            unlimited: !!unlimited || (!!active && !!membership.unlimited),
          }
        }
        const payment = { id: uid('pay'), date: now.toISOString(), label, planId, amount: total, method, status: 'PAID', orderId: `MID-${uid('').slice(-6).toUpperCase()}` }
        return {
          ...s,
          records: {
            ...s.records,
            [user.username]: {
              ...r,
              membership,
              ptTokens: (r.ptTokens || 0) + (ptTokens || 0),
              dailyTokens: (r.dailyTokens || 0) + (dailyTokens || 0),
              payments: [payment, ...r.payments],
            },
          },
        }
      })
    },
    [user],
  )

  // Booking sesi Private PT: wajib pakai 1 Token PT (sesi 90 menit)
  const bookSession = useCallback(
    ({ date, time, end, trainerId, trainer, focus }) => {
      if (!user) return { ok: false, error: 'Login dulu untuk booking.' }
      if (record.ptTokens < 1) return { ok: false, error: 'Saldo Token PT kamu kosong.' }
      const clash = allBookings.some((b) => b.date === date && b.time === time && b.trainerId === trainerId && b.status !== 'CANCELLED')
      if (clash) return { ok: false, error: 'Slot ini baru saja dibooking orang lain.' }
      const booking = { id: uid('bk'), date, time, end, trainerId, trainer, focus, price: 0, paidWith: 'Token PT', status: 'BOOKED', createdAt: new Date().toISOString() }
      setState((s) => {
        const r = { ...emptyRecord(), ...(s.records[user.username] || {}) }
        return {
          ...s,
          records: { ...s.records, [user.username]: { ...r, bookings: [booking, ...r.bookings], ptTokens: r.ptTokens - 1 } },
        }
      })
      return { ok: true }
    },
    [user, record.ptTokens, allBookings],
  )

  // Ambil token membership harian untuk satu tanggal (paket unlimited tidak memakai token)
  const reserveDaily = useCallback(
    (date) => {
      if (!user) return { ok: false, error: 'Login dulu.' }
      const r = record
      if (!r.membership || new Date(r.membership.expiresAt) <= new Date()) return { ok: false, error: 'Membership kamu tidak aktif.' }
      if (!r.membership.unlimited && r.dailyTokens < 1) return { ok: false, error: 'Token membership harian kamu habis.' }
      if ((r.dailyVisits || []).some((v) => v.date === date)) return { ok: false, error: 'Tanggal ini sudah kamu pakai.' }
      setState((s) => {
        const cur = { ...emptyRecord(), ...(s.records[user.username] || {}) }
        return {
          ...s,
          records: {
            ...s.records,
            [user.username]: {
              ...cur,
              dailyTokens: cur.membership?.unlimited ? cur.dailyTokens : cur.dailyTokens - 1,
              dailyVisits: [{ id: uid('dv'), date }, ...(cur.dailyVisits || [])],
            },
          },
        }
      })
      return { ok: true }
    },
    [user, record],
  )

  const cancelBooking = useCallback(
    (id) => {
      if (!user) return
      setState((s) => ({
        ...s,
        records: { ...s.records, [user.username]: applyBooking({ ...emptyRecord(), ...(s.records[user.username] || {}) }, id, 'CANCELLED') },
      }))
    },
    [user],
  )

  // ---------- admin actions (mengubah data yang sama dengan member) ----------
  const setBookingStatus = useCallback((username, id, status) => {
    setState((s) => ({
      ...s,
      records: { ...s.records, [username]: applyBooking({ ...emptyRecord(), ...(s.records[username] || {}) }, id, status) },
    }))
  }, [])

  const adjustToken = useCallback((username, delta, reason, byName) => {
    setState((s) => {
      const r = { ...emptyRecord(), ...(s.records[username] || {}) }
      const entry = { id: uid('adj'), username, delta, reason, by: byName, at: new Date().toISOString() }
      return {
        ...s,
        records: { ...s.records, [username]: { ...r, ptTokens: Math.max(0, (r.ptTokens || 0) + delta) } },
        adjustments: [entry, ...s.adjustments].slice(0, 200),
      }
    })
  }, [])

  const setTrainerActive = useCallback((trainerId, active) => {
    setState((s) => ({ ...s, trainers: s.trainers.map((t) => (t.id === trainerId ? { ...t, active } : t)) }))
  }, [])

  const setSlotActive = useCallback((trainerId, slotId, active) => {
    setState((s) => ({
      ...s,
      trainers: s.trainers.map((t) =>
        t.id === trainerId ? { ...t, slots: t.slots.map((x) => (x.id === slotId ? { ...x, active } : x)) } : t,
      ),
    }))
  }, [])

  const addSlot = useCallback((trainerId, time, focus) => {
    setState((s) => ({
      ...s,
      trainers: s.trainers.map((t) =>
        t.id === trainerId ? { ...t, slots: [...t.slots, { id: uid('slot'), time, end: addMinutes(time, 90), focus, active: true }].sort((a, b) => a.time.localeCompare(b.time)) } : t,
      ),
    }))
  }, [])

  const savePlan = useCallback((plan) => {
    setState((s) => {
      const exists = s.plans.some((p) => p.id === plan.id)
      return { ...s, plans: exists ? s.plans.map((p) => (p.id === plan.id ? { ...p, ...plan } : p)) : [...s.plans, plan] }
    })
  }, [])

  const togglePlan = useCallback((id) => {
    setState((s) => ({ ...s, plans: s.plans.map((p) => (p.id === id ? { ...p, active: !p.active } : p)) }))
  }, [])

  const markReminder = useCallback((username, status) => {
    setState((s) => ({ ...s, reminders: { ...s.reminders, [username]: { status, at: new Date().toISOString() } } }))
  }, [])

  const resetDemo = useCallback(() => {
    localStorage.removeItem(KEY)
    setState(initialState())
  }, [])

  const value = {
    db: state,
    user,
    admin,
    record,
    isMemberActive,
    allBookings,
    plans: state.plans,
    trainers: state.trainers,
    login,
    register,
    logout,
    adminLogin,
    adminLogout,
    purchase,
    bookSession,
    cancelBooking,
    reserveDaily,
    setBookingStatus,
    adjustToken,
    setTrainerActive,
    setSlotActive,
    addSlot,
    savePlan,
    togglePlan,
    markReminder,
    resetDemo,
    toasts,
    toast,
    dismissToast,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp harus dipakai di dalam AppProvider')
  return ctx
}
