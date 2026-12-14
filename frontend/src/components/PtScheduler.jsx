import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, CheckCircle2, Loader2, Clock, AlertTriangle } from 'lucide-react'
import Modal from './Modal.jsx'
import { useApp } from '../context/AppContext.jsx'
import { trainersApi } from '../lib/api.js'
import { addDays, formatDateLong, isBookable, todayISO } from '../lib/data.js'
import { buildDaySlots, buildSlotsFromAvailable, readyCount, monthGrid } from '../lib/schedule.js'

const MAX_DAYS_AHEAD = 30
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const DOW = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

// Kalender bulanan yang bisa digeser. getCell menentukan tampilan tiap tanggal.
function Calendar({ view, onNav, selected, onSelect, getCell, title, legend }) {
  const cells = monthGrid(view.getFullYear(), view.getMonth())
  return (
    <div className="card p-5 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-bold text-maroon-900">{title.main}</p>
          <p className="mt-1 text-xs text-maroon-900/55">{title.sub}</p>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-blush p-1">
          <button onClick={() => onNav(-1)} className="grid h-8 w-8 place-items-center rounded-full hover:bg-white" aria-label="Bulan sebelumnya"><ChevronLeft className="h-4 w-4" /></button>
          <span className="min-w-[110px] text-center text-xs font-semibold">{MONTHS[view.getMonth()]} {view.getFullYear()}</span>
          <button onClick={() => onNav(1)} className="grid h-8 w-8 place-items-center rounded-full hover:bg-white" aria-label="Bulan berikutnya"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-7 gap-1.5 text-center text-[10px] font-semibold uppercase text-maroon-900/45">
        {DOW.map((d) => <div key={d} className="py-1">{d}</div>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1.5">
        {cells.map((c, i) => {
          if (!c) return <div key={`e${i}`} />
          const cell = getCell(c.iso)
          const isSel = selected === c.iso
          return (
            <button
              key={c.iso}
              disabled={cell.disabled}
              onClick={() => onSelect(c.iso)}
              className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border p-1 text-xs transition ${
                isSel ? 'border-pink bg-pink-50 ring-2 ring-pink/30' : cell.disabled ? 'border-transparent bg-maroon-900/[0.03] text-maroon-900/35' : 'border-maroon-900/10 bg-white hover:-translate-y-0.5 hover:border-pink/40'
              }`}
            >
              <span className="font-bold">{c.day}</span>
              {cell.label && (
                <span className={`mt-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${cell.tone === 'ok' ? 'bg-mint-50 text-mint-600' : cell.tone === 'full' ? 'bg-pink-50 text-pink-600' : cell.tone === 'taken' ? 'bg-pink text-white' : 'text-maroon-900/40'}`}>
                  {cell.label}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {legend && <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-maroon-900/55">{legend}</div>}
    </div>
  )
}

export default function PtScheduler({ from = '/#jadwal' }) {
  const { user, record, isMemberActive, bookSession, reserveDaily, toast, trainers, allBookings } = useApp()
  const navigate = useNavigate()
  const today = todayISO()
  const minDate = addDays(today, 1)
  const maxDate = addDays(today, MAX_DAYS_AHEAD)
  const tokens = record.ptTokens || 0
  const dailyTokens = record.dailyTokens || 0
  const unlimited = !!record.membership?.unlimited

  const [ptView, setPtView] = useState(() => new Date(minDate + 'T00:00:00'))
  const [dayView, setDayView] = useState(() => new Date(today + 'T00:00:00'))
  const [ptDate, setPtDate] = useState(minDate)
  const [dailyDate, setDailyDate] = useState(null)
  const [trainerFilter, setTrainerFilter] = useState('Semua')
  const [selectedKey, setSelectedKey] = useState(null)
  const [processing, setProcessing] = useState(false)
  const [success, setSuccess] = useState(null)
  const [dailyBusy, setDailyBusy] = useState(false)
  const [availData, setAvailData] = useState(null)
  const [availReload, setAvailReload] = useState(0)

  useEffect(() => {
    let active = true
    trainersApi
      .available(ptDate)
      .then((res) => { if (active) setAvailData(res) })
      .catch(() => { if (active) setAvailData(null) })
    return () => { active = false }
  }, [ptDate, availReload])

  const daySlots = useMemo(() => {
    if (availData?.date === ptDate) {
      return buildSlotsFromAvailable(availData, ptDate, record.bookings || [])
    }
    return buildDaySlots(trainers, ptDate, allBookings, user?.id)
  }, [availData, trainers, ptDate, allBookings, record.bookings, user])

  const visible = daySlots.filter((s) => trainerFilter === 'Semua' || s.trainer === trainerFilter)
  const selected = daySlots.find((s) => s.key === selectedKey)
  const lockedForDay = daySlots.filter((s) => s.status === 'booked' || s.status === 'mine')
  const takenDays = new Set((record.dailyVisits || []).map((v) => v.date))

  const ptCell = (iso) => {
    if (iso < minDate) return { disabled: true, label: iso === today ? 'Hari ini' : 'Lewat', tone: 'past' }
    if (iso > maxDate) return { disabled: true, label: '', tone: 'none' }
    const n = iso === ptDate && availData?.date === ptDate
      ? daySlots.filter((s) => s.status === 'available').length
      : readyCount(trainers, iso, allBookings)
    return n === 0 ? { disabled: false, label: 'Penuh', tone: 'full' } : { disabled: false, label: `${n} PT Ready`, tone: 'ok' }
  }

  const dayCell = (iso) => {
    if (iso < today) return { disabled: true, label: 'Lewat', tone: 'past' }
    if (takenDays.has(iso)) return { disabled: true, label: 'Terpakai', tone: 'taken' }
    if (isMemberActive && iso <= String(record.membership?.expiresAt || '').slice(0, 10)) {
      return { disabled: true, label: 'Member Aktif', tone: 'ok' }
    }
    if (dailyTokens < 1) return { disabled: true, label: '', tone: 'none' }
    return { disabled: false, label: 'Tersedia', tone: 'ok' }
  }

  const pickPtDate = (iso) => {
    if (!isBookable(iso)) return
    setPtDate(iso)
    setSelectedKey(null)
  }

  const requestBook = async () => {
    if (!user) {
      toast('Login dulu untuk booking sesi PT.', 'warning')
      navigate('/login', { state: { from } })
      return
    }
    if (!isMemberActive && !takenDays.has(ptDate)) {
      toast('Aktifkan membership atau tukarkan token harian untuk tanggal ini dulu.', 'warning')
      navigate('/#membership')
      return
    }
    if (tokens < 1) return toast('Token PT kamu kosong. Beli paket dulu.', 'warning')
    if (!selected || selected.status !== 'available') return toast('Pilih slot yang masih ready dulu.', 'warning')
    setProcessing(true)
    const res = await bookSession({ date: ptDate, time: selected.time, end: selected.end, trainerId: selected.trainerId, trainer: selected.trainer, focus: selected.focus })
    setProcessing(false)
    if (!res.ok) return toast(res.error, 'warning')
    setAvailReload((n) => n + 1)
    setSuccess({ ...selected, date: ptDate })
    setSelectedKey(null)
  }

  const useDaily = async () => {
    if (!user) return navigate('/login', { state: { from } })
    if (!dailyDate) return toast('Pilih tanggal di kalender token harian dulu.', 'warning')
    setDailyBusy(true)
    const res = await reserveDaily(dailyDate)
    setDailyBusy(false)
    if (!res.ok) return toast(res.error, 'warning')
    toast(`Akses harian ${formatDateLong(dailyDate)} sudah dipakai.`, 'success')
    setDailyDate(null)
  }

  const bookLabel = !user ? 'Login untuk booking' : !isMemberActive ? 'Aktifkan membership dulu' : tokens < 1 ? 'Token PT Kosong — Beli Paket Dulu' : 'Konfirmasi Booking'

  return (
    <div className="space-y-6">
      {user && (
      <div className="grid gap-4 lg:grid-cols-2">
        {[
          { label: 'Dompet sesi private', title: 'Saldo Token PT Anda', value: user ? tokens : '—', cta: '+ Beli Token / Paket PT' },
          { label: 'Dompet membership harian', title: 'Saldo Token Membership Harian', value: user ? (unlimited ? 'Unlimited' : dailyTokens) : '—', cta: '+ Beli Token / Membership Harian' },
        ].map((d) => (
          <div key={d.title} className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-maroon-950 via-maroon-900 to-maroon-700 p-6 text-white shadow-[0_30px_60px_-35px_rgba(46,14,34,.9)] md:p-7">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">{d.label}</p>
                <p className="mt-2 text-xl font-black md:text-2xl">{d.title}: <span className="text-pink-300">{d.value}{typeof d.value === 'number' ? ' Token' : ''}</span></p>
              </div>
              <button onClick={() => navigate('/#membership')} className="shrink-0 rounded-full bg-pink px-5 py-3 text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:bg-pink-600">{d.cta}</button>
            </div>
          </div>
        ))}
      </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.05fr]">
        {/* kiri: kalender */}
        <div className="space-y-6">
          <Calendar
            view={ptView}
            onNav={(n) => setPtView((v) => new Date(v.getFullYear(), v.getMonth() + n, 1))}
            selected={ptDate}
            onSelect={pickPtDate}
            getCell={ptCell}
            title={{ main: 'Kalender Pelatih Wanita Ready', sub: `Hari ini: ${formatDateLong(today)} • Booking mulai ${formatDateLong(minDate)} (H-1)` }}
            legend={<><span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-mint-600" /> PT Ready (tersedia)</span><span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-pink" /> Penuh / terbooking</span><span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-maroon-900/20" /> Lewat / minimal H-1</span></>}
          />

          <div className="card p-5 md:p-6">
            <div className="flex items-center justify-between">
              <p className="font-bold">Jadwal Private PT terbooking</p>
              <span className="pill bg-pink-50 text-pink-600">{lockedForDay.length} jadwal</span>
            </div>
            <p className="mt-1 text-xs text-maroon-900/55">Slot yang sudah dibooking otomatis terkunci untuk member lain.</p>
            {lockedForDay.length === 0 ? (
              <div className="mt-5 grid min-h-[90px] place-items-center rounded-2xl bg-blush text-sm text-maroon-900/50">Belum ada jadwal Private PT yang dibooking pada tanggal ini.</div>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead><tr className="border-b border-maroon-900/10 text-[10px] uppercase tracking-wider text-maroon-900/45"><th className="py-2">Jam</th><th className="py-2">Pelatih</th><th className="py-2 text-right">Status</th></tr></thead>
                <tbody>
                  {lockedForDay.map((b) => (
                    <tr key={b.key} className="border-b border-maroon-900/5">
                      <td className="py-2.5 font-semibold">{b.time}{b.end ? `–${b.end}` : ''}</td>
                      <td className="py-2.5">{b.trainer}</td>
                      <td className="py-2.5 text-right"><span className="pill bg-pink-50 text-pink-600">{b.status === 'mine' ? 'Booking kamu' : 'Terkunci'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <Calendar
            view={dayView}
            onNav={(n) => setDayView((v) => new Date(v.getFullYear(), v.getMonth() + n, 1))}
            selected={dailyDate}
            onSelect={(iso) => setDailyDate((d) => (d === iso ? null : iso))}
            getCell={dayCell}
            title={{ main: 'Kalender Pengambilan Token Membership Harian', sub: `Hari ini: ${formatDateLong(today)} • Pilih tanggal akses gym harianmu` }}
          />
        </div>

        {/* kanan: jadwal ready + konfirmasi */}
        <div className="space-y-6">
          <div className="card p-5 md:p-6">
            <p className="font-bold">Jadwal Ready — {formatDateLong(ptDate)}</p>
            <p className="mt-1 text-xs text-maroon-900/55">Tersedia lebih dari 1 pelatih wanita di tanggal ini. Filter pelatih atau pilih langsung jam yang ready.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {['Semua', ...trainers.filter((t) => t.active).map((t) => t.name)].map((t) => (
                <button key={t} onClick={() => setTrainerFilter(t)} className={`rounded-full px-4 py-2 text-xs font-semibold transition ${trainerFilter === t ? 'bg-maroon-800 text-white shadow-md' : 'bg-blush text-maroon-900/70 hover:bg-pink-50 hover:text-pink'}`}>{t}</button>
              ))}
            </div>
            <div className="mt-5 space-y-3">
              {visible.length === 0 && <div className="grid min-h-[80px] place-items-center rounded-2xl bg-blush text-sm text-maroon-900/50">Tidak ada slot untuk pilihan ini.</div>}
              {visible.map((s) => {
                const isSel = selectedKey === s.key
                const clickable = s.status === 'available'
                return (
                  <button
                    key={s.key}
                    disabled={!clickable}
                    onClick={() => setSelectedKey(s.key)}
                    className={`flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition duration-300 ${
                      isSel ? 'border-pink bg-pink-50 shadow-[0_18px_30px_-22px_rgba(238,45,132,.7)]' : clickable ? 'border-maroon-900/10 bg-white hover:-translate-y-0.5 hover:border-pink/40 hover:shadow-md' : 'border-maroon-900/10 bg-maroon-900/[0.03] opacity-80'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`font-bold ${clickable ? 'text-maroon-900' : 'text-maroon-900/40 line-through'}`}>{s.time} – {s.end} WIB <span className="font-normal text-maroon-900/50">(90 Menit)</span></p>
                      <p className="mt-1 text-xs font-semibold text-pink-600">{s.trainer}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-maroon-900/50"><Clock className="h-3 w-3" /> {s.focus}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[11px] font-semibold text-pink-600">1 Token PT</p>
                      {s.status === 'available' && <span className="pill mt-1 bg-mint-50 text-mint-600">Ready</span>}
                      {s.status === 'booked' && <span className="pill mt-1 bg-pink-50 text-pink-600">Sudah Terbooking</span>}
                      {s.status === 'mine' && <span className="pill mt-1 bg-pink-100 text-pink-600">Booking kamu</span>}
                      {s.status === 'off' && <span className="pill mt-1 bg-maroon-900/5 text-maroon-900/50">Tidak tersedia</span>}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {user && (<>
          <div className="card border-pink/20 p-5 md:p-6">
            <p className="font-bold">Konfirmasi Janjian Private PT</p>
            <p className="mt-1 text-xs text-maroon-900/55">Durasi 1 jam – 1 jam 30 menit sesuai program masing-masing member.</p>
            <dl className="mt-5 divide-y divide-maroon-900/10 rounded-2xl border border-maroon-900/10 text-sm">
              <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-maroon-900/55">Tanggal latihan (min. H-1)</dt><dd className="font-semibold">{formatDateLong(ptDate)}</dd></div>
              <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-maroon-900/55">Pelatih wanita</dt><dd className="font-semibold">{selected?.trainer || '—'}</dd></div>
              <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-maroon-900/55">Sesi & jam</dt><dd className={`font-semibold ${selected ? 'text-pink-600' : ''}`}>{selected ? `${selected.time}–${selected.end} WIB` : 'Pilih slot ready dulu'}</dd></div>
              <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-maroon-900/55">Metode booking</dt><dd className="font-semibold text-pink-600">Potong 1 Token PT (Saldo: {tokens})</dd></div>
            </dl>
            {tokens < 1 && (
              <div className="mt-4 rounded-2xl border border-pink/20 bg-pink-50 p-4 text-sm text-maroon-900">
                <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" /> Saldo Token PT kamu kosong (0 token)</p>
                <p className="mt-1 text-xs">Beli Private PT 90k (1 token), Program PT 3x 270k (3 token), atau Paket A–D di halaman Membership.</p>
              </div>
            )}
            <button onClick={requestBook} disabled={processing || tokens < 1 || !selected || (!isMemberActive && !takenDays.has(ptDate))} className="btn-dark mt-5 w-full">
              {processing ? <><Loader2 className="h-4 w-4 animate-spin" /> Memproses…</> : bookLabel}
            </button>
          </div>

          <div className="card p-5 md:p-6">
            <p className="font-bold">Konfirmasi Penggunaan Membership Harian</p>
            <p className="mt-1 text-xs text-maroon-900/55">Durasi bebas di hari sesuai jadwal yang dibooking.</p>
            <dl className="mt-5 divide-y divide-maroon-900/10 rounded-2xl border border-maroon-900/10 text-sm">
              <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-maroon-900/55">Tanggal membership harian</dt><dd className="font-semibold">{dailyDate ? formatDateLong(dailyDate) : '—'}</dd></div>
              <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-maroon-900/55">Metode</dt><dd className="font-semibold text-pink-600">{unlimited ? 'Paket unlimited (tanpa token)' : `Potong 1 Token Harian (Saldo: ${dailyTokens})`}</dd></div>
            </dl>
            <button onClick={useDaily} disabled={dailyBusy || !dailyDate} className="btn-pink mt-5 w-full">
              {dailyBusy ? <><Loader2 className="h-4 w-4 animate-spin" /> Memproses…</> : !user ? 'Login untuk memakai akses harian' : !dailyDate ? (isMemberActive ? 'Membership bulanan aktif (tanpa token)' : 'Pilih tanggal di kalender') : 'Pakai akses harian'}
            </button>
          </div>
          </>)}
        </div>
      </div>

      <Modal open={!!success} onClose={() => setSuccess(null)} title="Booking berhasil">
        {success && (
          <div className="text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-mint-50"><CheckCircle2 className="h-9 w-9 text-mint-600" /></div>
            <p className="mt-5 text-sm text-maroon-900/70">
              Sesi dengan <b className="text-maroon-900">{success.trainer}</b> pada <b className="text-maroon-900">{formatDateLong(success.date)}</b>, pukul <b className="text-maroon-900">{success.time}–{success.end} WIB</b>, sudah tersimpan. 1 Token PT sudah dipotong.
            </p>
            {from !== '/member' ? (
              <button onClick={() => { setSuccess(null); navigate('/member') }} className="btn-dark mt-6 w-full">Lihat di dashboard member</button>
            ) : (
              <button onClick={() => setSuccess(null)} className="btn-dark mt-6 w-full">Oke, mengerti</button>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
