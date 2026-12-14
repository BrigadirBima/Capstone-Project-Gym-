// ============================================================
// Konten & konfigurasi Aisyah Gym
// Ubah nomor WhatsApp dan data paket di sini
// ============================================================

import heroGym from '../assets/hero-gym.jpg'
import strengthImg from '../assets/strength.jpg'
import supplementsImg from '../assets/supplements.jpg'
import facilityImg from '../assets/facility.jpg'
import evowheyImg from '../assets/evowhey.png'

// Brand publik (revisi user: Muslimah). Admin tetap memakai nama AISYAH GYM.
export const BRAND_NAME = 'AISYAH GYM MUSLIMAH'
export const BRAND_TAGLINE = 'Eksklusif Wanita • Sehat Holistik'

export const addMinutes = (time, mins) => {
  const [h, m] = time.split(':').map(Number)
  const t = h * 60 + m + mins
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

export const WA_NUMBER = '6281234567890' // ganti dengan nomor WhatsApp admin
export const PT_PRICE = 150000

export const images = { heroGym, strengthImg, supplementsImg, facilityImg, evowheyImg }

export const rupiah = (n) =>
  'Rp' + Number(n).toLocaleString('id-ID').replace(/,/g, '.')

// Samakan format nomor HP ke awalan 62 (tanpa +, spasi, atau strip)
export const normalizePhone = (phone = '') => {
  const digits = String(phone).replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('62')) return digits
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  if (digits.startsWith('8')) return `62${digits}`
  return digits
}
export const isValidPhone = (phone) => /^62[0-9]{8,13}$/.test(normalizePhone(phone))
export const isStrict62Phone = (phone) => /^62[0-9]{8,13}$/.test(String(phone || '').replace(/\D/g, ''))

export const waLink = (message) =>
  `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(message)}`

// ---------- Tanggal ----------
export const toISO = (d) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
export const todayISO = () => toISO(new Date())
export const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number)
  return toISO(new Date(y, m - 1, d + n))
}
export const formatDateLong = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}
export const formatDateShort = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}
// Booking dibuka mulai H-1 (sesi hari ini tidak bisa dibooking)
export const isBookable = (iso) => iso > todayISO()

// ---------- Membership ----------
export const membershipCards = [
  {
    id: 'standar',
    kicker: 'Benefit Membership',
    title: 'Membership Standar',
    subtitle: 'Membership 30 hari',
    popular: true,
    benefits: [
      'Akses area gym',
      'Penggunaan alat latihan',
      'Pemantauan masa aktif',
      'Pengingat perpanjangan',
    ],
    cta: 'Pilih Paket',
  },
  {
    id: 'umi',
    kicker: 'Personal Trainer',
    title: 'Umi Aisyah',
    subtitle: 'Paket PT sesuai kemauan + Membership 30 hari',
    benefits: [
      'Semua fasilitas Membership Standar',
      'Dukungan konsultasi awal',
      'Rekomendasi rutinitas latihan dan pendampingan trainer',
      'Informasi dan edukasi kesehatan dan kebugaran',
      'Jadwal konsultasi',
    ],
    cta: 'Paket Membership dan Pilih Jadwal',
  },
  {
    id: 'hotija-meri',
    kicker: 'Personal Trainer',
    title: 'Kak Hotija - Kak Meri',
    subtitle: 'Paket PT sesuai kemauan + Membership 30 hari',
    benefits: [
      'Semua fasilitas Membership Standar',
      'Dukungan konsultasi awal',
      'Rekomendasi rutinitas latihan dan pendampingan trainer',
      'Informasi dan edukasi kesehatan dan kebugaran',
      'Jadwal konsultasi',
    ],
    cta: 'Paket Membership dan Pilih Jadwal',
  },
]

export const paymentMethods = [
  { id: 'transfer', label: 'Transfer Bank', hint: 'BCA, Mandiri, BRI' },
  { id: 'qris', label: 'QRIS', hint: 'Scan dari semua e-wallet' },
  { id: 'ewallet', label: 'E-Wallet', hint: 'GoPay, OVO, DANA' },
]

// ---------- Kategori & produk ----------
export const categories = [
  {
    id: 'strength',
    tag: 'Strength',
    title: 'Strength Training',
    desc: 'Bangun kekuatan dan tingkatkan kemampuan tubuh secara bertahap.',
    detail: 'Program beban bertahap dengan pendampingan trainer untuk teknik yang benar dan progres yang terukur.',
    image: strengthImg,
  },
  {
    id: 'cardio',
    tag: 'Cardio',
    title: 'Cardio Session',
    desc: 'Latihan untuk mendukung stamina dan kebugaran jantung.',
    detail: 'Sesi kardio dengan intensitas yang bisa kamu atur sendiri, dari pemanasan ringan sampai interval yang menantang.',
    image: heroGym,
  },
  {
    id: 'essentials',
    tag: 'Gym Essentials',
    title: 'Suplemen dan Produk',
    desc: 'Produk yang membantu meningkatkan kebugaran harianmu.',
    detail: 'Suplemen nutrisi dan vitamin pilihan untuk mendukung pemulihan. Konsultasikan dulu dengan trainer sebelum mulai.',
    image: supplementsImg,
  },
]

