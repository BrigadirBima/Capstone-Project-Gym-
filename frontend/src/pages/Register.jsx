import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import AuthLayout from '../components/AuthLayout.jsx'
import { useApp } from '../context/AppContext.jsx'

const emptyForm = { name: '', username: '', phone: '', password: '', confirm: '' }

export default function Register() {
  const { register, toast } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from || '/member'

  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [serverError, setServerError] = useState('')

  const update = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }))
  }

  const validate = () => {
    const e = {}
    if (form.name.trim().length < 3) e.name = 'Nama minimal 3 karakter.'
    if (!/^[a-zA-Z0-9_.]{4,20}$/.test(form.username.trim())) e.username = 'Gunakan 4–20 karakter (huruf, angka, titik, atau garis bawah).'
    if (!/^(\+?62|0)8[0-9]{7,11}$/.test(form.phone.replace(/[\s-]/g, ''))) e.phone = 'Masukkan nomor WhatsApp yang valid.'
    if (form.password.length < 8) e.password = 'Password minimal 8 karakter.'
    if (form.confirm !== form.password) e.confirm = 'Konfirmasi password belum sama.'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const submit = (e) => {
    e.preventDefault()
    setServerError('')
    if (!validate()) return
    setLoading(true)
    setTimeout(() => {
      const res = register(form)
      setLoading(false)
      if (!res.ok) {
        setServerError(res.error)
        return
      }
      toast('Akun berhasil dibuat. Yuk aktifkan membership!', 'success')
      navigate(from === '/register' ? '/#membership' : from, { replace: true })
    }, 800)
  }

  const field = (key, label, props = {}) => (
    <div>
      <label htmlFor={key} className="mb-2 block text-xs font-semibold text-maroon-900/70">{label}</label>
      <input
        id={key}
        className={`input ${errors[key] ? 'border-pink ring-4 ring-pink/10' : ''}`}
        value={form[key]}
        onChange={update(key)}
        {...props}
      />
      {errors[key] && <p className="mt-1.5 text-xs font-medium text-pink-600">{errors[key]}</p>}
    </div>
  )

  return (
    <AuthLayout title="Daftar Member" subtitle="Buat akun untuk booking Personal Trainer dan membeli membership." swap>
      <form onSubmit={submit} noValidate className="space-y-4">
        {field('name', 'Nama lengkap', { placeholder: 'Nama sesuai KTP', autoComplete: 'name' })}
        {field('username', 'Username', { placeholder: 'contoh: aisyah.fit', autoComplete: 'username' })}
        {field('phone', 'Nomor WhatsApp', { placeholder: '08xxxxxxxxxx', inputMode: 'tel', autoComplete: 'tel' })}

        <div>
          <label htmlFor="password" className="mb-2 block text-xs font-semibold text-maroon-900/70">Password</label>
          <div className="relative">
            <input
              id="password"
              type={show ? 'text' : 'password'}
              className={`input pr-12 ${errors.password ? 'border-pink ring-4 ring-pink/10' : ''}`}
              value={form.password}
              onChange={update('password')}
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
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
          {errors.password && <p className="mt-1.5 text-xs font-medium text-pink-600">{errors.password}</p>}
        </div>

        {field('confirm', 'Ulangi password', { type: show ? 'text' : 'password', autoComplete: 'new-password' })}

        {serverError && (
          <p role="alert" className="rounded-xl bg-pink-50 px-4 py-3 text-sm text-pink-600">{serverError}</p>
        )}

        <button type="submit" disabled={loading} className="btn-pink w-full">
          {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Membuat akun…</> : 'Daftar & Lanjut →'}
        </button>
      </form>

      <p className="mt-6 text-sm text-maroon-900/65">
        Sudah punya akun?{' '}
        <Link to="/login" state={{ from }} className="font-semibold text-pink transition hover:text-pink-600">
          Login di sini
        </Link>
      </p>
    </AuthLayout>
  )
}
