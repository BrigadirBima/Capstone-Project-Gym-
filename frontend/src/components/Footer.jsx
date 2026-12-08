import { Link } from 'react-router-dom'
import Logo from './Logo.jsx'

const cols = [
  {
    title: 'Explore',
    items: [
      { label: 'Membership', to: '/#membership' },
      { label: 'Personal Trainer', to: '/#jadwal' },
      { label: 'Fasilitas', to: '/#fasilitas' },
      { label: 'Produk Kebugaran', to: '/#produk' },
    ],
  },
  {
    title: 'Member',
    items: [
      { label: 'Akun Member', to: '/member' },
      { label: 'Riwayat Pembayaran', to: '/member' },
      { label: 'Paket Membership', to: '/#membership' },
    ],
  },
  {
    title: 'Bisnis',
    items: [
      { label: 'Hubungi Aisyah Gym', to: '/#produk' },
      { label: 'Daftar Member', to: '/register' },
      { label: 'Kembali ke atas', to: '/#top' },
    ],
  },
]

export default function Footer() {
  return (
    <footer className="bg-maroon-900 text-white">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:px-8">
        <div>
          <Logo variant="dark" />
          <p className="mt-6 max-w-xs text-sm leading-relaxed text-white/65">
            Tempat untuk memulai kebiasaan sehat, membangun kekuatan, dan bertumbuh bersama komunitas yang positif.
          </p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <h4 className="text-xs font-bold uppercase tracking-[0.16em] text-white">{c.title}</h4>
            <ul className="mt-5 space-y-3">
              {c.items.map((i) => (
                <li key={i.label}>
                  <Link to={i.to} className="text-sm text-white/65 transition hover:text-pink-300 hover:translate-x-1 inline-block">
                    {i.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto flex max-w-7xl flex-col gap-3 border-t border-white/10 px-5 py-6 text-xs text-white/50 md:flex-row md:items-center md:justify-between md:px-8">
        <p>© {new Date().getFullYear()} Aisyah Gym. All rights reserved.</p>
        <p>Fitness • Community • Progress</p>
      </div>
    </footer>
  )
}
