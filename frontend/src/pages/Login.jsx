import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react'
import AuthLayout from '../components/AuthLayout.jsx'
import { useApp } from '../context/AppContext.jsx'
import { isValidPhone } from '../lib/data.js'

export default function Login() {
  const { login, toast } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from || '/member'

  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = (e) => {
    e.preventDefault()
    if (!phone.trim() || !password) {
      setError('Nomor HP dan password wajib diisi.')
      return
    }
    if (!isValidPhone(phone)) {
      setError('Masukkan nomor HP yang valid, contoh: 081234567890.')
      return
    }
    setError('')
    setLoading(true)
    setTimeout(() => {
      const res = login(phone, password)
      setLoading(false)
      if (!res.ok) {
        setError(res.error)
        return
      }
      toast('Berhasil login. Selamat datang kembali!', 'success')
      navigate(from, { replace: true })
    }, 700)
  }

  return (
    <AuthLayout
      title="Login Account"
      subtitle="Login untuk melihat membership dan web."
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <div>
          <label htmlFor="phone" className="mb-2 block text-xs font-semibold text-maroon-900/70">Nomor HP / WhatsApp</label>
          <input
            id="phone"
            type="tel"
            inputMode="tel"
            className="input"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            autoComplete="tel"
            placeholder="08xxxxxxxxxx"
          />
        </div>
        <div>
          <label htmlFor="password" className="mb-2 block text-xs font-semibold text-maroon-900/70">Password</label>
          <div className="relative">
            <input
              id="password"
              type={show ? 'text' : 'password'}
              className="input pr-12"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-maroon-900/45 transition hover:text-pink"
              aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="animate-pop-in flex items-start gap-2 rounded-xl bg-pink-50 px-4 py-3 text-sm text-pink-600">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </div>
        )}

        <button type="submit" disabled={loading} className="btn-pink w-full">
          {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Memeriksa akun…</> : 'Login Account →'}
        </button>
      </form>

      <div className="mt-6 space-y-3 text-sm">
        <p className="text-maroon-900/65">
          Belum punya akun?{' '}
          <Link to="/register" state={{ from }} className="font-semibold text-pink transition hover:text-pink-600">
            Daftar member
          </Link>
        </p>
        <p className="rounded-xl bg-blush px-4 py-3 text-xs text-maroon-900/65">
          Coba akun demo: <b className="text-maroon-900">081200000001</b> / <b className="text-maroon-900">demo1234</b>
        </p>
      </div>
    </AuthLayout>
  )
}
