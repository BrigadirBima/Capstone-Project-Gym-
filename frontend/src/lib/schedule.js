// Logika bersama: ketersediaan slot, kalender, status membership, dan skor risiko.
// Dipakai member (booking) dan admin (monitoring) dari sumber data yang sama.

export const STATUS_LABEL = {
  BOOKED: 'Terjadwal',
  COMPLETED: 'Selesai',
  NO_SHOW: 'Tidak hadir',
  CANCELLED: 'Dibatalkan',
}

export function memberState(record) {
  const m = record?.membership
  if (!m) return { key: 'BELUM', label: 'Belum berlangganan', daysLeft: 0 }
  const diff = (new Date(m.expiresAt) - Date.now()) / 86400000
  if (diff <= 0) return { key: 'KEDALUWARSA', label: 'Kedaluwarsa', daysLeft: 0 }
  const daysLeft = Math.ceil(diff)
  if (daysLeft <= 7) return { key: 'AKAN_HABIS', label: 'Akan habis', daysLeft }
  return { key: 'AKTIF', label: 'Aktif', daysLeft }
}

// Skor risiko heuristik (MVP). Bukan model ML.
export function riskOf(record) {
  const st = memberState(record)
  const bookings = record?.bookings || []
  let score = 0
  if (st.key === 'KEDALUWARSA') score += 60
  if (st.key === 'AKAN_HABIS') score += 30
  if (st.key === 'BELUM') score += 20
  score += bookings.filter((b) => b.status === 'NO_SHOW').length * 15
  if (!bookings.length) score += 10
  score = Math.min(100, score)
  const level = score >= 70 ? 'TINGGI' : score >= 40 ? 'SEDANG' : 'RENDAH'
  return { score, level }
}

export const isoDayOfWeek = (dateISO) => {
  const d = new Date(`${dateISO}T00:00:00Z`).getUTCDay()
  return d === 0 ? 7 : d // 1 = Senin .. 7 = Minggu
}

const toHHMM = (t) => (t ? String(t).slice(0, 5) : '')

// Slot untuk satu tanggal dari master trainers + schedules. Status: available | booked | mine | off
export function buildDaySlots(trainers, dateISO, allBookings = [], meUserId = null) {
  const dow = isoDayOfWeek(dateISO)
  const out = []
  trainers.forEach((t) =>
    (t.slots || []).forEach((s) => {
      if (s.dayOfWeek != null && Number(s.dayOfWeek) !== dow) return
      const active = t.active && s.active
      const bk = allBookings.find(
        (b) =>
          b.date === dateISO &&
          b.trainerId === t.id &&
          b.status !== 'CANCELLED' &&
          (b.time === s.time || (b.end && b.time < s.end && b.end > s.time)),
      )
      let status = 'available'
      if (!active) status = 'off'
      else if (bk) status = meUserId && bk.userId === meUserId ? 'mine' : 'booked'
      out.push({
        key: `${dateISO}-${t.id}-${s.id}`,
        trainerId: t.id,
        trainer: t.name,
        slotId: s.id,
        time: s.time,
        end: s.end,
        focus: s.focus || 'Private PT Session',
        status,
        booking: bk || null,
      })
    }),
  )
  return out.sort((a, b) => a.time.localeCompare(b.time))
}

// Slot langsung dari endpoint publik GET /trainers/available?date=YYYY-MM-DD
export function buildSlotsFromAvailable(availData, dateISO, myBookings = []) {
  if (!availData?.trainers) return []
  const out = []
  availData.trainers.forEach((t) => {
    const booked = t.booked_slots || []
    ;(t.schedules || []).forEach((s) => {
      const start = toHHMM(s.start_time)
      const end = toHHMM(s.end_time)
      const isMine = myBookings.some(
        (b) =>
          b.date === dateISO &&
          b.trainerId === t.trainer_id &&
          b.status === 'BOOKED' &&
          b.time < end &&
          b.end > start,
      )
      const isBooked = booked.some((b) => toHHMM(b.start_time) < end && toHHMM(b.end_time) > start)
      const status = isMine ? 'mine' : isBooked ? 'booked' : 'available'
      out.push({
        key: `${dateISO}-${t.trainer_id}-${s.schedule_id}`,
        trainerId: t.trainer_id,
        trainer: t.trainer_name,
        slotId: s.schedule_id,
        time: start,
        end,
        focus: 'Private PT Session',
        status,
      })
    })
  })
  return out.sort((a, b) => a.time.localeCompare(b.time))
}

// Jumlah slot yang masih bisa dibooking pada satu tanggal ("PT Ready")
export const readyCount = (trainers, dateISO, allBookings) =>
  buildDaySlots(trainers, dateISO, allBookings, null).filter((s) => s.status === 'available').length

// Grid kalender bulan (minggu mulai Minggu, sesuai desain)
export function monthGrid(year, monthIdx) {
  const first = new Date(year, monthIdx, 1)
  const days = new Date(year, monthIdx + 1, 0).getDate()
  const cells = []
  for (let i = 0; i < first.getDay(); i++) cells.push(null)
  for (let d = 1; d <= days; d++) {
    const iso = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    cells.push({ iso, day: d })
  }
  return cells
}