export const products = [
  {
    id: 'evowhey',
    category: 'Suplemen',
    name: 'Evowhey Chocolate Hazelnut',
    price: 265000,
    badge: 'Terlaris',
    desc: 'Protein whey dengan rasa cokelat hazelnut untuk mendukung pemulihan otot setelah latihan.',
    image: evowheyImg,
    accent: 'bg-pink-100',
  },
  {
    id: 'creatine-pure',
    category: 'Suplemen',
    name: 'Pure Creatine Monohydrate',
    price: 210000,
    badge: 'Favorit Member',
    desc: 'Mendukung tenaga dan performa saat sesi strength training agar progres beban makin stabil.',
    icon: 'Flame',
    accent: 'bg-maroon-900/5',
  },
  {
    id: 'bcaa-berry',
    category: 'Suplemen',
    name: 'BCAA Hydration Berry',
    price: 175000,
    desc: 'Minuman asam amino rasa beri segar untuk menjaga hidrasi dan mengurangi pegal otot.',
    icon: 'CupSoda',
    accent: 'bg-pink-50',
  },
  {
    id: 'collagen-glow',
    category: 'Suplemen',
    name: 'Collagen Peptide Drink',
    price: 230000,
    badge: 'Baru',
    desc: 'Suplemen kolagen praktis untuk menunjang kesehatan sendi, kulit, dan pemulihan aktif.',
    icon: 'Sparkles',
    accent: 'bg-mint-50',
  },
  {
    id: 'vitamin',
    category: 'Vitamin',
    name: 'NatureBell Vitamin D3 + K2',
    price: 165000,
    badge: 'Terlaris',
    desc: 'Vitamin harian untuk dukungan tulang, penyerapan kalsium, dan daya tahan tubuh.',
    icon: 'Pill',
    accent: 'bg-mint-50',
  },
  {
    id: 'multivitamin-active',
    category: 'Vitamin',
    name: 'Active Women Multivitamin',
    price: 145000,
    desc: 'Kombinasi vitamin B-complex, zat besi, dan zinc untuk menjaga energi sepanjang hari.',
    icon: 'HeartPulse',
    accent: 'bg-pink-50',
  },
  {
    id: 'electrolyte-plus',
    category: 'Vitamin',
    name: 'Electrolyte & Magnesium Plus',
    price: 120000,
    badge: 'Favorit Member',
    desc: 'Membantu menggantikan mineral tubuh yang hilang lewat keringat serta mencegah kram otot.',
    icon: 'Droplets',
    accent: 'bg-maroon-900/5',
  },
  {
    id: 'omega-balance',
    category: 'Vitamin',
    name: 'Omega-3 Daily Balance',
    price: 155000,
    desc: 'Mendukung kesehatan jantung, fokus latihan, dan pemulihan ringan pasca sesi cardio.',
    icon: 'ShieldCheck',
    accent: 'bg-pink-100',
  },
  {
    id: 'perlengkapan',
    category: 'Perlengkapan',
    name: 'Workout Essentials Set',
    price: 135000,
    badge: 'Hemat',
    desc: 'Paket perlengkapan gym harian berisi handuk microfiber, strap pergelangan, dan pouch.',
    icon: 'Dumbbell',
    accent: 'bg-maroon-900/5',
  },
  {
    id: 'resistance-band',
    category: 'Perlengkapan',
    name: 'Fabric Resistance Band Set',
    price: 115000,
    badge: 'Terlaris',
    desc: 'Set 3 tingkat resistensi berbahan kain anti-slip untuk pemanasan dan latihan lower body.',
    icon: 'Sparkles',
    accent: 'bg-pink-100',
  },
  {
    id: 'shaker-bottle',
    category: 'Perlengkapan',
    name: 'Aisyah Gym Tumbler & Shaker',
    price: 89000,
    desc: 'Botol minum BPA-free 700 ml dengan bola pengaduk anti-gumpal untuk shake atau air dingin.',
    icon: 'CupSoda',
    accent: 'bg-mint-50',
  },
  {
    id: 'gym-tote',
    category: 'Perlengkapan',
    name: 'Sporty Hijab & Gym Tote',
    price: 179000,
    badge: 'Baru',
    desc: 'Tas gym ringan dengan kompartemen sepatu terpisah dan pouch khusus perlengkapan pribadi.',
    icon: 'ShoppingBag',
    accent: 'bg-pink-50',
  },
]

export const productFilters = ['Semua', 'Suplemen', 'Vitamin', 'Perlengkapan']

export const facilityPoints = [
  'Area strength',
  'Area cardio',
  'Ruang yang luas',
  'Dukungan member',
]
