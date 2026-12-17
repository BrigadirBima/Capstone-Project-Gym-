// API client untuk menyambungkan frontend ke backend Express (/api/v1)
export const API_BASE = import.meta.env.VITE_API_URL || '/api/v1'

const MEMBER_TOKEN_KEY = 'aisyah-gym-member-token'
const ADMIN_TOKEN_KEY = 'aisyah-gym-admin-token'
const PENDING_MIDTRANS_KEY = 'aisyah-gym-pending-midtrans'

const readPendingMap = () => {
  try {
    return JSON.parse(localStorage.getItem(PENDING_MIDTRANS_KEY) || '{}')
  } catch {
    return {}
  }
}

export const savePendingPaymentLink = (orderId, midtrans) => {
  if (!orderId || !midtrans?.redirect_url) return
  const map = readPendingMap()
  map[String(orderId)] = {
    redirect_url: midtrans.redirect_url,
    snap_token: midtrans.snap_token || null,
  }
  localStorage.setItem(PENDING_MIDTRANS_KEY, JSON.stringify(map))
}

export const getPendingPaymentLink = (orderId) => readPendingMap()[String(orderId)] || null

export const removePendingPaymentLink = (orderId) => {
  const map = readPendingMap()
  if (String(orderId) in map) {
    delete map[String(orderId)]
    localStorage.setItem(PENDING_MIDTRANS_KEY, JSON.stringify(map))
  }
}

export const getMemberToken = () => localStorage.getItem(MEMBER_TOKEN_KEY)
export const setMemberToken = (token) => {
  if (token) localStorage.setItem(MEMBER_TOKEN_KEY, token)
  else localStorage.removeItem(MEMBER_TOKEN_KEY)
}

export const getAdminToken = () => localStorage.getItem(ADMIN_TOKEN_KEY)
export const setAdminToken = (token) => {
  if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token)
  else localStorage.removeItem(ADMIN_TOKEN_KEY)
}

export class ApiError extends Error {
  constructor(message, status, errors = null) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let res
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch (err) {
    throw new ApiError('Tidak dapat terhubung ke server backend. Pastikan backend berjalan di port 3000.', 0)
  }

  let json = null
  try {
    json = await res.json()
  } catch {
    throw new ApiError(`Respon server tidak valid (${res.status})`, res.status)
  }

  if (!res.ok || !json?.success) {
    const firstDetail = Array.isArray(json?.errors) && json.errors[0]?.message
    const msg = firstDetail ? `${json.message}: ${firstDetail}` : json?.message || `Request gagal (${res.status})`
    throw new ApiError(msg, res.status, json?.errors || null)
  }

  return json.data
}

// ---------- Adapter data backend -> struktur UI frontend ----------
const PLAN_UI_META = {
  'Paket Bundling A (1 Bulan + 3x PT)': {
    desc: 'Member 1 bulan (gym tiap hari) + PT Private 3x',
    note: 'Durasi 1–1,5 jam per sesi. Janji bebas H-1 di kalender.',
  },
  'Paket Bundling B (1 Bulan + 6x PT)': {
    desc: 'Member 1 bulan (gym tiap hari) + PT Private 6x',
    note: 'Termasuk program latihan personal & panduan diet sehat.',
  },
  'Paket Bundling C (1 Bulan + 9x PT)': {
    featured: true,
    desc: 'Member 1 bulan (gym tiap hari) + Private 9x sesi',
    note: 'Otomatis dapat 9 Token PT untuk memilih jadwal di kalender.',
  },
  'Paket Bundling D (1 Bulan + 12x PT)': {
    desc: 'Member 1 bulan (gym tiap hari) + Private 12x sesi',
    note: 'Pendampingan intensif 3x seminggu dengan konsultasi holistik.',
  },
  'Gym Harian (Mandiri / No PT)': {
    unit: '/ visit (No PT)',
    desc: 'Akses semua alat gym, loker, dan parkir terjaga. Termasuk +1 token membership harian.',
  },
  'Member Bulanan Reguler': {
    unit: '/ bulan',
    desc: 'Bisa gym tiap hari dengan akses penuh area latihan selama 30 hari.',
  },
  'Private PT Satuan (1x)': {
    desc: 'Koreksi teknik latihan dan menu sehat sesuai program.',
  },
  'Program PT 3x': {
    desc: 'Sudah dengan program. Bebas dipakai kapan saja, janji H-1.',
  },
}

export function mapPlanFromApi(p) {
  const meta = PLAN_UI_META[p.name] || {}
  const durationDays = Number(p.duration_days || 0)
  const gymDailyTokens = Number(p.gym_daily_token_amount || 0)
  const ptSessions = Number(p.pt_token_amount || 0)
  const unlimited = durationDays >= 30
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    price: Number(p.price),
    durationDays,
    gymDailyTokens,
    ptSessions,
    unlimited,
    active: Boolean(p.is_active),
    multi: p.category === 'GYM_REGULER' && durationDays > 0,
    featured: Boolean(meta.featured),
    unit: meta.unit || (p.category === 'GYM_REGULER' ? (durationDays > 0 ? '/ bulan' : '/ visit') : ''),
    desc: meta.desc || `${p.category === 'BUNDLING' ? `Membership ${durationDays} hari + ${ptSessions} Token PT` : p.category === 'PT_TOPUP' ? `Top-up ${ptSessions} Token PT` : durationDays > 0 ? `Membership ${durationDays} hari` : `${gymDailyTokens} Token Harian`}`,
    note: meta.note || '',
  }
}

