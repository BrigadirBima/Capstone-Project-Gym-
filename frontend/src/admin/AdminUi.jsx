import { useEffect, useState } from 'react'
import { X } from 'lucide-react'

// Komponen bersama admin. Warna mengikuti palet user: maroon, pink, mint, blush.
export const fmtD = (iso) => {
  if (!iso) return '-'
  const d = iso.length <= 10 ? new Date(iso + 'T00:00:00') : new Date(iso)
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
}
export const fmtDT = (iso) => new Date(iso).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

const tones = {
  pink: 'bg-pink-50 text-pink-600',
  mint: 'bg-mint-50 text-mint-600',
  amber: 'bg-maroon-900/10 text-maroon-900',
  red: 'bg-pink text-white',
  blue: 'bg-maroon-700/10 text-maroon-700',
  gray: 'bg-maroon-900/5 text-maroon-900/60',
  dark: 'bg-maroon-800 text-white',
}
export const Badge = ({ tone = 'gray', children }) => <span className={`pill ${tones[tone]}`}>{children}</span>

export const memberTone = { AKTIF: 'mint', AKAN_HABIS: 'amber', KEDALUWARSA: 'red', BELUM: 'gray' }
export const bookingTone = { BOOKED: 'pink', COMPLETED: 'mint', NO_SHOW: 'amber', CANCELLED: 'gray' }
export const riskTone = { TINGGI: 'red', SEDANG: 'amber', RENDAH: 'mint' }
export const payTone = { PAID: 'mint', PENDING: 'amber', FAILED: 'red', EXPIRED: 'amber', CANCELLED: 'gray', REFUNDED: 'blue' }

// Angka yang naik perlahan saat tampil
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('id-ID') }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    let raf
    const start = performance.now()
    const dur = 900
    const tick = (t) => {
      const p = Math.min(1, (t - start) / dur)
      setV(value * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <>{format(v)}</>
}

const barTone = { pink: 'bg-pink', sky: 'bg-maroon-700', amber: 'bg-pink-300', red: 'bg-pink-600', dark: 'bg-maroon-900', mint: 'bg-mint-600' }
export function Stat({ label, value, tone = 'pink', hint, format, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`card relative overflow-hidden p-5 text-left transition duration-300 ${onClick ? 'hover:-translate-y-1 hover:shadow-[0_24px_40px_-28px_rgba(46,14,34,.55)]' : ''}`}
    >
      <span className={`absolute inset-x-0 top-0 h-1 ${barTone[tone]}`} />
      <p className="text-xs font-semibold text-maroon-900/55">{label}</p>
      <p className="mt-2 whitespace-nowrap text-xl font-black text-maroon-900 xl:text-2xl">
        {typeof value === 'number' ? <CountUp value={value} format={format} /> : value}
      </p>
      {hint && <div className="mt-3">{hint}</div>}
    </button>
  )
}

export function PageHead({ code, title, desc, children }) {
  return (
    <div className="animate-fade-up flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-pink">{code}</span>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-maroon-900 md:text-3xl">{title}</h1>
        {desc && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-maroon-900/55">{desc}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}

export function Segmented({ options, value, onChange }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-full bg-white p-1 shadow-sm ring-1 ring-maroon-900/10">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-4 py-2 text-xs font-semibold transition duration-300 ${value === o.value ? 'bg-maroon-800 text-white shadow' : 'text-maroon-900/65 hover:text-pink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition duration-300 ${checked ? 'bg-pink' : 'bg-maroon-900/20'}`}>
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-300 ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  )
}

export const Field = ({ label, children }) => (
  <label className="block">
    <span className="mb-1.5 block text-xs font-semibold text-maroon-900/70">{label}</span>
    {children}
  </label>
)

export const Empty = ({ children }) => <div className="grid min-h-[120px] place-items-center rounded-2xl bg-blush p-6 text-center text-sm text-maroon-900/50">{children}</div>

// Grafik batang SVG sederhana dengan tooltip saat hover
export function BarChart({ data, height = 200, format = (n) => n }) {
  const [hi, setHi] = useState(null)
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div className="flex items-end gap-2" style={{ height }}>
      {data.map((d, i) => (
        <div key={d.key ?? i} className="group relative flex h-full flex-1 flex-col justify-end" onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)}>
          {hi === i && (
            <div className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-maroon-900 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg">
              {d.label}: {format(d.value)}
            </div>
          )}
          <div
            className={`w-full rounded-t-md transition-all duration-700 ${hi === i ? 'bg-pink' : 'bg-maroon-800/85'}`}
            style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 4 : 2 }}
          />
          <span className="mt-2 truncate text-center text-[10px] text-maroon-900/45">{d.short}</span>
        </div>
      ))}
    </div>
  )
}

// Donut interaktif: klik segmen untuk memfilter
export function Donut({ items, onSelect, centerValue, centerLabel }) {
  const [hover, setHover] = useState(null)
  const total = items.reduce((s, i) => s + i.value, 0) || 1
  const r = 52
  const c = 2 * Math.PI * r
  let acc = 0
  return (
    <div className="relative mx-auto h-44 w-44">
      <svg viewBox="0 0 140 140" className="-rotate-90">
        <circle cx="70" cy="70" r={r} fill="none" stroke="#f1e6ec" strokeWidth="16" />
        {items.map((it) => {
          const len = (it.value / total) * c
          const offset = -acc
          acc += len
          return (
            <circle
              key={it.key}
              cx="70" cy="70" r={r} fill="none" stroke={it.color} strokeWidth={hover === it.key ? 20 : 16}
              strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={offset}
              className="cursor-pointer transition-all duration-300"
              onMouseEnter={() => setHover(it.key)} onMouseLeave={() => setHover(null)}
              onClick={() => onSelect?.(it.key)}
            >
              <title>{it.label}: {it.value}</title>
            </circle>
          )
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-2xl font-black text-maroon-900">{hover ? items.find((i) => i.key === hover)?.value : centerValue}</p>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-maroon-900/45">{hover ? items.find((i) => i.key === hover)?.label : centerLabel}</p>
        </div>
      </div>
    </div>
  )
}

// Panel geser dari kanan untuk detail
export function Drawer({ open, onClose, title, children }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])
  return (
    <div className={`fixed inset-0 z-50 ${open ? 'visible' : 'invisible pointer-events-none'}`} aria-hidden={!open}>
      <div onClick={onClose} className={`absolute inset-0 bg-maroon-950/40 transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`} />
      <aside className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-[-30px_0_60px_-30px_rgba(46,14,34,.5)] transition-transform duration-500 ease-out ${open ? 'translate-x-0' : 'translate-x-full'}`}>
        <header className="flex items-center justify-between border-b border-maroon-900/10 px-6 py-5">
          <h3 className="font-bold text-maroon-900">{title}</h3>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-maroon-900/50 hover:bg-maroon-900/5 hover:text-maroon-900" aria-label="Tutup"><X className="h-4 w-4" /></button>
        </header>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </aside>
    </div>
  )
}
