import { Link } from 'react-router-dom'
import { BRAND_NAME, BRAND_TAGLINE } from '../lib/data.js'

export default function Logo({ variant = 'light', subtitle = BRAND_TAGLINE, name = BRAND_NAME, className = '' }) {
  const isDark = variant === 'dark'
  return (
    <Link to="/" className={`group inline-flex items-center gap-3 ${className}`} aria-label={`${name} – beranda`}>
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-pink text-lg font-black text-white shadow-[0_8px_20px_-8px_rgba(238,45,132,.8)] transition duration-300 group-hover:rotate-[-6deg] group-hover:scale-105">
        A
      </span>
      <span className="leading-none">
        <span className={`block text-[14px] font-black tracking-tight ${isDark ? 'text-white' : 'text-maroon-900'}`}>{name}</span>
        <span className={`mt-1 block text-[9px] font-semibold uppercase tracking-[0.14em] ${isDark ? 'text-white/60' : 'text-pink'}`}>{subtitle}</span>
      </span>
    </Link>
  )
}
