// Data awal (seed). Dipakai saat pertama kali dibuka di browser.
// Harga & paket mengikuti revisi user (Paket A–D). Admin bisa mengubahnya di Paket Layanan.
import { toISO } from './data.js'

const inDays = (n) => new Date(Date.now() + n * 86400000)
const isoDay = (n) => toISO(inDays(n))
const isoAt = (n) => inDays(n).toISOString()

export const ADMIN_ACCOUNT = { username: 'admin', password: 'admin123', name: 'Umi Aisyah', role: 'ADMIN' }

export const seedPlans = () => [
  { id: 'bundle-a', category: 'BUNDLING', name: 'Paket A', price: 420000, durationDays: 30, ptSessions: 3, gymDailyTokens: 0, unlimited: true, active: true, desc: 'Member 1 bulan (gym tiap hari) + PT Private 3x', note: 'Durasi 1–1,5 jam per sesi. Janji bebas H-1 di kalender.' },
  { id: 'bundle-b', category: 'BUNDLING', name: 'Paket B', price: 690000, durationDays: 30, ptSessions: 6, gymDailyTokens: 0, unlimited: true, active: true, desc: 'Member 1 bulan (gym tiap hari) + PT Private 6x', note: 'Termasuk program latihan personal & panduan diet sehat.' },
  { id: 'bundle-c', category: 'BUNDLING', name: 'Paket C', price: 960000, durationDays: 30, ptSessions: 9, gymDailyTokens: 0, unlimited: true, active: true, featured: true, desc: 'Member 1 bulan (gym tiap hari) + Private 9x sesi', note: 'Otomatis dapat 9 Token PT untuk memilih jadwal di kalender.' },
  { id: 'bundle-d', category: 'BUNDLING', name: 'Paket D', price: 1230000, durationDays: 30, ptSessions: 12, gymDailyTokens: 0, unlimited: true, active: true, desc: 'Member 1 bulan (gym tiap hari) + Private 12x sesi', note: 'Pendampingan intensif 3x seminggu dengan konsultasi holistik.' },
  { id: 'harian', category: 'GYM_REGULER', name: 'Gym Harian (Mandiri)', price: 25000, durationDays: 1, ptSessions: 0, gymDailyTokens: 1, unlimited: false, active: true, unit: '/ visit (No PT)', desc: 'Akses semua alat gym, loker, dan parkir terjaga. Termasuk +1 token membership harian.' },
  { id: 'bulanan', category: 'GYM_REGULER', name: 'Member Gym 1 Bulan', price: 150000, durationDays: 30, ptSessions: 0, gymDailyTokens: 0, unlimited: true, multi: true, active: true, unit: '/ bulan', desc: 'Bisa gym tiap hari. Bisa langsung pilih beberapa bulan sekaligus.' },
  { id: 'pt1', category: 'PT_TOPUP', name: 'Private PT Satuan (1x sesi)', price: 90000, durationDays: 0, ptSessions: 1, gymDailyTokens: 0, active: true, desc: 'Koreksi teknik latihan dan menu sehat sesuai program.' },
  { id: 'pt3', category: 'PT_TOPUP', name: 'Program PT (Private 3x)', price: 270000, durationDays: 0, ptSessions: 3, gymDailyTokens: 0, active: true, desc: 'Sudah dengan program. Bebas dipakai kapan saja, janji H-1.' },
]

// Slot: jam mulai, jam selesai (sesi 90 menit)
export const seedTrainers = () => [
  { id: 'umi', name: 'Umi Aisyah', specialty: 'Pelatih Wanita', active: true, slots: [
    { id: 'u1', time: '07:30', end: '09:00', focus: 'Strength & Muscle Building', active: true },
    { id: 'u2', time: '10:00', end: '11:30', focus: 'Functional Training', active: true },
  ] },
  { id: 'nadia', name: 'Kak Nadia', specialty: 'Pelatih Wanita', active: true, slots: [
    { id: 'n1', time: '13:30', end: '15:00', focus: 'Weight Loss & Conditioning', active: true },
    { id: 'n2', time: '18:00', end: '19:30', focus: 'Mobility & Fitness', active: true },
  ] },
  { id: 'fitri', name: 'Kak Fitri', specialty: 'Pelatih Wanita', active: true, slots: [
    { id: 'f1', time: '16:00', end: '17:30', focus: 'Functional Training', active: true },
    { id: 'f2', time: '19:00', end: '20:30', focus: 'Core & Mobility', active: true },
  ] },
]