export const toHHMM = (t) => (t ? String(t).slice(0, 5) : '')

export function mapTrainerDetailFromApi(t) {
  return {
    id: t.id,
    name: t.name,
    phone: t.phone,
    specialty: 'Pelatih Wanita',
    active: Boolean(t.is_active),
    slots: (t.schedules || []).map((s) => ({
      id: s.id,
      trainerId: s.trainer_id,
      dayOfWeek: Number(s.day_of_week),
      time: toHHMM(s.start_time),
      end: toHHMM(s.end_time),
      focus: 'Private PT Session',
      active: Boolean(s.is_active),
    })),
  }
}

export function mapBookingFromApi(b) {
  return {
    id: b.id,
    userId: b.user_id,
    memberName: b.user_name || '',
    memberPhone: b.user_phone || '',
    trainerId: b.trainer_id,
    trainer: b.trainer_name || `Trainer #${b.trainer_id}`,
    date: String(b.session_date).slice(0, 10),
    time: toHHMM(b.start_time),
    end: toHHMM(b.end_time),
    tokensUsed: Number(b.tokens_used || 1),
    paidWith: 'Token PT',
    focus: 'Private PT Session',
    status: b.status,
    createdAt: b.created_at,
  }
}

export function mapOrderFromApi(o) {
  const isPending = o.status === 'PENDING'
  if (!isPending) removePendingPaymentLink(o.id)
  const saved = isPending ? getPendingPaymentLink(o.id) : null
  return {
    id: o.id,
    orderId: o.gateway_ref || `ORD-${o.id}`,
    userId: o.user_id,
    memberName: o.user_name || '',
    planId: o.plan_id,
    label: o.plan_name || `Paket #${o.plan_id}`,
    category: o.plan_category || '',
    amount: Number(o.total_amount || 0),
    status: o.payment_status || o.status,
    orderStatus: o.status,
    method: o.payment_method || '-',
    date: o.paid_at || o.created_at,
    createdAt: o.created_at,
    expiredAt: o.expired_at,
    redirectUrl: isPending ? o.midtrans_redirect_url || saved?.redirect_url || null : null,
    snapToken: isPending ? o.midtrans_snap_token || saved?.snap_token || null : null,
  }
}

// ---------- Endpoint groups ----------
export const authApi = {
  register: (payload) => apiRequest('/auth/register', { method: 'POST', body: payload }),
  login: (payload) => apiRequest('/auth/login', { method: 'POST', body: payload }),
  adminLogin: (payload) => apiRequest('/auth/admin/login', { method: 'POST', body: payload }),
  me: (token) => apiRequest('/auth/me', { token }),
}

export const plansApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.category) qs.set('category', params.category)
    if (typeof params.is_active === 'boolean') qs.set('is_active', String(params.is_active))
    const q = qs.toString()
    return apiRequest(`/plans${q ? `?${q}` : ''}`)
  },
  create: (token, body) => apiRequest('/plans', { method: 'POST', token, body }),
  update: (token, id, body) => apiRequest(`/plans/${id}`, { method: 'PATCH', token, body }),
  deactivate: (token, id) => apiRequest(`/plans/${id}`, { method: 'DELETE', token }),
}

export const trainersApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams()
    if (typeof params.is_active === 'boolean') qs.set('is_active', String(params.is_active))
    const q = qs.toString()
    return apiRequest(`/trainers${q ? `?${q}` : ''}`)
  },
  getById: (id) => apiRequest(`/trainers/${id}`),
  available: (date) => apiRequest(`/trainers/available?date=${encodeURIComponent(date)}`),
  create: (token, body) => apiRequest('/trainers', { method: 'POST', token, body }),
  update: (token, id, body) => apiRequest(`/trainers/${id}`, { method: 'PATCH', token, body }),
  deactivate: (token, id) => apiRequest(`/trainers/${id}`, { method: 'DELETE', token }),
  createSchedule: (token, trainerId, body) =>
    apiRequest(`/trainers/${trainerId}/schedules`, { method: 'POST', token, body }),
  updateSchedule: (token, trainerId, scheduleId, body) =>
    apiRequest(`/trainers/${trainerId}/schedules/${scheduleId}`, { method: 'PATCH', token, body }),
  deactivateSchedule: (token, trainerId, scheduleId) =>
    apiRequest(`/trainers/${trainerId}/schedules/${scheduleId}`, { method: 'DELETE', token }),
}

