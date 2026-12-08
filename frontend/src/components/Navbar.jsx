import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Menu, X, User, LogOut, LogIn, UserPlus } from 'lucide-react'
import Logo from './Logo.jsx'
import { useApp } from '../context/AppContext.jsx'

const links = [
  { label: 'Beranda', id: 'top' },
  { label: 'Membership', id: 'membership' },
  { label: 'Jadwal PT', id: 'jadwal' },
  { label: 'Fasilitas', id: 'fasilitas' },
  { label: 'Produk', id: 'produk' },
]

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const profileRef = useRef(null)
  const { user, logout, record, isMemberActive } = useApp()
  const location = useLocation()
  const navigate = useNavigate()

  const [activeId, setActiveId] = useState(user ? 'member' : 'top')
  const hrefFor = (l) => `/#${l.id === 'top' && user ? 'member' : l.id}`

  // sorot menu sesuai section yang sedang terlihat saat digulir
  useEffect(() => {
    if (location.pathname !== '/') return
    const ids = [...(user ? ['member'] : []), ...links.filter((l) => !(user && l.id === 'jadwal')).map((l) => l.id)]
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean)
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActiveId(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [location.pathname, user])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // tutup menu saat pindah halaman
  useEffect(() => {
    setMenuOpen(false)
    setProfileOpen(false)
  }, [location.pathname, location.hash])

  // tutup dropdown profil saat klik di luar
  useEffect(() => {
    const onClick = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const handleLogout = () => {
    logout()
    setProfileOpen(false)
    navigate('/')
  }

  const linkCls = ({ isActive }) =>
    `relative text-sm font-semibold transition-colors after:absolute after:-bottom-1.5 after:left-0 after:h-0.5 after:rounded-full after:bg-pink after:transition-all after:duration-300 hover:text-pink hover:after:w-full ${
      isActive ? 'text-pink after:w-full' : 'text-maroon-900/70 after:w-0'
    }`

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-300 ${
        scrolled ? 'bg-white/90 shadow-[0_8px_30px_-18px_rgba(46,14,34,.35)] backdrop-blur-xl' : 'bg-white'
      }`}
    >
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 md:px-8">
        <Logo />

        <nav className="hidden items-center gap-9 md:flex" aria-label="Navigasi utama">
          {links.filter((l) => !(user && l.id === 'jadwal')).map((l) => {
            const on = location.pathname === '/' && activeId === (l.id === 'top' && user ? 'member' : l.id)
            return (
              <Link
                key={l.label}
                to={hrefFor(l)}
                aria-current={on ? 'true' : undefined}
                className={`relative text-sm font-semibold transition-colors duration-300 after:absolute after:-bottom-1.5 after:left-0 after:h-0.5 after:rounded-full after:bg-pink after:transition-all after:duration-300 hover:text-pink hover:after:w-full ${on ? 'text-pink after:w-full' : 'text-maroon-900/70 after:w-0'}`}
              >
                {l.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-2">
          {user && (
            <div className="hidden items-center gap-2 lg:flex">
              <span className="pill bg-pink-50 text-pink-600 ring-1 ring-pink/20">
                <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-pink" />{record.ptTokens || 0} Token PT
              </span>
              <span className={`pill ring-1 ${isMemberActive ? 'bg-mint-50 text-mint-600 ring-mint-600/20' : 'bg-maroon-900/5 text-maroon-900/60 ring-maroon-900/10'}`}>
                {isMemberActive ? 'Member Aktif' : 'Non-Member'}
              </span>
            </div>
          )}
          <div ref={profileRef} className="relative">
            <button
              onClick={() => setProfileOpen((o) => !o)}
              className="grid h-11 w-11 place-items-center rounded-full border-2 border-maroon-800 bg-white text-maroon-800 transition hover:border-pink hover:text-pink focus:outline-none focus-visible:ring-4 focus-visible:ring-pink/20"
              aria-label="Akun"
              aria-expanded={profileOpen}
            >
              {user ? (
                <span className="text-sm font-black">{user.name.charAt(0).toUpperCase()}</span>
              ) : (
                <User className="h-5 w-5" />
              )}
            </button>

            {profileOpen && (
              <div className="animate-pop-in absolute right-0 top-14 w-64 origin-top-right overflow-hidden rounded-2xl border border-maroon-900/10 bg-white p-2 shadow-[0_24px_50px_-20px_rgba(46,14,34,.4)]">
                {user ? (
                  <>
                    <div className="rounded-xl bg-blush px-4 py-3">
                      <p className="text-xs text-maroon-900/55">Masuk sebagai</p>
                      <p className="text-sm font-bold text-maroon-900">{user.name}</p>
                    </div>
                    <button onClick={handleLogout} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium text-maroon-900 transition hover:bg-pink-50 hover:text-pink">
                      <LogOut className="h-4 w-4" /> Logout
                    </button>
                  </>
                ) : (
                  <>
                    <p className="px-4 pb-2 pt-3 text-xs text-maroon-900/55">Sudah punya akun? Masuk untuk booking PT dan melihat membership.</p>
                    <Link to="/login" className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-maroon-900 transition hover:bg-pink-50 hover:text-pink">
                      <LogIn className="h-4 w-4" /> Login
                    </Link>
                    <Link to="/register" className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-maroon-900 transition hover:bg-pink-50 hover:text-pink">
                      <UserPlus className="h-4 w-4" /> Daftar Member
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="grid h-11 w-11 place-items-center rounded-full text-maroon-900 md:hidden"
            aria-label="Buka menu"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* menu mobile */}
      <div
        className={`overflow-hidden border-t border-maroon-900/10 bg-white transition-[max-height,opacity] duration-500 md:hidden ${
          menuOpen ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'
        }`}
      >
        <nav className="flex flex-col gap-1 px-5 py-4">
          {links.filter((l) => !(user && l.id === 'jadwal')).map((l) => (
            <Link key={l.label} to={hrefFor(l)} className="rounded-xl px-3 py-3 text-sm font-semibold text-maroon-900 transition hover:bg-pink-50 hover:text-pink">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  )
}
