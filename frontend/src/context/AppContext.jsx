import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  adminApi,
  authApi,
  getAdminToken,
  getMemberToken,
  gymAccessApi,
  mapBookingFromApi,
  mapOrderFromApi,
  mapPlanFromApi,
  mapTrainerDetailFromApi,
  membershipsApi,
  ordersApi,
  plansApi,
  ptBookingsApi,
  remindersApi,
  removePendingPaymentLink,
  savePendingPaymentLink,
  setAdminToken,
  setMemberToken,
  tokensApi,
  trainersApi,
} from '../lib/api.js'
import { addMinutes, normalizePhone, todayISO } from '../lib/data.js'

const AppContext = createContext(null)

const emptyRecord = () => ({
  membership: null,
  membershipHistory: [],
  ptTokens: 0,
  dailyTokens: 0,
  dailyVisits: [],
  bookings: [],
  payments: [],
})

const uid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const stripPhone = (p) => String(p || '').replace(/[^\d]/g, '')

export function AppProvider({ children }) {
  const [user, setUser] = useState(null)
  const [admin, setAdmin] = useState(null)
  const [authReady, setAuthReady] = useState(false)

  const [plans, setPlans] = useState([])
  const [trainers, setTrainers] = useState([])
  const [record, setRecord] = useState(emptyRecord)

  const [adminUsers, setAdminUsers] = useState([])
  const [adminBookings, setAdminBookings] = useState([])
  const [adminOrders, setAdminOrders] = useState([])
  const [adminDashboard, setAdminDashboard] = useState(null)
  const [adminRiskList, setAdminRiskList] = useState([])
  const [adminReminderLogs, setAdminReminderLogs] = useState([])
  const [adminWebhookLogs, setAdminWebhookLogs] = useState([])
  const [adminRemindersLocal, setAdminRemindersLocal] = useState({})

  const [toasts, setToasts] = useState([])

  const toast = useCallback((message, tone = 'default') => {
    const id = uid('t')
    setToasts((t) => [...t.slice(-2), { id, message, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600)
  }, [])

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  // ---------- public data (plans + trainers & schedules) ----------
  const refreshPublicData = useCallback(async ({ includeInactive = false } = {}) => {
    try {
      const [planRows, trainerRows] = await Promise.all([
        plansApi.list(includeInactive ? {} : { is_active: true }),
        trainersApi.list(includeInactive ? {} : { is_active: true }),
      ])
      setPlans((planRows || []).map(mapPlanFromApi))

      const details = await Promise.all(
        (trainerRows || []).map((t) => trainersApi.getById(t.id).catch(() => ({ ...t, schedules: [] }))),
      )
      setTrainers(details.map(mapTrainerDetailFromApi))
    } catch {
      // Backend mungkin belum aktif; biarkan state tetap aman
    }
  }, [])

  // ---------- member data ----------
  const refreshMemberData = useCallback(async (tokenOverride = null) => {
    const token = tokenOverride || getMemberToken()
    if (!token) {
      setRecord(emptyRecord())
      return
    }
    try {
      const [memRes, tokRes, bkRes, daRes, ordRes] = await Promise.all([
        membershipsApi.me(token),
        tokensApi.me(token),
        ptBookingsApi.me(token),
        gymAccessApi.me(token),
        ordersApi.list(token),
      ])

      const active = memRes?.active_membership
      const membership = active
        ? {
            id: active.id,
            label: active.plan_name,
            category: active.plan_category,
            startedAt: active.start_date,
            expiresAt: active.end_date,
            daysRemaining: active.days_remaining,
            status: active.status,
            unlimited: Number(active.duration_days || 0) >= 30,
          }
        : null

      setRecord({
        membership,
        membershipHistory: memRes?.history || [],
        ptTokens: Number(tokRes?.pt_session?.balance || 0),
        dailyTokens: Number(tokRes?.gym_daily?.balance || 0),
        dailyVisits: (daRes || [])
          .filter((d) => d.status === 'ACTIVE')
          .map((d) => ({ id: d.id, date: String(d.access_date).slice(0, 10), status: d.status })),
        bookings: (bkRes || []).map(mapBookingFromApi),
        payments: (ordRes || []).map(mapOrderFromApi),
      })
    } catch {
      /* abaikan error parsial */
    }
  }, [])

  // ---------- admin data ----------
  const refreshAdminData = useCallback(
    async (tokenOverride = null) => {
      const token = tokenOverride || getAdminToken()
      if (!token) return
      try {
        const [dash, users, risk, bookings, orders, remLogs, whLogs] = await Promise.all([
          adminApi.dashboard(token),
          adminApi.users(token, { role: 'USER', limit: 200 }),
          adminApi.riskMonitor(token, { limit: 200 }).catch(() => []),
          ptBookingsApi.all(token).catch(() => []),
          ordersApi.list(token).catch(() => []),
          remindersApi.logs(token, { limit: 100 }).catch(() => []),
          adminApi.webhookLogs(token, { limit: 50 }).catch(() => []),
        ])
        setAdminDashboard(dash || null)
        setAdminUsers(users || [])
        setAdminRiskList(risk || [])
        setAdminBookings((bookings || []).map(mapBookingFromApi))
        setAdminOrders((orders || []).map(mapOrderFromApi))
        setAdminReminderLogs(remLogs || [])
        setAdminWebhookLogs(whLogs || [])
        await refreshPublicData({ includeInactive: true })
      } catch {
        /* abaikan */
      }
    },
    [refreshPublicData],
  )

  // ---------- initial bootstrap ----------
  useEffect(() => {
    let mounted = true
    const init = async () => {
      await refreshPublicData()

      const mToken = getMemberToken()
      if (mToken) {
        try {
          const me = await authApi.me(mToken)
          if (mounted) {
            setUser({ ...me, username: String(me.id) })
            await refreshMemberData(mToken)
          }
        } catch {
          setMemberToken(null)
        }
      }

      const aToken = getAdminToken()
      if (aToken) {
        try {
          const me = await authApi.me(aToken)
          if (mounted && me?.role === 'ADMIN') {
            setAdmin({ ...me, username: String(me.id) })
            await refreshAdminData(aToken)
          } else {
            setAdminToken(null)
          }
        } catch {
          setAdminToken(null)
        }
      }

      if (mounted) setAuthReady(true)
    }
    init()
    return () => {
      mounted = false
    }
  }, [refreshPublicData, refreshMemberData, refreshAdminData])

  const isMemberActive = useMemo(() => {
    const m = record.membership
    if (!m) return false
    return ['AKTIF', 'AKAN_HABIS'].includes(m.status) && String(m.expiresAt).slice(0, 10) >= todayISO()
  }, [record.membership])

  // ---------- member auth ----------
  const login = useCallback(
    async (phone, password) => {
      try {
        const res = await authApi.login({ phone: stripPhone(phone), password })
        setMemberToken(res.token)
        setUser({ ...res.user, username: String(res.user.id) })
        await refreshMemberData(res.token)
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.message }
      }
    },
    [refreshMemberData],
  )

  const register = useCallback(
    async ({ name, phone, password }) => {
      try {
        const res = await authApi.register({
          name: name.trim(),
          phone: normalizePhone(phone),
          password,
        })
        setMemberToken(res.token)
        setUser({ ...res.user, username: String(res.user.id) })
        await refreshMemberData(res.token)
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.message }
      }
    },
    [refreshMemberData],
  )

  const logout = useCallback(() => {
    setMemberToken(null)
    setUser(null)
    setRecord(emptyRecord())
  }, [])

  // ---------- admin auth ----------
  const adminLogin = useCallback(
    async (username, password) => {
      try {
        const res = await authApi.adminLogin({ username: String(username || '').trim(), password })
        if (res.user?.role !== 'ADMIN') {
          return { ok: false, error: 'Akun ini bukan akun Admin.' }
        }
        setAdminToken(res.token)
        setAdmin({ ...res.user, username: res.user.username || String(res.user.id) })
        await refreshAdminData(res.token)
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.message }
      }
    },
    [refreshAdminData],
  )

  const adminLogout = useCallback(() => {
    setAdminToken(null)
    setAdmin(null)
    refreshPublicData({ includeInactive: false })
  }, [refreshPublicData])

  // ---------- member actions ----------
  const createOrder = useCallback(
    async ({ planId, method }) => {
      const token = getMemberToken()
      if (!token) return { ok: false, error: 'Login dulu untuk membeli membership.' }
      try {
        const data = await ordersApi.create(token, { plan_id: Number(planId), method })
        savePendingPaymentLink(data?.order?.id, data?.midtrans)
        await refreshMemberData(token)
        return { ok: true, data }
      } catch (err) {
        return { ok: false, error: err.message }
      }
    },
    [refreshMemberData],
  )

  const cancelOrder = useCallback(
    async (orderId) => {
      const token = getMemberToken()
      if (!token) return { ok: false, error: 'Login dulu.' }
      try {
        await ordersApi.cancel(token, orderId)
        removePendingPaymentLink(orderId)
        await refreshMemberData(token)
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.message }
      }
    },
    [refreshMemberData],
  )

  const bookSession = useCallback(
    async ({ date, time, end, trainerId }) => {
      const token = getMemberToken()
      if (!token) return { ok: false, error: 'Login dulu untuk booking.' }
      try {
        await ptBookingsApi.create(token, {
          trainer_id: Number(trainerId),
          session_date: date,
          start_time: time,
          end_time: end,
        })
        await refreshMemberData(token)
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.message }
      }
    },
    [refreshMemberData],
  )

  const cancelBooking = useCallback(
    async (id) => {
      const token = getMemberToken()
      if (!token) return { ok: false, error: 'Login dulu.' }
      try {
        await ptBookingsApi.cancel(token, id)
        await refreshMemberData(token)
        toast('Booking dibatalkan dan 1 token PT dikembalikan.', 'success')
        return { ok: true }
      } catch (err) {
        toast(err.message, 'warning')
        return { ok: false, error: err.message }
      }
    },
    [refreshMemberData, toast],
  )

  const reserveDaily = useCallback(
    async (date) => {
      const token = getMemberToken()
      if (!token) return { ok: false, error: 'Login dulu.' }
      try {
        await gymAccessApi.redeem(token, date)
        await refreshMemberData(token)
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err.message }
      }
    },
    [refreshMemberData],
  )

  // ---------- admin actions ----------
  const setBookingStatus = useCallback(
    async (_username, id, status) => {
      const token = getAdminToken()
      if (!token) return { ok: false, error: 'Sesi admin berakhir.' }
      try {
        if (status === 'CANCELLED') {
          await ptBookingsApi.cancel(token, id)
        } else {
          await ptBookingsApi.updateStatus(token, id, status)
        }
        await refreshAdminData(token)
        return { ok: true }
      } catch (err) {
        toast(err.message, 'warning')
        return { ok: false, error: err.message }
      }
    },
    [refreshAdminData, toast],
  )

  const adjustToken = useCallback(
    async (userId, delta, tokenType = 'PT_SESSION') => {
      const token = getAdminToken()
      if (!token) return { ok: false, error: 'Sesi admin berakhir.' }
      try {
        await tokensApi.adjust(token, {
          user_id: Number(userId),
          token_type: tokenType,
          change_amount: Number(delta),
        })
        await refreshAdminData(token)
        return { ok: true }
      } catch (err) {
        toast(err.message, 'warning')
        return { ok: false, error: err.message }
      }
    },
    [refreshAdminData, toast],
  )

  const createTrainer = useCallback(
    async ({ name, phone }) => {
      const token = getAdminToken()
      if (!token) return { ok: false, error: 'Sesi admin berakhir.' }
      try {
        await trainersApi.create(token, {
          name: name.trim(),
          phone: normalizePhone(phone),
          is_active: true,
        })
        await refreshPublicData({ includeInactive: true })
        return { ok: true }
      } catch (err) {
        toast(err.message, 'warning')
        return { ok: false, error: err.message }
      }
    },
    [refreshPublicData, toast],
  )

  const toggleUserStatus = useCallback(
    async (userId, isActive) => {
      const token = getAdminToken()
      if (!token) return { ok: false, error: 'Sesi admin berakhir.' }
      try {
        await adminApi.updateUserStatus(token, userId, isActive)
        await refreshAdminData(token)
        return { ok: true }
      } catch (err) {
        toast(err.message, 'warning')
        return { ok: false, error: err.message }
      }
    },
    [refreshAdminData, toast],
  )

  const setTrainerActive = useCallback(
    async (trainerId, active) => {
      const token = getAdminToken()
      if (!token) return
      try {
        if (active) await trainersApi.update(token, trainerId, { is_active: true })
        else await trainersApi.deactivate(token, trainerId)
        await refreshPublicData({ includeInactive: true })
      } catch (err) {
        toast(err.message, 'warning')
      }
    },
    [refreshPublicData, toast],
  )

  const setSlotActive = useCallback(
    async (trainerId, slotId, active) => {
      const token = getAdminToken()
      if (!token) return
      try {
        if (active) await trainersApi.updateSchedule(token, trainerId, slotId, { is_active: true })
        else await trainersApi.deactivateSchedule(token, trainerId, slotId)
        await refreshPublicData({ includeInactive: true })
      } catch (err) {
        toast(err.message, 'warning')
      }
    },
    [refreshPublicData, toast],
  )

  const addSlot = useCallback(
    async (trainerId, dayOfWeek, time, endTime) => {
      const token = getAdminToken()
      if (!token) return { ok: false, error: 'Sesi admin berakhir.' }
      try {
        await trainersApi.createSchedule(token, trainerId, {
          day_of_week: Number(dayOfWeek),
          start_time: time,
          end_time: endTime || addMinutes(time, 90),
          is_active: true,
        })
        await refreshPublicData({ includeInactive: true })
        return { ok: true }
      } catch (err) {
        toast(err.message, 'warning')
        return { ok: false, error: err.message }
      }
    },
    [refreshPublicData, toast],
  )

  const savePlan = useCallback(
    async (plan, isNew = false) => {
      const token = getAdminToken()
      if (!token) return { ok: false, error: 'Sesi admin berakhir.' }
      const body = {
        name: plan.name.trim(),
        category: plan.category,
        duration_days: Number(plan.durationDays || 0),
        gym_daily_token_amount: Number(plan.gymDailyTokens || 0),
        pt_token_amount: Number(plan.ptSessions || 0),
        price: Number(plan.price),
        is_active: plan.active !== false,
      }
      try {
        if (isNew) await plansApi.create(token, body)
        else await plansApi.update(token, plan.id, body)
        await refreshPublicData({ includeInactive: true })
        return { ok: true }
      } catch (err) {
        toast(err.message, 'warning')
        return { ok: false, error: err.message }
      }
    },
    [refreshPublicData, toast],
  )

  const togglePlan = useCallback(
    async (plan) => {
      const token = getAdminToken()
      if (!token) return
      try {
        if (plan.active) await plansApi.deactivate(token, plan.id)
        else await plansApi.update(token, plan.id, { is_active: true })
        await refreshPublicData({ includeInactive: true })
      } catch (err) {
        toast(err.message, 'warning')
      }
    },
    [refreshPublicData, toast],
  )

  const runRetentionPipeline = useCallback(
    async (opts = {}) => {
      const token = getAdminToken()
      if (!token) return { ok: false, error: 'Sesi admin berakhir.' }
      try {
        const res = await remindersApi.runRetention(token, opts)
        await refreshAdminData(token)
        return { ok: true, data: res }
      } catch (err) {
        return { ok: false, error: err.message }
      }
    },
    [refreshAdminData],
  )

  const runPtReminderPipeline = useCallback(
    async (opts = {}) => {
      const token = getAdminToken()
      if (!token) return { ok: false, error: 'Sesi admin berakhir.' }
      try {
        const res = await remindersApi.runPt(token, opts)
        await refreshAdminData(token)
        return { ok: true, data: res }
      } catch (err) {
        return { ok: false, error: err.message }
      }
    },
    [refreshAdminData],
  )

  const checkAiHealth = useCallback(async () => {
    const token = getAdminToken()
    if (!token) return { ok: false, error: 'Sesi admin berakhir.' }
    try {
      const res = await remindersApi.aiHealth(token)
      return { ok: true, data: res }
    } catch (err) {
      return { ok: false, error: err.message }
    }
  }, [])

  const markReminder = useCallback((key, status) => {
    setAdminRemindersLocal((prev) => ({ ...prev, [key]: { status, at: new Date().toISOString() } }))
  }, [])

  // Struktur `db` kompatibel untuk halaman admin yang membaca daftar member, order, dan pengingat
  const db = useMemo(() => {
    const users = adminUsers.map((u) => ({
      id: u.id,
      username: String(u.id),
      userRef: u.user_ref,
      name: u.name,
      phone: u.phone,
      isActive: u.is_active,
      createdAt: u.created_at,
    }))

    const riskByUserId = new Map(adminRiskList.map((r) => [r.user_id, r]))
    const records = {}

    adminUsers.forEach((u) => {
      const key = String(u.id)
      const rk = riskByUserId.get(u.id)
      records[key] = {
        membership: u.active_membership_status
          ? {
              label: rk?.plan_name || 'Membership',
              status: u.active_membership_status,
              expiresAt: u.active_membership_end_date,
              unlimited: u.gym_daily_tokens === 0,
            }
          : null,
        ptTokens: Number(u.pt_session_tokens || 0),
        dailyTokens: Number(u.gym_daily_tokens || 0),
        bookings: adminBookings.filter((b) => b.userId === u.id),
        payments: adminOrders.filter((o) => o.userId === u.id),
        risk: rk
          ? {
              level: rk.risk_level,
              score: Math.round(Number(rk.score || 0) * 100),
            }
          : null,
      }
    })

    const reminders = { ...adminRemindersLocal }
    adminReminderLogs.forEach((l) => {
      const key = String(l.user_id)
      if (!reminders[key]) reminders[key] = { status: l.status, at: l.sent_at || l.scheduled_at, message: l.message, type: l.type }
    })

    return {
      users,
      records,
      plans,
      trainers,
      adjustments: [],
      reminders,
      dashboard: adminDashboard,
      riskMonitor: adminRiskList,
      orders: adminOrders,
      reminderLogs: adminReminderLogs,
      webhookLogs: adminWebhookLogs,
    }
  }, [
    adminUsers,
    adminRiskList,
    adminBookings,
    adminOrders,
    adminReminderLogs,
    adminWebhookLogs,
    adminRemindersLocal,
    adminDashboard,
    plans,
    trainers,
  ])

  const allBookings = useMemo(() => (admin ? adminBookings : record.bookings), [admin, adminBookings, record.bookings])

  const value = {
    authReady,
    db,
    user,
    admin,
    record,
    isMemberActive,
    allBookings,
    plans,
    trainers,
    login,
    register,
    logout,
    adminLogin,
    adminLogout,
    createOrder,
    cancelOrder,
    bookSession,
    cancelBooking,
    reserveDaily,
    setBookingStatus,
    adjustToken,
    toggleUserStatus,
    createTrainer,
    setTrainerActive,
    setSlotActive,
    addSlot,
    savePlan,
    togglePlan,
    runRetentionPipeline,
    runPtReminderPipeline,
    checkAiHealth,
    markReminder,
    refreshPublicData,
    refreshMemberData,
    refreshAdminData,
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
