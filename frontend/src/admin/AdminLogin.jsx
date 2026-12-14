import { useState } from 'react'
import { Link, useLocation, useNavigate, Navigate } from 'react-router-dom'
import { Loader2, AlertCircle, Eye, EyeOff, ArrowLeft } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { images, isStrict62Phone } from '../lib/data.js'

// Layout split yang sama dengan halaman login member
export default function AdminLogin() {
  const { admin, adminLogin, toast } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from || '/admin'
  const [id, setId] = useState('')
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  if (admin) return <Navigate to="/admin" replace />

  const submit = async (e) => {
    e.preventDefault()
    const cleaned = id.replace(/\D/g, '')
    if (!cleaned || !pw) return setError('Nomor HP dan password admin wajib diisi.')
    if (!isStrict62Phone(cleaned)) return setError('Nomor HP admin wajib menggunakan format 62 (contoh: 628000009001).')
    setError('')
    setLoading(true)
    const res = await adminLogin(cleaned, pw)
    setLoading(false)
    if (!res.ok) return setError(res.error)
    toast('Login admin berhasil.', 'success')
    navigate(from, { replace: true })
  }

  return (
    <main className="min-h-screen bg-blush px-4 py-10 md:px-8 md:py-16">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[28px] bg-white shadow-[0_50px_100px_-50px_rgba(46,14,34,.55)] md:grid-cols-2">
        <aside className="relative hidden min-h-[600px] overflow-hidden bg-maroon-900 text-white md:flex md:flex-col md:justify-between md:p-10">
          <img src={images.heroGym} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-b from-maroon-900/70 via-maroon-900/80 to-maroon-950" />
          <div className="relative flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-pink text-lg font-black">A</span>
            <div>
              <p className="text-[14px] font-black">AISYAH GYM</p>
              <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-pink-300">Admin space</p>
            </div>
          </div>
          <div className="relative">
            <p className="eyebrow !text-pink-300">Operasional gym</p>
            <h2 className="mt-4 text-5xl font-black leading-[1.05] tracking-tight">
              Kelola dengan
              <br />
              <span className="text-pink-300">lebih cepat.</span>
            </h2>
            <ul className="mt-8 space-y-3 text-sm text-white/70">
              <li>Member, token, dan paket dalam satu layar</li>
              <li>Perubahan langsung terlihat di sisi member</li>
              <li>Setiap penyesuaian token tercatat</li>
            </ul>
          </div>
          <p className="relative text-[10px] font-semibold uppercase tracking-[0.2em] text-white/50">Akses khusus role ADMIN</p>
        </aside>

        <section className="flex flex-col justify-center p-7 sm:p-10 md:p-14">
          <div className="mx-auto w-full max-w-sm">
            <p className="eyebrow">Masuk admin</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-maroon-900 md:text-4xl">Login Admin</h1>
            <p className="mt-2 text-sm text-maroon-900/55">Gunakan akun admin untuk mengakses dashboard operasional.</p>
            <form onSubmit={submit} noValidate className="mt-8 space-y-5">
              <div>
                <label htmlFor="aid" className="mb-2 block text-xs font-semibold text-maroon-900/70">Nomor HP Admin (format 62)</label>
                <input id="aid" type="tel" inputMode="tel" className="input" value={id} onChange={(e) => setId(e.target.value.replace(/\D/g, ''))} placeholder="628xxxxxxxxxx" autoComplete="tel" />
              </div>
              <div>
                <label htmlFor="apw" className="mb-2 block text-xs font-semibold text-maroon-900/70">Kata sandi</label>
                <div className="relative">
                  <input id="apw" type={show ? 'text' : 'password'} className="input pr-12" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
                  <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-maroon-900/45 hover:text-pink" aria-label="Tampilkan password">
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-xl bg-pink-50 px-4 py-3 text-sm text-pink-600">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </div>
              )}
              <button type="submit" disabled={loading} className="btn-pink w-full">
                {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Memeriksa akun…</> : 'Masuk ke admin space'}
              </button>
            </form>
            <Link to="/" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-maroon-700 transition hover:text-pink"><ArrowLeft className="h-4 w-4" /> Kembali ke website</Link>
          </div>
        </section>
      </div>
    </main>
  )
}
