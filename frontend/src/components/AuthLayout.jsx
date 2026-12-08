import Logo from './Logo.jsx'
import { images } from '../lib/data.js'

// Layout split untuk login & daftar, sesuai frame Figma
export default function AuthLayout({ children, title, subtitle, swap }) {
  return (
    <main className="min-h-[calc(100vh-72px)] bg-blush px-4 py-10 md:px-8 md:py-16">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[28px] bg-white shadow-[0_50px_100px_-50px_rgba(46,14,34,.55)] md:grid-cols-2">
        {/* panel gambar */}
        <aside
          className={`relative hidden min-h-[640px] overflow-hidden bg-maroon-900 text-white md:flex md:flex-col md:justify-between md:p-10 ${
            swap ? 'md:order-2' : ''
          }`}
        >
          <img
            src={images.heroGym}
            alt=""
            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 animate-fade-up"
            style={{ animationDuration: '1.6s' }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-maroon-900/70 via-maroon-900/80 to-maroon-950" />
          <div className="relative">
            <Logo variant="dark" subtitle="Member Space" />
          </div>
          <div className="relative">
            <p className="eyebrow !text-pink-300">Member Access</p>
            <h2 className="mt-4 text-5xl font-black leading-[1.05] tracking-tight">
              Train better.
              <br />
              <span className="text-pink-300">Feel stronger.</span>
            </h2>
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-white/70">
              Login untuk booking Personal Trainer, melihat sisa masa aktif membership, dan mengecek riwayat pembayaran.
            </p>
          </div>
          <p className="relative text-[10px] font-semibold uppercase tracking-[0.2em] text-white/50">
            Your fitness journey starts here
          </p>
        </aside>

        {/* form */}
        <section className="flex flex-col justify-center p-7 sm:p-10 md:p-14">
          <div className="mx-auto w-full max-w-sm">
            <p className="eyebrow">Welcome to Aisyah Gym</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-maroon-900 md:text-4xl">{title}</h1>
            <p className="mt-2 text-sm text-maroon-900/55">{subtitle}</p>
            <div className="mt-8">{children}</div>

          </div>
        </section>
      </div>
    </main>
  )
}
