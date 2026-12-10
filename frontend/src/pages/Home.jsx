import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CupSoda,
  Droplets,
  Dumbbell,
  Flame,
  Handshake,
  HeartPulse,
  MessageCircle,
  Pill,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react'
import Reveal from '../components/Reveal.jsx'
import MemberDashboard from './MemberDashboard.jsx'
import { useApp } from '../context/AppContext.jsx'
import MembershipSection from './MembershipPage.jsx'
import JadwalSection from './JadwalPage.jsx'
import PtScheduler from '../components/PtScheduler.jsx'
import {
  categories,
  facilityPoints,
  images,
  membershipCards,
  products,
  productFilters,
  rupiah,
  waLink,
} from '../lib/data.js'

const featureStrip = [
  { icon: Dumbbell, title: 'Peralatan Latihan', desc: 'Untuk berbagai target fitness' },
  { icon: Zap, title: 'Program Fleksibel', desc: 'Pilih paket sesuai kebutuhanmu' },
  { icon: Handshake, title: 'Member Support', desc: 'Admin siap membantumu' },
  { icon: TrendingUp, title: 'Progress Lebih Terarah', desc: 'Mulai dari langkah kecil' },
]

// ---------- HERO ----------
function Hero() {
  return (
    <section id="top" className="relative isolate overflow-hidden bg-maroon-900 text-white">
      <img src={images.heroGym} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover animate-fade-up" style={{ animationDuration: '2s' }} />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-maroon-950 via-maroon-900/85 to-maroon-900/40" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-maroon-950/80 via-transparent to-transparent" />
      <div className="pattern-grid-light absolute inset-0 -z-10 opacity-60" />

      <div className="mx-auto flex min-h-[calc(100vh-72px)] max-w-7xl flex-col justify-center px-5 py-24 md:px-8">
        <div className="animate-fade-up max-w-4xl" style={{ animationDelay: '0.05s' }}>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.16em] backdrop-blur">
            <span className="h-2 w-2 animate-pulse rounded-full bg-pink-400" />
            Your fitness journey starts here
          </span>

          <h1 className="mt-7 whitespace-nowrap text-[44px] font-black uppercase leading-[0.92] tracking-tight min-[400px]:text-[56px] sm:text-7xl lg:text-[96px]">
            <span className="block animate-fade-up" style={{ animationDelay: '0.15s' }}>Level up</span>
            <span className="block animate-fade-up" style={{ animationDelay: '0.3s' }}>
              your <span className="text-pink-400">fitness.</span>
            </span>
          </h1>

          <p className="mt-8 max-w-xl animate-fade-up text-base leading-relaxed text-white/75 md:text-lg" style={{ animationDelay: '0.45s' }}>
            Bangun versi terbaik dirimu bersama Aisyah Gym. Nikmati ruang latihan yang nyaman, pilihan membership dan personal trainer yang fleksibel, dan dukungan untuk setiap target kebugaranmu.
          </p>

          <div className="mt-10 flex animate-fade-up flex-wrap items-center gap-4" style={{ animationDelay: '0.6s' }}>
            <a href="#jadwal" className="btn-pink">
              Pilih Jadwal Personal Trainer <ArrowUpRight className="h-4 w-4" />
            </a>
            <a href="#produk" className="btn-ghost">Jelajahi Produk</a>
          </div>
          <p className="mt-6 animate-fade-up text-xs text-white/50" style={{ animationDelay: '0.7s' }}>
            Mulai perjalanan sehatmu bersama Aisyah Gym.
          </p>
        </div>

        <div className="mt-16 flex animate-fade-up items-end justify-between gap-6" style={{ animationDelay: '0.8s' }}>
          <div className="hidden lg:block" />
          <div className="group w-full max-w-[240px] rounded-2xl border border-white/10 bg-maroon-800/80 p-6 backdrop-blur transition duration-500 hover:-translate-y-1 hover:border-pink/50">
            <p className="text-4xl font-black text-pink-400">30 HARI</p>
            <p className="mt-2 text-xs text-white/60">Durasi membership standar</p>
          </div>
        </div>
      </div>
    </section>
  )
}