export const ordersApi = {
  create: (token, body) => apiRequest('/orders', { method: 'POST', token, body }),
  list: (token, params = {}) => {
    const qs = new URLSearchParams()
    if (params.status) qs.set('status', params.status)
    const q = qs.toString()
    return apiRequest(`/orders${q ? `?${q}` : ''}`, { token })
  },
  getById: (token, id) => apiRequest(`/orders/${id}`, { token }),
  cancel: (token, id) => apiRequest(`/orders/${id}/cancel`, { method: 'PATCH', token }),
}

export const membershipsApi = {
  me: (token) => apiRequest('/memberships/me', { token }),
  list: (token, params = {}) => {
    const qs = new URLSearchParams()
    if (params.status) qs.set('status', params.status)
    if (params.user_id) qs.set('user_id', String(params.user_id))
    const q = qs.toString()
    return apiRequest(`/memberships${q ? `?${q}` : ''}`, { token })
  },
  updateStatus: (token, id, status) =>
    apiRequest(`/memberships/${id}/status`, { method: 'PATCH', token, body: { status } }),
}

export const tokensApi = {
  me: (token) => apiRequest('/tokens/me', { token }),
  myTransactions: (token) => apiRequest('/tokens/me/transactions', { token }),
  getUserWallet: (token, userId) => apiRequest(`/tokens/users/${userId}`, { token }),
  adjust: (token, body) => apiRequest('/tokens/adjust', { method: 'POST', token, body }),
}

export const gymAccessApi = {
  redeem: (token, access_date) =>
    apiRequest('/gym-access/redeem', { method: 'POST', token, body: { access_date } }),
  me: (token) => apiRequest('/gym-access/me', { token }),
  check: (token, date) => apiRequest(`/gym-access/check?date=${encodeURIComponent(date)}`, { token }),
  cancel: (token, id) => apiRequest(`/gym-access/${id}/cancel`, { method: 'PATCH', token }),
}

export const ptBookingsApi = {
  create: (token, body) => apiRequest('/pt-bookings', { method: 'POST', token, body }),
  me: (token) => apiRequest('/pt-bookings/me', { token }),
  all: (token, params = {}) => {
    const qs = new URLSearchParams()
    if (params.status) qs.set('status', params.status)
    if (params.date) qs.set('date', params.date)
    if (params.trainer_id) qs.set('trainer_id', String(params.trainer_id))
    if (params.user_id) qs.set('user_id', String(params.user_id))
    const q = qs.toString()
    return apiRequest(`/pt-bookings${q ? `?${q}` : ''}`, { token })
  },
  cancel: (token, id) => apiRequest(`/pt-bookings/${id}/cancel`, { method: 'PATCH', token }),
  updateStatus: (token, id, status) =>
    apiRequest(`/pt-bookings/${id}/status`, { method: 'PATCH', token, body: { status } }),
}

export const adminApi = {
  dashboard: (token, month) =>
    apiRequest(`/admin/dashboard${month ? `?month=${encodeURIComponent(month)}` : ''}`, { token }),
  riskMonitor: (token, params = {}) => {
    const qs = new URLSearchParams()
    if (params.risk_level) qs.set('risk_level', params.risk_level)
    if (params.membership_status) qs.set('membership_status', params.membership_status)
    if (params.limit) qs.set('limit', String(params.limit))
    const q = qs.toString()
    return apiRequest(`/admin/risk-monitor${q ? `?${q}` : ''}`, { token })
  },
  users: (token, params = {}) => {
    const qs = new URLSearchParams()
    if (params.role) qs.set('role', params.role)
    if (typeof params.is_active === 'boolean') qs.set('is_active', String(params.is_active))
    if (params.search) qs.set('search', params.search)
    if (params.limit) qs.set('limit', String(params.limit))
    if (params.offset) qs.set('offset', String(params.offset))
    const q = qs.toString()
    return apiRequest(`/admin/users${q ? `?${q}` : ''}`, { token })
  },
  userDetail: (token, id) => apiRequest(`/admin/users/${id}`, { token }),
  updateUserStatus: (token, id, is_active) =>
    apiRequest(`/admin/users/${id}/status`, { method: 'PATCH', token, body: { is_active } }),
  webhookLogs: (token, params = {}) => {
    const qs = new URLSearchParams()
    if (params.limit) qs.set('limit', String(params.limit))
    const q = qs.toString()
    return apiRequest(`/admin/webhook-logs${q ? `?${q}` : ''}`, { token })
  },
}

export const remindersApi = {
  aiHealth: (token) => apiRequest('/reminders/ai-health', { token }),
  logs: (token, params = {}) => {
    const qs = new URLSearchParams()
    if (params.limit) qs.set('limit', String(params.limit))
    const q = qs.toString()
    return apiRequest(`/reminders/logs${q ? `?${q}` : ''}`, { token })
  },
  predictions: (token, params = {}) => {
    const qs = new URLSearchParams()
    if (params.limit) qs.set('limit', String(params.limit))
    const q = qs.toString()
    return apiRequest(`/reminders/predictions${q ? `?${q}` : ''}`, { token })
  },
  runRetention: (token, body = {}) =>
    apiRequest('/reminders/run-retention', { method: 'POST', token, body }),
  runPt: (token, body = {}) =>
    apiRequest('/reminders/run-pt', { method: 'POST', token, body }),
}