export const seedUsers = () => [
  { username: 'demo', password: 'demo1234', name: 'Member Baru', phone: '081200000001', createdAt: isoAt(-30) },
  { username: 'siti.rahma', password: 'member123', name: 'Siti Rahmawati', phone: '0813-5521-9012', createdAt: isoAt(-60) },
  { username: 'nadia.putri', password: 'member123', name: 'Nadia Putri', phone: '0857-3109-4421', createdAt: isoAt(-45) },
  { username: 'ayu.lestari', password: 'member123', name: 'Ayu Lestari', phone: '0821-4098-1123', createdAt: isoAt(-20) },
  { username: 'rina.kartika', password: 'member123', name: 'Rina Kartika', phone: '0812-8874-3310', createdAt: isoAt(-90) },
  { username: 'dewi.anggraini', password: 'member123', name: 'Dewi Anggraini', phone: '0896-7712-6540', createdAt: isoAt(-15) },
]

export const seedRecords = () => ({
  'siti.rahma': {
    membership: { label: 'Paket B', startedAt: isoAt(-23), expiresAt: isoAt(7), unlimited: true },
    ptTokens: 2, dailyTokens: 0, dailyVisits: [],
    bookings: [
      { id: 'bk-1', date: isoDay(-1), time: '07:30', end: '09:00', trainerId: 'umi', trainer: 'Umi Aisyah', focus: 'Strength & Muscle Building', price: 0, paidWith: 'Token PT', status: 'COMPLETED', createdAt: isoAt(-3) },
    ],
    payments: [{ id: 'pay-1', date: isoAt(-2), label: 'Paket B', amount: 690000, method: 'QRIS Instan', status: 'PAID', orderId: 'MID-7KQ2B1' }],
  },
  'nadia.putri': {
    membership: { label: 'Member Gym 1 Bulan', startedAt: isoAt(-27), expiresAt: isoAt(3), unlimited: true },
    ptTokens: 0, dailyTokens: 0, dailyVisits: [],
    bookings: [
      { id: 'bk-2', date: isoDay(1), time: '10:00', end: '11:30', trainerId: 'umi', trainer: 'Umi Aisyah', focus: 'Functional Training', price: 0, paidWith: 'Token PT', status: 'BOOKED', createdAt: isoAt(-1) },
    ],
    payments: [{ id: 'pay-2', date: isoAt(-3), label: 'Member Gym 1 Bulan', amount: 150000, method: 'Transfer Bank', status: 'PAID', orderId: 'MID-9XJ4M2' }],
  },
  'ayu.lestari': {
    membership: { label: 'Paket C', startedAt: isoAt(-20), expiresAt: isoAt(10), unlimited: true },
    ptTokens: 5, dailyTokens: 0, dailyVisits: [],
    bookings: [
      { id: 'bk-3', date: isoDay(1), time: '16:00', end: '17:30', trainerId: 'fitri', trainer: 'Kak Fitri', focus: 'Functional Training', price: 0, paidWith: 'Token PT', status: 'BOOKED', createdAt: isoAt(-1) },
    ],
    payments: [{ id: 'pay-3', date: isoAt(-4), label: 'Paket C', amount: 960000, method: 'E-Wallet', status: 'PAID', orderId: 'MID-3PL8ZQ' }],
  },
  'rina.kartika': {
    membership: { label: 'Member Gym 1 Bulan', startedAt: isoAt(-33), expiresAt: isoAt(-3), unlimited: true },
    ptTokens: 0, dailyTokens: 0, dailyVisits: [],
    bookings: [
      { id: 'bk-4', date: isoDay(-2), time: '16:00', end: '17:30', trainerId: 'fitri', trainer: 'Kak Fitri', focus: 'Functional Training', price: 0, paidWith: 'Token PT', status: 'NO_SHOW', createdAt: isoAt(-4) },
    ],
    payments: [{ id: 'pay-4', date: isoAt(-5), label: 'Member Gym 1 Bulan', amount: 150000, method: 'QRIS Instan', status: 'PAID', orderId: 'MID-6TR1WN' }],
  },
  'dewi.anggraini': {
    membership: { label: 'Paket A', startedAt: isoAt(-10), expiresAt: isoAt(20), unlimited: true },
    ptTokens: 1, dailyTokens: 1, dailyVisits: [],
    bookings: [
      { id: 'bk-5', date: isoDay(2), time: '13:30', end: '15:00', trainerId: 'nadia', trainer: 'Kak Nadia', focus: 'Weight Loss & Conditioning', price: 0, paidWith: 'Token PT', status: 'BOOKED', createdAt: isoAt(-1) },
    ],
    payments: [{ id: 'pay-5', date: isoAt(-6), label: 'Paket A', amount: 420000, method: 'Transfer Bank', status: 'PAID', orderId: 'MID-5DW0AS' }],
  },
})