function FeatureStrip() {
  return (
    <section className="pattern-plus relative border-b border-maroon-900/10 bg-pink-50">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-5 py-8 sm:grid-cols-2 md:px-8 lg:grid-cols-4">
        {featureStrip.map((f, i) => (
          <Reveal key={f.title} delay={i * 90}>
            <div className="group flex items-start gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-pink shadow-sm transition duration-300 group-hover:-translate-y-0.5 group-hover:bg-pink group-hover:text-white">
                <f.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-maroon-900">{f.title}</p>
                <p className="mt-0.5 text-xs text-maroon-900/55">{f.desc}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

// ---------- KATEGORI LATIHAN ----------
function Categories() {
  const [active, setActive] = useState(categories[0].id)
  const current = categories.find((c) => c.id === active)

  return (
    <section className="pattern-diagonal-light relative bg-maroon-900 py-24 text-white">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <Reveal>
          <p className="eyebrow !text-pink-300">Move your way</p>
          <h2 className="mt-3 text-3xl font-black tracking-tight md:text-5xl">
            Temukan gaya latihan dan produk pendukung kebugaranmu
          </h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/60">
            Setiap orang punya tujuan yang berbeda. Pilih aktivitas dan suplemen yang paling cocok untuk memulai perjalananmu.
          </p>
        </Reveal>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {categories.map((c, i) => {
            const isActive = c.id === active
            return (
              <Reveal key={c.id} delay={i * 100}>
                <button
                  onClick={() => setActive(c.id)}
                  aria-pressed={isActive}
                  className={`group relative block h-[340px] w-full overflow-hidden rounded-3xl text-left transition duration-500 ${
                    isActive ? 'ring-2 ring-pink ring-offset-4 ring-offset-maroon-900' : 'ring-0 hover:-translate-y-1'
                  }`}
                >
                  <img
                    src={c.image}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover transition duration-[900ms] group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-maroon-950 via-maroon-900/55 to-maroon-900/10 transition duration-500 group-hover:via-maroon-900/40" />
                  <div className="absolute inset-x-0 bottom-0 p-7">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-pink-300">{c.tag}</p>
                    <h3 className="mt-2 text-2xl font-bold">{c.title}</h3>
                    <p className="mt-2 max-h-0 overflow-hidden text-sm text-white/80 opacity-0 transition-all duration-500 group-hover:max-h-20 group-hover:opacity-100">
                      {c.desc}
                    </p>
                  </div>
                </button>
              </Reveal>
            )
          })}
        </div>

        <div key={current.id} className="animate-fade-up mt-6 flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/5 p-6 md:flex-row md:items-center md:justify-between">
          <p className="max-w-2xl text-sm leading-relaxed text-white/75">
            <b className="text-white">{current.title}. </b>
            {current.detail}
          </p>
          <a href={current.id === 'essentials' ? '#produk' : '#jadwal'} className="btn-pink shrink-0">{current.id === 'essentials' ? 'Lihat katalog produk' : 'Lihat jadwal PT'} <ArrowUpRight className="h-4 w-4" /></a>
        </div>
      </div>
    </section>
  )
}

// ---------- FASILITAS ----------
function Facility() {
  return (
    <section id="fasilitas" className="pattern-dots scroll-mt-24 bg-white py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-16 px-5 md:px-8 lg:grid-cols-2">
        <Reveal>
          <div className="group relative overflow-hidden rounded-3xl">
            <img
              src={images.facilityImg}
              alt="Area latihan Aisyah Gym"
              className="aspect-[4/3] w-full object-cover grayscale transition duration-[900ms] group-hover:scale-105 group-hover:grayscale-0"
            />
            <div className="absolute bottom-5 left-5 rounded-2xl bg-white/95 px-5 py-3 shadow-lg backdrop-blur transition duration-500 group-hover:-translate-y-1">
              <p className="text-xs font-semibold text-maroon-900/55">Area</p>
              <p className="text-sm font-bold text-maroon-900">Strength & Cardio</p>
            </div>
          </div>
        </Reveal>

        <Reveal delay={120}>
          <p className="eyebrow">Train in comfort</p>
          <h2 className="mt-3 text-3xl font-black leading-tight tracking-tight text-maroon-900 md:text-5xl">
            Ruang latihan yang mendukung targetmu.
          </h2>
          <p className="mt-6 text-sm leading-relaxed text-maroon-900/60 md:text-base">
            Temukan area latihan yang tertata, pilihan peralatan untuk berbagai kebutuhan, serta suasana yang mendorongmu untuk konsisten. Aisyah Gym siap membantu sebelum kamu memulai.
          </p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {facilityPoints.map((p) => (
              <li key={p} className="flex items-center gap-3 text-sm font-semibold text-maroon-900">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-pink-50 text-pink">
                  <Check className="h-3.5 w-3.5" />
                </span>
                {p}
              </li>
            ))}
          </ul>
          <a
            href={waLink('Halo Aisyah Gym, saya mau tanya tentang fasilitas dan membership.')}
            target="_blank"
            rel="noreferrer"
            className="btn-dark mt-10"
          >
            Hubungi Aisyah Gym <ArrowUpRight className="h-4 w-4" />
          </a>
        </Reveal>
      </div>
    </section>
  )
}

// ---------- PRODUK ----------
const productIconMap = {
  Pill,
  Dumbbell,
  Flame,
  CupSoda,
  Sparkles,
  HeartPulse,
  Droplets,
  ShieldCheck,
  ShoppingBag,
}

function ProductIcon({ name }) {
  const Icon = productIconMap[name] || Dumbbell
  return <Icon className="h-14 w-14 text-maroon-800/80 transition duration-500 group-hover:scale-110 group-hover:-rotate-6" strokeWidth={1.4} />
}

function useVisibleCards() {
  const getCount = () => {
    if (typeof window === 'undefined') return 3
    if (window.matchMedia('(min-width: 1024px)').matches) return 3
    if (window.matchMedia('(min-width: 640px)').matches) return 2
    return 1
  }

  const [count, setCount] = useState(getCount)

  useEffect(() => {
    const mqLg = window.matchMedia('(min-width: 1024px)')
    const mqSm = window.matchMedia('(min-width: 640px)')
    const update = () => setCount(getCount())
    mqLg.addEventListener('change', update)
    mqSm.addEventListener('change', update)
    return () => {
      mqLg.removeEventListener('change', update)
      mqSm.removeEventListener('change', update)
    }
  }, [])

  return count
}

function Products() {
  const [filter, setFilter] = useState('Semua')
  const [index, setIndex] = useState(0)
  const touchStartX = useRef(null)
  const visibleCount = useVisibleCards()

  const list = products.filter((p) => filter === 'Semua' || p.category === filter)
  const maxIndex = Math.max(0, list.length - visibleCount)
  const clampedIndex = Math.min(index, maxIndex)

  const handleFilterChange = (nextFilter) => {
    setFilter(nextFilter)
    setIndex(0)
  }

  const prev = () => {
    if (maxIndex === 0) return
    setIndex((i) => (i <= 0 ? maxIndex : i - 1))
  }

  const next = () => {
    if (maxIndex === 0) return
    setIndex((i) => (i >= maxIndex ? 0 : i + 1))
  }

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0]?.clientX ?? null
  }

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current
    const delta = touchStartX.current - endX
    touchStartX.current = null
    if (Math.abs(delta) < 40) return
    if (delta > 0) next()
    else prev()
  }

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      prev()
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      next()
    }
  }

  const rangeStart = list.length === 0 ? 0 : clampedIndex + 1
  const rangeEnd = Math.min(list.length, clampedIndex + visibleCount)

  return (
    <section id="produk" className="pattern-dots scroll-mt-24 bg-mint-50 py-24">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <Reveal>
            <p className="eyebrow">Gym essentials</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight text-maroon-900 md:text-5xl">Lengkapi kebutuhan latihanmu.</h2>
            <p className="mt-4 text-sm text-maroon-900/55">
              Lihat pilihan produk yang tersedia. Untuk informasi stok dan pembelian, hubungi admin melalui WhatsApp.
            </p>
          </Reveal>
          <Reveal delay={120}>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap gap-2">
                {productFilters.map((f) => (
                  <button
                    key={f}
                    onClick={() => handleFilterChange(f)}
                    className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                      filter === f ? 'bg-maroon-800 text-white shadow-md' : 'bg-white text-maroon-900/70 hover:text-pink'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={prev}
                  disabled={maxIndex === 0}
                  aria-label="Produk sebelumnya"
                  className="grid h-10 w-10 place-items-center rounded-full border border-maroon-900/15 bg-white text-maroon-900 shadow-sm transition hover:border-pink hover:bg-pink hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-maroon-900/15 disabled:hover:bg-white disabled:hover:text-maroon-900"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={next}
                  disabled={maxIndex === 0}
                  aria-label="Produk berikutnya"
                  className="grid h-10 w-10 place-items-center rounded-full border border-maroon-900/15 bg-white text-maroon-900 shadow-sm transition hover:border-pink hover:bg-pink hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-maroon-900/15 disabled:hover:bg-white disabled:hover:text-maroon-900"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </Reveal>
        </div>

        <Reveal className="mt-12">
          <div
            role="region"
            aria-roledescription="carousel"
            aria-label="Katalog produk Aisyah Gym"
            tabIndex={0}
            onKeyDown={handleKeyDown}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="-my-4 overflow-hidden px-0 py-4 outline-none focus-visible:ring-2 focus-visible:ring-pink/50"
          >
            <div
              className="-mx-3 flex transition-transform duration-500 ease-out"
              style={{ transform: `translateX(-${(clampedIndex * 100) / visibleCount}%)` }}
            >
              {list.map((p) => (
                <div key={p.id} className="w-full shrink-0 px-3 sm:w-1/2 lg:w-1/3">
                  <article className="group flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-[0_20px_40px_-32px_rgba(46,14,34,.5)] transition duration-500 hover:-translate-y-2 hover:shadow-[0_34px_60px_-32px_rgba(46,14,34,.55)]">
                    <div className={`relative grid h-60 place-items-center overflow-hidden ${p.accent}`}>
                      {p.badge && (
                        <span className="absolute left-4 top-4 z-10 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-maroon-900 shadow-sm backdrop-blur">
                          {p.badge}
                        </span>
                      )}
                      {p.image ? (
                        <img src={p.image} alt={p.name} className="h-full w-full object-contain p-6 transition duration-700 group-hover:scale-105" />
                      ) : (
                        <>
                          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/50" />
                          <div className="absolute -bottom-12 -left-8 h-32 w-32 rounded-full bg-white/40" />
                          <ProductIcon name={p.icon} />
                        </>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-pink">{p.category}</p>
                        {p.price && <p className="text-sm font-extrabold text-maroon-900">{rupiah(p.price)}</p>}
                      </div>
                      <h3 className="mt-2 text-lg font-bold text-maroon-900">{p.name}</h3>
                      <p className="mt-2 flex-1 text-sm leading-relaxed text-maroon-900/55">{p.desc}</p>
                      <a
                        href={waLink(`Halo Aisyah Gym, saya mau tanya ketersediaan ${p.name}.`)}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-maroon-800 px-5 py-3 text-sm font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:bg-pink"
                      >
                        <MessageCircle className="h-4 w-4" /> Beli via WhatsApp
                      </a>
                    </div>
                  </article>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-col items-center justify-between gap-4 sm:flex-row">
            <p className="text-xs font-medium text-maroon-900/55">
              Menampilkan {rangeStart}–{rangeEnd} dari {list.length} produk
            </p>
            {maxIndex > 0 && (
              <div className="flex items-center gap-2" aria-label="Navigasi halaman katalog">
                {Array.from({ length: maxIndex + 1 }, (_, i) => {
                  const active = i === clampedIndex
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setIndex(i)}
                      aria-label={`Lihat slide ${i + 1}`}
                      aria-current={active ? 'true' : undefined}
                      className={`h-2.5 rounded-full transition-all duration-300 ${
                        active ? 'w-7 bg-pink' : 'w-2.5 bg-maroon-900/20 hover:bg-maroon-900/40'
                      }`}
                    />
                  )
                })}
              </div>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  )
}

// ---------- CTA ----------
function CtaBanner() {
  return (
    <section className="pattern-diagonal-light relative overflow-hidden bg-pink py-20 text-white">
      <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full border border-white/20" />
      <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full border border-white/20" />
      <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-5 md:flex-row md:items-center md:px-8">
        <Reveal>
          <h2 className="text-4xl font-black tracking-tight md:text-6xl">Ready to get stronger?</h2>
          <p className="mt-3 text-sm text-white/85">Ambil langkah pertamamu. Tim Aisyah Gym siap membantu.</p>
        </Reveal>
        <Reveal delay={150}>
          <Link to="/register" className="inline-flex items-center gap-2 rounded-full bg-maroon-900 px-8 py-4 text-sm font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:bg-maroon-950">
            Gabung Sekarang <ArrowUpRight className="h-4 w-4" />
          </Link>
        </Reveal>
      </div>
    </section>
  )
}

export default function Home() {
  const { user } = useApp()
  return (
    <>
      {user && <MemberDashboard />}
      {!user && <Hero />}
      <FeatureStrip />
      <MembershipSection />
      <Categories />
      {!user && <JadwalSection />}
      <Facility />
      <Products />
      <CtaBanner />
    </>
  )
}
