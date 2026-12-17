import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Search, Download, Pencil, Plus, Check, Loader2, ExternalLink, RefreshCw, SlidersHorizontal } from 'lucide-react'
import Modal from '../components/Modal.jsx'
import { useApp } from '../context/AppContext.jsx'
import { getAdminToken, tokensApi } from '../lib/api.js'
import { rupiah, todayISO, addDays } from '../lib/data.js'
import { memberState, riskOf, STATUS_LABEL } from '../lib/schedule.js'
import { Badge, Stat, PageHead, Segmented, Toggle, Field, Empty, Drawer, BarChart, Donut, fmtD, fmtDT, memberTone, bookingTone, riskTone, payTone } from './AdminUi.jsx'

const EMPTY_REC = { membership: null, ptTokens: 0, bookings: [], payments: [] }

// baris member gabungan (user + record + status + risiko)
function useMemberRows() {
  const { db } = useApp()
  return useMemo(
    () =>
      db.users.map((u) => {
        const rec = { ...EMPTY_REC, ...(db.records[u.username] || {}) }
        return { u, rec, st: memberState(rec), risk: rec.risk || riskOf(rec) }
      }),
    [db],
  )
}

const allPayments = (db) => db.orders || []

const monthOf = (iso) => iso.slice(0, 7)

// =============== DASHBOARD ===============
export function DashboardPage() {
  const { db, allBookings, markReminder, toast, admin } = useApp()
  const rows = useMemberRows()
  const navigate = useNavigate()
  const today = todayISO()
  const payments = allPayments(db)
  const paid = payments.filter((p) => p.status === 'PAID')
  const revenue = paid.filter((p) => monthOf(p.date) === monthOf(new Date().toISOString())).reduce((s, p) => s + p.amount, 0)
  const cnt = (k) => rows.filter((r) => r.st.key === k).length
  const aktif = cnt('AKTIF') + cnt('AKAN_HABIS')
  const akanHabis = cnt('AKAN_HABIS')
  const expired = cnt('KEDALUWARSA')
  const sessionsToday = allBookings.filter((b) => b.date === today).sort((a, b) => a.time.localeCompare(b.time))
  const priority = rows.filter((r) => r.st.key === 'AKAN_HABIS' || r.st.key === 'KEDALUWARSA').sort((a, b) => a.st.daysLeft - b.st.daysLeft)
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const iso = addDays(today, i - 13)
    return { key: iso, short: iso.slice(8), label: fmtD(iso), value: paid.filter((p) => p.date.slice(0, 10) === iso).reduce((s, p) => s + p.amount, 0) }
  })
  const periodTotal = last14.reduce((s, d) => s + d.value, 0)
  const donut = [
    { key: 'AKTIF', label: 'Aktif', value: cnt('AKTIF'), color: '#EE2D84' },
    { key: 'AKAN_HABIS', label: 'Akan habis', value: akanHabis, color: '#FF8CC0' },
    { key: 'KEDALUWARSA', label: 'Kedaluwarsa', value: expired, color: '#2E0E22' },
    { key: 'BELUM', label: 'Belum langganan', value: cnt('BELUM'), color: '#D9C6CF' },
  ]
  const activity = [
    ...payments.slice(0, 6).map((p) => ({ at: p.date, text: `${p.memberName} membeli ${p.label}`, amount: p.amount })),
    ...db.adjustments.slice(0, 4).map((a) => ({ at: a.at, text: `${a.by} ${a.delta > 0 ? 'menambah' : 'mengurangi'} ${Math.abs(a.delta)} token ${a.username}`, amount: null })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6)
  const hour = new Date().getHours()
  const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam'

  return (
    <div className="space-y-8">
      <PageHead code="Dashboard" title={`${greet}, ${admin.name.split(' ')[0]}`} desc={`${fmtD(today)} • ${aktif} member aktif dan ${sessionsToday.length} sesi PT hari ini.`}>
        <Link to="/admin/bookings" className="rounded-full border border-maroon-900/15 bg-white px-4 py-2.5 text-xs font-semibold transition hover:border-pink hover:text-pink">Booking hari ini</Link>
        <Link to="/admin/reminders" className="btn-pink !py-2.5 !text-xs">Kirim pengingat</Link>
      </PageHead>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Stat label="Member aktif" value={aktif} tone="pink" hint={<Badge tone="mint">Termasuk yang akan habis</Badge>} onClick={() => navigate('/admin/members?status=AKTIF')} />
        <Stat label="Sesi PT hari ini" value={sessionsToday.length} tone="dark" hint={<Badge tone="blue">{today}</Badge>} onClick={() => navigate('/admin/bookings')} />
        <Stat label="Akan habis (≤ 7 hari)" value={akanHabis} tone="amber" hint={<Badge tone="amber">Perlu WA H-7 s.d. H-1</Badge>} onClick={() => navigate('/admin/members?status=AKAN_HABIS')} />
        <Stat label="Sudah kedaluwarsa" value={expired} tone="red" hint={<Badge tone="red">Status kedaluwarsa</Badge>} onClick={() => navigate('/admin/members?status=KEDALUWARSA')} />
        <Stat label="Pendapatan bulan ini" value={revenue} format={(n) => rupiah(Math.round(n))} tone="mint" hint={<Badge tone="mint">Status lunas</Badge>} onClick={() => navigate('/admin/payments')} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card p-6 xl:col-span-2">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-bold">Pendapatan 14 hari terakhir</p>
              <p className="text-xs text-maroon-900/55">Arahkan kursor ke batang untuk melihat nilai harian.</p>
            </div>
            <p className="text-right"><span className="block text-xs text-maroon-900/50">Total periode</span><span className="text-lg font-black">{rupiah(periodTotal)}</span></p>
          </div>
          <div className="mt-8">
            <BarChart data={last14} height={210} format={(n) => rupiah(n)} />
          </div>
        </div>

        <div className="card p-6">
          <p className="font-bold">Status membership</p>
          <p className="text-xs text-maroon-900/55">Klik segmen atau legenda untuk memfilter member.</p>
          <div className="mt-6">
            <Donut items={donut} centerValue={rows.length} centerLabel="Member" onSelect={(k) => navigate(`/admin/members?status=${k}`)} />
          </div>
          <ul className="mt-6 space-y-2">
            {donut.map((d) => (
              <li key={d.key}>
                <button onClick={() => navigate(`/admin/members?status=${d.key}`)} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition hover:bg-blush">
                  <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />{d.label}</span>
                  <span className="font-bold">{d.value}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card overflow-hidden xl:col-span-2">
          <div className="border-b border-maroon-900/10 p-5">
            <h2 className="font-bold">Prioritas tindak lanjut</h2>
            <p className="text-xs text-maroon-900/55">Member yang akan habis (≤ 7 hari) dan yang sudah kedaluwarsa.</p>
          </div>
          {priority.length === 0 ? (
            <div className="p-5"><Empty>Tidak ada member yang perlu ditindaklanjuti.</Empty></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="border-b border-maroon-900/10 text-[11px] uppercase tracking-wider text-maroon-900/50">
                    <th className="px-5 py-3 font-semibold">Member</th>
                    <th className="px-3 py-3 font-semibold">Paket</th>
                    <th className="px-3 py-3 font-semibold">Berakhir</th>
                    <th className="px-3 py-3 font-semibold">Risiko</th>
                    <th className="px-3 py-3 font-semibold">WA</th>
                    <th className="px-5 py-3 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {priority.map((r) => {
                    const wa = db.reminders[r.u.username]?.status || 'SCHEDULED'
                    return (
                      <tr key={r.u.username} className="border-b border-maroon-900/5 transition hover:bg-blush/70">
                        <td className="px-5 py-4"><p className="font-semibold">{r.u.name}</p><p className="text-xs text-maroon-900/50">{r.u.phone}</p></td>
                        <td className="px-3 py-4 text-maroon-900/75">{r.rec.membership?.label}</td>
                        <td className="px-3 py-4 font-semibold">{fmtD(r.rec.membership?.expiresAt)}<p className="text-[11px] font-normal text-maroon-900/50">{r.st.key === 'KEDALUWARSA' ? 'Sudah lewat' : `${r.st.daysLeft} hari lagi`}</p></td>
                        <td className="px-3 py-4"><Badge tone={riskTone[r.risk.level]}>{r.risk.level} {r.risk.score}%</Badge></td>
                        <td className="px-3 py-4"><Badge tone={wa === 'SENT' ? 'mint' : wa === 'FAILED' ? 'red' : 'blue'}>{wa}</Badge></td>
                        <td className="px-5 py-4 text-right">
                          {wa !== 'SENT' ? (
                            <button onClick={() => { markReminder(r.u.username, 'SENT'); toast(`Pengingat dikirim ke ${r.u.name} (simulasi).`, 'success') }} className="whitespace-nowrap rounded-full bg-pink px-4 py-2 text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:bg-pink-600">Kirim WA</button>
                          ) : <span className="text-xs text-maroon-900/40">Terkirim</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h2 className="font-bold">Sesi private PT hari ini</h2>
            <p className="text-xs text-maroon-900/55">{sessionsToday.length} sesi terjadwal</p>
            <div className="relative mt-5 space-y-4 border-l-2 border-pink/20 pl-5">
              {sessionsToday.length === 0 && <Empty>Belum ada sesi hari ini.</Empty>}
              {sessionsToday.map((b) => (
                <div key={b.id} className="relative">
                  <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-pink" />
                  <p className="text-xs font-bold text-pink">{b.time}–{b.end}</p>
                  <p className="text-sm font-semibold">{b.memberName}</p>
                  <p className="text-xs text-maroon-900/50">{b.trainer} • <Badge tone={bookingTone[b.status]}>{STATUS_LABEL[b.status]}</Badge></p>
                </div>
              ))}
            </div>
          </div>
          <div className="card p-5">
            <h2 className="font-bold">Aktivitas terbaru</h2>
            <ul className="mt-4 divide-y divide-maroon-900/10">
              {activity.length === 0 && <li className="py-4 text-sm text-maroon-900/50">Belum ada aktivitas.</li>}
              {activity.map((a, i) => (
                <li key={i} className="flex items-start justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm text-maroon-900/85">{a.text}</p>
                    <p className="text-[11px] text-maroon-900/45">{fmtDT(a.at)}</p>
                  </div>
                  {a.amount != null && <span className="shrink-0 text-xs font-bold">{rupiah(a.amount)}</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}

// =============== MEMBER & TOKEN ===============
export function MembersPage() {
  const { adjustToken, toggleUserStatus, toast, allBookings, db } = useApp()
  const rows = useMemberRows()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || '')
  const [filter, setFilter] = useState(params.get('status') || 'SEMUA')
  const [sort, setSort] = useState({ key: 'name', dir: 1 })
  const [selected, setSelected] = useState(null)
  const [open, setOpen] = useState(false)
  const [delta, setDelta] = useState(1)
  const [tokenType, setTokenType] = useState('PT_SESSION')
  const [selAdjust, setSelAdjust] = useState([])
  const [busyAdj, setBusyAdj] = useState(false)

  useEffect(() => {
    if (!open || !selected) {
      setSelAdjust([])
      return
    }
    const token = getAdminToken()
    if (!token) return
    tokensApi
      .getUserWallet(token, selected)
      .then((res) => {
        const txs = (res?.transactions || []).slice(0, 6).map((t) => ({
          id: t.id,
          delta: t.change_amount,
          reason: t.reason,
          by: t.reference_type || 'SYSTEM',
          at: t.created_at,
        }))
        setSelAdjust(txs)
      })
      .catch(() => setSelAdjust([]))
  }, [open, selected, db.users])

  const changeFilter = (v) => {
    setFilter(v)
    setParams(v === 'SEMUA' ? {} : { status: v }, { replace: true })
  }
  const sortVal = (r) => ({ name: r.u.name, days: r.st.daysLeft, tokens: r.rec.ptTokens, risk: r.risk.score })[sort.key]
  const toggleSort = (key) => setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: 1 }))

  const list = rows
    .filter((r) => (filter === 'SEMUA' || r.st.key === filter) && `${r.u.name} ${r.u.phone} ${r.u.username}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => {
      const va = sortVal(a), vb = sortVal(b)
      return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir
    })
  const sel = rows.find((r) => r.u.username === selected)
  const selBookings = allBookings.filter((b) => String(b.userId) === String(selected)).slice(0, 6)

  const openRow = (u) => { setSelected(u); setOpen(true) }
  const apply = async () => {
    if (!delta || !sel) return
    setBusyAdj(true)
    const res = await adjustToken(sel.u.id, delta, tokenType)
    setBusyAdj(false)
    if (res?.ok) {
      toast(`Token ${tokenType === 'GYM_DAILY' ? 'Harian' : 'PT'} ${sel.u.name} ${delta > 0 ? 'ditambah' : 'dikurangi'} ${Math.abs(delta)}.`, 'success')
      setDelta(1)
    }
  }
  const Th = ({ k, children, className = '' }) => (
    <th className={`px-3 py-3 font-semibold ${className}`}>
      <button onClick={() => toggleSort(k)} className="inline-flex items-center gap-1 transition hover:text-pink">
        {children}{sort.key === k && <span className="text-pink">{sort.dir > 0 ? '↑' : '↓'}</span>}
      </button>
    </th>
  )

  return (
    <div className="space-y-6">
      <PageHead code="Member & Token" title="Data member & saldo token" desc="Cari, urutkan, lalu klik member untuk melihat detail, riwayat booking, dan menyesuaikan token dengan jejak audit." />

      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="relative w-full xl:max-w-sm">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-maroon-900/40" />
          <input className="input pl-11" placeholder="Cari nama atau nomor HP" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Segmented
          value={filter}
          onChange={changeFilter}
          options={[
            { value: 'SEMUA', label: `Semua (${rows.length})` },
            { value: 'AKTIF', label: 'Aktif' },
            { value: 'AKAN_HABIS', label: 'Akan habis' },
            { value: 'KEDALUWARSA', label: 'Kedaluwarsa' },
            { value: 'BELUM', label: 'Belum langganan' },
          ]}
        />
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead>
            <tr className="border-b border-maroon-900/10 text-[11px] uppercase tracking-wider text-maroon-900/50">
              <Th k="name" className="px-5">Member</Th>
              <th className="px-3 py-3 font-semibold">Paket</th>
              <Th k="days">Sisa masa aktif</Th>
              <Th k="tokens">Token PT</Th>
              <Th k="risk">Risiko</Th>
              <th className="px-5 py-3 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.u.username} onClick={() => openRow(r.u.username)} className="group cursor-pointer border-b border-maroon-900/5 transition hover:bg-pink-50/60">
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-maroon-900/5 text-xs font-black text-maroon-800 transition group-hover:bg-pink group-hover:text-white">{r.u.name.slice(0, 1)}</span>
                    <div><p className="font-semibold">{r.u.name}</p><p className="text-xs text-maroon-900/50">{r.u.phone}</p></div>
                  </div>
                </td>
                <td className="px-3 py-4 text-maroon-900/75">{r.rec.membership?.label || '—'}</td>
                <td className="px-3 py-4">{r.st.key === 'BELUM' ? '—' : r.st.key === 'KEDALUWARSA' ? 'Lewat' : `${r.st.daysLeft} hari`}</td>
                <td className="px-3 py-4 font-bold">{r.rec.ptTokens}</td>
                <td className="px-3 py-4"><Badge tone={riskTone[r.risk.level]}>{r.risk.level} {r.risk.score}%</Badge></td>
                <td className="px-5 py-4"><Badge tone={memberTone[r.st.key]}>{r.st.label}</Badge></td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={6} className="p-6"><Empty>Member tidak ditemukan.</Empty></td></tr>}
          </tbody>
        </table>
      </div>

      <Drawer open={open} onClose={() => setOpen(false)} title={sel ? sel.u.name : 'Detail member'}>
        {sel && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-maroon-900/50">{sel.u.phone}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge tone={memberTone[sel.st.key]}>{sel.st.label}</Badge>
                  <Badge tone={riskTone[sel.risk.level]}>Risiko {sel.risk.level}</Badge>
                  <Badge tone={sel.u.isActive ? 'mint' : 'red'}>{sel.u.isActive ? 'Akun Aktif' : 'Nonaktif'}</Badge>
                </div>
              </div>
              <Toggle
                checked={sel.u.isActive}
                onChange={async (next) => {
                  const r = await toggleUserStatus(sel.u.id, next)
                  if (r?.ok) toast(`Akun ${sel.u.name} ${next ? 'diaktifkan' : 'dinonaktifkan'}.`, 'success')
                }}
                label={`Aktifkan akun ${sel.u.name}`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-blush p-4"><p className="text-xs text-maroon-900/55">Saldo token PT</p><p className="mt-1 text-2xl font-black">{sel.rec.ptTokens}</p></div>
              <div className="rounded-2xl bg-blush p-4"><p className="text-xs text-maroon-900/55">Token harian</p><p className="mt-1 text-2xl font-black">{sel.rec.membership?.unlimited ? '∞' : sel.rec.dailyTokens || 0}</p></div>
              <div className="col-span-2 rounded-2xl bg-blush p-4"><p className="text-xs text-maroon-900/55">Paket & masa aktif</p><p className="mt-1 text-sm font-bold">{sel.rec.membership?.label || 'Belum berlangganan'} • berakhir {fmtD(sel.rec.membership?.expiresAt)}</p></div>
            </div>

            <div className="space-y-3 rounded-2xl border border-maroon-900/10 p-4">
              <p className="text-sm font-semibold">Penyesuaian saldo token</p>
              <select className="input" value={tokenType} onChange={(e) => setTokenType(e.target.value)}>
                <option value="PT_SESSION">Token Private PT (PT_SESSION)</option>
                <option value="GYM_DAILY">Token Gym Harian (GYM_DAILY)</option>
              </select>
              <div className="flex items-center gap-2">
                <button onClick={() => setDelta((d) => d - 1)} className="grid h-10 w-10 place-items-center rounded-full border border-maroon-900/15 font-bold transition hover:border-pink hover:text-pink">−</button>
                <input type="number" value={delta} onChange={(e) => setDelta(Number(e.target.value) || 0)} className="input text-center font-bold" />
                <button onClick={() => setDelta((d) => d + 1)} className="grid h-10 w-10 place-items-center rounded-full border border-maroon-900/15 font-bold transition hover:border-pink hover:text-pink">+</button>
              </div>
              <button onClick={apply} disabled={!delta || busyAdj} className="btn-dark w-full">{busyAdj ? 'Menyimpan…' : 'Simpan penyesuaian'}</button>
            </div>

            <div>
              <p className="mb-3 text-sm font-semibold">Riwayat booking</p>
              {selBookings.length === 0 ? <p className="text-xs text-maroon-900/50">Belum ada booking.</p> : (
                <ul className="space-y-2">
                  {selBookings.map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-2 rounded-xl bg-blush px-3 py-2 text-xs">
                      <span>{fmtD(b.date)} • {b.time} • {b.trainer}</span>
                      <Badge tone={bookingTone[b.status]}>{STATUS_LABEL[b.status]}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <p className="mb-3 text-sm font-semibold">Jejak audit token</p>
              {selAdjust.length === 0 ? <p className="text-xs text-maroon-900/50">Belum ada penyesuaian.</p> : (
                <ul className="space-y-2 text-xs">
                  {selAdjust.map((a) => (
                    <li key={a.id} className="rounded-xl border border-maroon-900/10 p-3">
                      <b className={a.delta > 0 ? 'text-mint-600' : 'text-pink-600'}>{a.delta > 0 ? '+' : ''}{a.delta} token</b> • {a.reason}
                      <p className="text-maroon-900/50">{a.by} • {fmtDT(a.at)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  )
}

// =============== PAKET LAYANAN ===============
const catTabs = [
  { value: 'BUNDLING', label: 'Paket Bundling' },
  { value: 'GYM_REGULER', label: 'Gym Reguler' },
  { value: 'PT_TOPUP', label: 'Topup Token PT' },
]

const blankPlan = (category) => ({ id: `plan-${Date.now().toString(36)}`, category, name: '', price: 0, durationDays: category === 'PT_TOPUP' ? 0 : 30, gymDailyTokens: 0, ptSessions: 0, active: true, desc: '', note: '', unit: category === 'GYM_REGULER' ? '/ bulan' : undefined })

export function PlansPage() {
  const { plans, savePlan, togglePlan, toast } = useApp()
  const [cat, setCat] = useState('BUNDLING')
  const [draft, setDraft] = useState(null)
  const [isNew, setIsNew] = useState(false)
  const list = plans.filter((p) => p.category === cat)

  const openEdit = (p) => { setDraft({ ...p }); setIsNew(false) }
  const openNew = () => { setDraft(blankPlan(cat)); setIsNew(true) }
  const save = async (e) => {
    e.preventDefault()
    if (!draft.name.trim() || Number(draft.price) <= 0) return toast('Nama dan harga paket wajib diisi.', 'warning')
    const res = await savePlan({ ...draft, price: Number(draft.price), durationDays: Number(draft.durationDays), ptSessions: Number(draft.ptSessions), gymDailyTokens: Number(draft.gymDailyTokens) }, isNew)
    if (!res?.ok) return
    toast(isNew ? 'Paket baru ditambahkan.' : 'Perubahan paket disimpan.', 'success')
    setDraft(null)
  }
  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }))

  return (
    <div className="space-y-6">
      <PageHead code="UC-ADM-03 · Paket Layanan" title={`Kelola Paket Layanan (3 Kategori)`} desc="Atur paket membership, akses gym, dan top-up PT. Paket yang nonaktif tidak tampil di aplikasi member.">
        <button onClick={openNew} className="btn-pink !py-2.5"><Plus className="h-4 w-4" /> Tambah Paket Baru</button>
      </PageHead>

      <Segmented value={cat} onChange={(v) => { setCat(v); setDraft(null) }} options={catTabs} />

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {list.map((p) => (
          <div key={p.id} className={`card flex flex-col p-6 transition ${p.featured ? 'ring-2 ring-pink' : ''} ${!p.active ? 'opacity-60' : ''}`}>
            <div className="flex items-start justify-between gap-3">
              <Badge tone={p.category === 'PT_TOPUP' ? 'blue' : p.category === 'GYM_REGULER' ? 'gray' : 'pink'}>{p.category}</Badge>
              <Toggle checked={p.active} onChange={() => togglePlan(p)} label={`Tampilkan ${p.name}`} />
            </div>
            <p className="mt-4 text-lg font-bold">{p.name}</p>
            <p className="mt-1 text-2xl font-black">{rupiah(p.price)} {p.unit && <span className="text-xs font-semibold text-maroon-900/50">{p.unit}</span>}</p>
            <dl className="mt-5 space-y-2 text-sm">
              {p.durationDays > 0 && <div className="flex justify-between"><dt className="text-maroon-900/55">Durasi masa aktif</dt><dd className="font-semibold">{p.durationDays} hari</dd></div>}
              {p.gymDailyTokens > 0 && <div className="flex justify-between"><dt className="text-maroon-900/55">Kuota akses gym</dt><dd className="font-semibold">{p.gymDailyTokens} token harian</dd></div>}
              {p.unlimited && <div className="flex justify-between"><dt className="text-maroon-900/55">Kuota akses gym</dt><dd className="font-semibold">Unlimited bulanan</dd></div>}
              {p.ptSessions > 0 && <div className="flex justify-between"><dt className="text-maroon-900/55">Sesi private PT</dt><dd className="font-semibold">{p.ptSessions} sesi</dd></div>}
            </dl>
            <button onClick={() => openEdit(p)} className="mt-auto inline-flex items-center justify-center gap-2 rounded-full border border-maroon-900/15 px-4 py-2.5 text-sm font-semibold transition hover:border-pink hover:text-pink"><Pencil className="h-4 w-4" /> Edit paket</button>
          </div>
        ))}
        {list.length === 0 && <div className="md:col-span-2 xl:col-span-3"><Empty>Belum ada paket di kategori ini.</Empty></div>}
      </div>

      {draft && (
        <form onSubmit={save} className="card animate-fade-up space-y-6 p-6 md:p-8">
          <div>
            <p className="font-bold">{isNew ? 'Paket baru' : `Form editor paket`} <span className="font-mono text-xs text-maroon-900/50">({draft.id})</span></p>
            <p className="text-xs text-maroon-900/55">Perubahan langsung terlihat di halaman paket membership member.</p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            <Field label="Nama paket"><input className="input" value={draft.name} onChange={set('name')} placeholder="Contoh: Paket Bundling D" /></Field>
            <Field label="Harga (IDR)"><input className="input" type="number" min="0" value={draft.price} onChange={set('price')} /></Field>
            <Field label="Durasi masa aktif (hari)"><input className="input" type="number" min="0" value={draft.durationDays} onChange={set('durationDays')} /></Field>
            <Field label="Sesi private PT (token PT)"><input className="input" type="number" min="0" value={draft.ptSessions} onChange={set('ptSessions')} /></Field>
            <Field label="Token gym harian"><input className="input" type="number" min="0" value={draft.gymDailyTokens} onChange={set('gymDailyTokens')} /></Field>
            <Field label="Kategori"><select className="input" value={draft.category} onChange={set('category')}>{catTabs.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></Field>
          </div>
          <Field label="Deskripsi singkat"><input className="input" value={draft.desc} onChange={set('desc')} /></Field>
          <div className="flex flex-col-reverse gap-3 md:flex-row md:items-center md:justify-between">
            <button type="button" onClick={() => setDraft(null)} className="rounded-full px-5 py-2.5 text-sm font-semibold text-maroon-900/65 hover:bg-maroon-900/5">Batal</button>
            <button type="submit" className="btn-pink">Simpan perubahan paket</button>
          </div>
        </form>
      )}
    </div>
  )
}

// =============== TRAINER & JADWAL ===============
const DAY_NAMES = { 1: 'Senin', 2: 'Selasa', 3: 'Rabu', 4: 'Kamis', 5: 'Jumat', 6: 'Sabtu', 7: 'Minggu' }

export function TrainersPage() {
  const { trainers, createTrainer, setTrainerActive, setSlotActive, addSlot, toast } = useApp()
  const [selId, setSelId] = useState(trainers[0]?.id)
  const [dayOfWeek, setDayOfWeek] = useState(1)
  const [time, setTime] = useState('10:00')
  const [showNew, setShowNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [busyTrainer, setBusyTrainer] = useState(false)
  const t = trainers.find((x) => x.id === selId) || trainers[0]

  const add = async (e) => {
    e.preventDefault()
    const res = await addSlot(t.id, dayOfWeek, time)
    if (res?.ok) toast('Slot baru ditambahkan.', 'success')
  }

  const submitTrainer = async (e) => {
    e.preventDefault()
    if (newName.trim().length < 2 || newPhone.replace(/\D/g, '').length < 10) {
      return toast('Isi nama trainer dan nomor HP valid (min. 10 digit).', 'warning')
    }
    setBusyTrainer(true)
    const res = await createTrainer({ name: newName, phone: newPhone })
    setBusyTrainer(false)
    if (res?.ok) {
      toast('Trainer baru berhasil ditambahkan.', 'success')
      setNewName('')
      setNewPhone('')
      setShowNew(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHead code="UC-ADM-05 · Trainer & Jadwal" title="Kelola Trainers & Jadwal Ketersediaan" desc="Aktifkan trainer dan atur slot mingguan. Slot yang dinonaktifkan langsung hilang dari jadwal member.">
        <button onClick={() => setShowNew((s) => !s)} className="btn-pink !py-2.5"><Plus className="h-4 w-4" /> Tambah Trainer</button>
      </PageHead>

      {showNew && (
        <form onSubmit={submitTrainer} className="card animate-fade-up grid gap-4 p-6 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <Field label="Nama trainer"><input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Contoh: Kak Sari" /></Field>
          <Field label="Nomor HP / WhatsApp"><input className="input" type="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="628xxxxxxxxxx" /></Field>
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowNew(false)} className="rounded-full px-4 py-2.5 text-sm font-semibold text-maroon-900/60 hover:bg-maroon-900/5">Batal</button>
            <button type="submit" disabled={busyTrainer} className="btn-dark">{busyTrainer ? 'Menyimpan…' : 'Simpan Trainer'}</button>
          </div>
        </form>
      )}
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-3">
          <p className="text-sm font-semibold">Daftar personal trainer</p>
          {trainers.map((tr) => (
            <button key={tr.id} onClick={() => setSelId(tr.id)} className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition ${t?.id === tr.id ? 'border-pink bg-pink-50' : 'border-maroon-900/10 bg-white hover:border-maroon-900/25'}`}>
              <span>
                <span className="block font-semibold">{tr.name}</span>
                <span className="text-xs text-maroon-900/55">{tr.specialty} • {tr.slots.length} slot</span>
              </span>
              <span onClick={(e) => e.stopPropagation()}><Toggle checked={tr.active} onChange={(v) => setTrainerActive(tr.id, v)} label={`Aktifkan ${tr.name}`} /></span>
            </button>
          ))}
        </div>

        <div className="card p-6 xl:col-span-2">
          {t && (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-lg font-bold">Jadwal mingguan {t.name}</p>
                  <p className="text-xs text-maroon-900/55">{t.active ? 'Trainer aktif' : 'Trainer nonaktif — semua slot tidak tampil'}</p>
                </div>
              </div>
              <div className="mt-5 divide-y divide-maroon-900/10">
                {t.slots.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-4 py-4">
                    <div>
                      <p className="font-bold">{DAY_NAMES[s.dayOfWeek] || `Hari ${s.dayOfWeek}`} · {s.time}{s.end ? `–${s.end}` : ''}</p>
                      <p className="text-xs text-maroon-900/55">{s.focus}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge tone={s.active && t.active ? 'mint' : 'gray'}>{s.active && t.active ? 'Tersedia' : 'Nonaktif'}</Badge>
                      <Toggle checked={s.active} onChange={(v) => setSlotActive(t.id, s.id, v)} label={`Slot ${s.time}`} />
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={add} className="mt-6 grid gap-3 rounded-2xl bg-blush p-4 md:grid-cols-[160px_140px_auto] md:items-end">
                <Field label="Hari">
                  <select className="input" value={dayOfWeek} onChange={(e) => setDayOfWeek(Number(e.target.value))}>
                    {Object.entries(DAY_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="Jam mulai"><input type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
                <button className="btn-dark"><Plus className="h-4 w-4" /> Tambah slot (90m)</button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// =============== BOOKING PT ===============
export function BookingsPage() {
  const { db, allBookings, setBookingStatus, toast, trainers } = useApp()
  const [date, setDate] = useState(todayISO())
  const [status, setStatus] = useState('SEMUA')
  const [trainer, setTrainer] = useState('SEMUA')
  const [confirm, setConfirm] = useState(null)

  const list = allBookings
    .filter((b) => b.date === date && (status === 'SEMUA' || b.status === status) && (trainer === 'SEMUA' || String(b.trainerId) === String(trainer)))
    .sort((a, b) => a.time.localeCompare(b.time))

  const act = async (b, next) => {
    const res = await setBookingStatus(b.username, b.id, next)
    if (res?.ok) toast(`Booking ${b.memberName} ➜ ${STATUS_LABEL[next]}`, next === 'COMPLETED' ? 'success' : 'default')
  }
  const doCancel = async () => {
    const res = await setBookingStatus(confirm.username, confirm.id, 'CANCELLED')
    if (res?.ok) toast(confirm.paidWith === 'Token PT' ? 'Booking dibatalkan, 1 token PT dikembalikan.' : 'Booking dibatalkan.', 'success')
    setConfirm(null)
  }

  // ringkasan per status untuk tanggal terpilih
  const counts = ['BOOKED', 'COMPLETED', 'NO_SHOW', 'CANCELLED'].map((k) => ({ k, n: allBookings.filter((b) => b.date === date && b.status === k).length }))

  return (
    <div className="space-y-6">
      <PageHead code="UC-ADM-06 · Booking PT" title="Kelola Jadwal & Kehadiran Booking PT" desc="Perbarui status kehadiran sesi (selesai / tidak hadir / batal + refund token). Perubahan langsung terlihat di dashboard member." />

      <div className="flex flex-wrap gap-3">
        <input type="date" className="input !w-auto" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <select className="input !w-auto" value={trainer} onChange={(e) => setTrainer(e.target.value)}>
          <option value="SEMUA">Semua trainer</option>
          {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="SEMUA">Semua status</option>
          {Object.keys(STATUS_LABEL).map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
        </select>
        <button onClick={() => setDate(todayISO())} className="rounded-full px-4 text-sm font-semibold text-pink hover:bg-pink-50">Hari ini</button>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {counts.map((c) => <div key={c.k} className="card p-4"><p className="text-xs text-maroon-900/55">{STATUS_LABEL[c.k]}</p><p className="text-2xl font-black">{c.n}</p></div>)}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead>
            <tr className="border-b border-maroon-900/10 text-[11px] uppercase tracking-wider text-maroon-900/50">
              <th className="px-5 py-3 font-semibold">Jam</th>
              <th className="px-3 py-3 font-semibold">Member</th>
              <th className="px-3 py-3 font-semibold">Trainer</th>
              <th className="px-3 py-3 font-semibold">Status</th>
              <th className="px-5 py-3 font-semibold">Aksi kehadiran & refund</th>
            </tr>
          </thead>
          <tbody>
            {list.map((b) => (
              <tr key={b.id} className="border-b border-maroon-900/5 transition hover:bg-blush/60">
                <td className="px-5 py-4 font-bold">{b.time}</td>
                <td className="px-3 py-4 font-semibold">{b.memberName}<p className="text-xs font-normal text-maroon-900/50">{b.focus}</p></td>
                <td className="px-3 py-4 text-maroon-900/75">{b.trainer}</td>
                <td className="px-3 py-4"><Badge tone={bookingTone[b.status]}>{STATUS_LABEL[b.status]}</Badge></td>
                <td className="px-5 py-4">
                  {b.status === 'BOOKED' ? (
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => act(b, 'COMPLETED')} className="rounded-full border border-mint-600/30 bg-mint-50 px-3 py-1.5 text-xs font-semibold text-mint-600"><Check className="mr-1 inline h-3.5 w-3.5" />Selesai</button>
                      <button onClick={() => act(b, 'NO_SHOW')} className="rounded-full border border-maroon-900/15 px-3 py-1.5 text-xs font-semibold hover:border-maroon-900/40">Tidak hadir</button>
                      <button onClick={() => setConfirm(b)} className="rounded-full border border-pink/30 bg-pink-50 px-3 py-1.5 text-xs font-semibold text-pink-600">Batalkan + refund token</button>
                    </div>
                  ) : (
                    <span className="text-xs text-maroon-900/50">
                      {b.status === 'COMPLETED' && (b.paidWith === 'Token PT' ? 'Token terpakai (sesi selesai)' : `Dibayar ${b.paidWith}`)}
                      {b.status === 'NO_SHOW' && 'Token hangus (no-show)'}
                      {b.status === 'CANCELLED' && (b.paidWith === 'Token PT' ? '+1 token PT dikembalikan' : 'Dibatalkan')}
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={5} className="p-6"><Empty>Tidak ada booking pada filter ini.</Empty></td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title="Konfirmasi pembatalan & refund"
        footer={<div className="flex justify-end gap-2"><button onClick={() => setConfirm(null)} className="rounded-full border border-maroon-900/15 px-5 py-2.5 text-sm font-semibold">Batal</button><button onClick={doCancel} className="btn-pink !py-2.5">Ya, batalkan & refund</button></div>}>
        {confirm && (
          <p className="text-sm text-maroon-900/75">
            Sesi <b>{confirm.memberName}</b> bersama <b>{confirm.trainer}</b> pukul <b>{confirm.time}</b> akan diubah menjadi <b>Dibatalkan</b>.
            {confirm.paidWith === 'Token PT' ? <> <span className="font-semibold text-mint-600">1 token PT otomatis dikembalikan.</span></> : <> Pembayaran tunai tidak otomatis dikembalikan dan perlu diproses manual.</>}
          </p>
        )}
      </Modal>
    </div>
  )
}

// =============== TRANSAKSI ===============
export function PaymentsPage() {
  const { db } = useApp()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(null)
  const payments = allPayments(db).sort((a, b) => b.date.localeCompare(a.date))
  const list = payments.filter((p) => `${p.memberName} ${p.orderId} ${p.label}`.toLowerCase().includes(q.toLowerCase()))
  const month = monthOf(new Date().toISOString())
  const paidMonth = payments.filter((p) => p.status === 'PAID' && monthOf(p.date) === month)
  const total = paidMonth.reduce((s, p) => s + p.amount, 0)
  const picked = payments.find((p) => p.id === sel) || list[0]

  const webhookMatch = picked && (db.webhookLogs || []).find((w) => w.order_id === picked.id || w.gateway_ref === picked.orderId)
  const payload = webhookMatch?.payload || (picked && {
    order_id: picked.orderId,
    transaction_status: picked.status === 'PAID' ? 'settlement' : picked.status?.toLowerCase(),
    payment_type: picked.method,
    gross_amount: String(picked.amount),
    item_name: picked.label,
    transaction_time: picked.date,
  })

  return (
    <div className="space-y-6">
      <PageHead code="UC-ADM-07 · Transaksi & Midtrans" title="Pantau Transaksi & Log Payment Gateway" desc="Semua pembayaran membership dan sesi PT dari member. Payload di kanan adalah simulasi webhook gateway." />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label="Pendapatan bulan ini" value={rupiah(total)} tone="mint" />
        <Stat label="Transaksi lunas bulan ini" value={paidMonth.length} tone="sky" />
        <Stat label="Total transaksi" value={payments.length} tone="dark" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 space-y-4">
          <div className="relative"><Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-maroon-900/40" /><input className="input pl-11" placeholder="Cari member, order ID, atau paket" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead><tr className="border-b border-maroon-900/10 text-[11px] uppercase tracking-wider text-maroon-900/50"><th className="px-5 py-3">Order ID</th><th className="px-3 py-3">Member</th><th className="px-3 py-3">Item</th><th className="px-3 py-3">Metode</th><th className="px-3 py-3 text-right">Jumlah</th><th className="px-5 py-3">Status</th></tr></thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id} onClick={() => setSel(p.id)} className={`cursor-pointer border-b border-maroon-900/5 transition ${picked?.id === p.id ? 'bg-pink-50' : 'hover:bg-blush/60'}`}>
                    <td className="px-5 py-4 font-mono text-xs">{p.orderId}<p className="font-sans text-maroon-900/45">{fmtDT(p.date)}</p></td>
                    <td className="px-3 py-4 font-semibold">{p.memberName}</td>
                    <td className="px-3 py-4 text-maroon-900/75">{p.label}</td>
                    <td className="px-3 py-4">{p.method}</td>
                    <td className="px-3 py-4 text-right font-bold">{rupiah(p.amount)}</td>
                    <td className="px-5 py-4"><Badge tone={payTone[p.status]}>{p.status}</Badge></td>
                  </tr>
                ))}
                {list.length === 0 && <tr><td colSpan={6} className="p-6"><Empty>Belum ada transaksi.</Empty></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card h-fit p-5 xl:sticky xl:top-28">
          <p className="text-sm font-bold">Log payload gateway</p>
          <p className="text-xs text-maroon-900/55">Simulasi webhook untuk transaksi terpilih.</p>
          {payload ? (
            <pre className="mt-4 max-h-[420px] overflow-auto rounded-2xl bg-maroon-950 p-4 text-[11px] leading-relaxed text-pink-100">{JSON.stringify(payload, null, 2)}</pre>
          ) : <div className="mt-4"><Empty>Pilih transaksi untuk melihat payload.</Empty></div>}
        </div>
      </div>
    </div>
  )
}

// =============== PENGINGAT WA & RISIKO ===============
export function RemindersPage() {
  const { db, markReminder, runRetentionPipeline, runPtReminderPipeline, checkAiHealth, toast } = useApp()
  const rows = useMemberRows()
  const needs = rows.filter((r) => r.st.key === 'AKAN_HABIS' || r.st.key === 'KEDALUWARSA')
  const [selU, setSelU] = useState(needs[0]?.u.username)
  const [running, setRunning] = useState(false)
  const [runningPt, setRunningPt] = useState(false)
  const [aiStatus, setAiStatus] = useState(null)
  const sel = rows.find((r) => r.u.username === selU) || needs[0]

  const runPipeline = async () => {
    setRunning(true)
    const res = await runRetentionPipeline({ send_wa: true })
    setRunning(false)
    if (!res.ok) return toast(res.error, 'warning')
    toast(`Pipeline retention selesai: ${res.data?.sent_count || 0} terkirim, ${res.data?.failed_count || 0} gagal.`, 'success')
  }

  const runPt = async () => {
    setRunningPt(true)
    const res = await runPtReminderPipeline({ send_wa: true })
    setRunningPt(false)
    if (!res.ok) return toast(res.error, 'warning')
    toast(`Pengingat PT H-1 selesai: ${res.data?.sent_count || 0} terkirim, ${res.data?.failed_count || 0} gagal.`, 'success')
  }

  const checkAi = async () => {
    const res = await checkAiHealth()
    if (!res.ok) {
      setAiStatus({ ok: false, label: 'Offline / Error' })
      return toast(res.error, 'warning')
    }
    const ok = Boolean(res.data?.available || res.data?.healthy || res.data?.status === 'ok')
    setAiStatus({ ok, label: ok ? 'AI Online' : 'Mode Fallback Lokal' })
    toast(ok ? 'AI Service FastAPI aktif.' : 'AI Service tidak terjangkau, memakai fallback lokal.', ok ? 'success' : 'info')
  }

  const message = sel && (db.reminders[sel.u.username]?.message || (sel.st.key === 'KEDALUWARSA'
    ? `Halo ${sel.u.name}, membership Aisyah Gym kamu sudah berakhir pada ${fmtD(sel.rec.membership?.expiresAt)}. Yuk perpanjang biar bisa lanjut latihan dan booking PT lagi. Balas pesan ini atau buka aplikasi member ya!`
    : `Halo ${sel.u.name}, masa aktif membership ${sel.rec.membership?.label} kamu tinggal ${sel.st.daysLeft} hari lagi (sampai ${fmtD(sel.rec.membership?.expiresAt)}). Yuk perpanjang sekarang supaya latihan tetap lancar.`))

  return (
    <div className="space-y-6">
      <PageHead code="UC-ADM-08 · Pengingat WA & Risiko AI" title="Pusat Pengingat WhatsApp & Risiko AI" desc="Jalankan pipeline prediksi risiko AI dan pengiriman pengingat WhatsApp otomatis dari backend.">
        {aiStatus && <Badge tone={aiStatus.ok ? 'mint' : 'amber'}>{aiStatus.label}</Badge>}
        <button onClick={checkAi} className="rounded-full border border-maroon-900/15 bg-white px-4 py-2.5 text-xs font-semibold transition hover:border-pink hover:text-pink">
          Cek AI Service
        </button>
        <button onClick={runPt} disabled={runningPt} className="btn-dark !py-2.5 !text-xs">
          {runningPt ? <><Loader2 className="h-4 w-4 animate-spin" /> Mengirim PT…</> : 'Kirim Pengingat PT H-1'}
        </button>
        <button onClick={runPipeline} disabled={running} className="btn-pink !py-2.5 !text-xs">
          {running ? <><Loader2 className="h-4 w-4 animate-spin" /> Memproses…</> : 'Jalankan Pipeline AI & WA'}
        </button>
      </PageHead>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card overflow-x-auto xl:col-span-2">
          <div className="border-b border-maroon-900/10 p-5"><p className="font-bold">Antrian pengingat & risiko</p></div>
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead><tr className="border-b border-maroon-900/10 text-[11px] uppercase tracking-wider text-maroon-900/50"><th className="px-5 py-3">Member</th><th className="px-3 py-3">Sisa hari</th><th className="px-3 py-3">Risiko</th><th className="px-3 py-3">Status WA</th><th className="px-5 py-3 text-right">Aksi</th></tr></thead>
            <tbody>
              {needs.map((r) => {
                const wa = db.reminders[r.u.username]?.status || 'SCHEDULED'
                return (
                  <tr key={r.u.username} onClick={() => setSelU(r.u.username)} className={`cursor-pointer border-b border-maroon-900/5 transition ${sel?.u.username === r.u.username ? 'bg-pink-50' : 'hover:bg-blush/60'}`}>
                    <td className="px-5 py-4 font-semibold">{r.u.name}</td>
                    <td className="px-3 py-4">{r.st.key === 'KEDALUWARSA' ? 'Lewat' : `${r.st.daysLeft} hari`}</td>
                    <td className="px-3 py-4"><Badge tone={riskTone[r.risk.level]}>{r.risk.level} ({r.risk.score}%)</Badge></td>
                    <td className="px-3 py-4"><Badge tone={wa === 'SENT' ? 'mint' : wa === 'FAILED' ? 'red' : 'blue'}>{wa}</Badge></td>
                    <td className="px-5 py-4 text-right">
                      <button onClick={(e) => { e.stopPropagation(); markReminder(r.u.username, 'SENT'); toast(`Pengingat terkirim ke ${r.u.name} (simulasi).`, 'success') }} className="rounded-full bg-pink px-3 py-1.5 text-xs font-semibold text-white">Kirim</button>
                    </td>
                  </tr>
                )
              })}
              {needs.length === 0 && <tr><td colSpan={5} className="p-6"><Empty>Semua membership masih aman.</Empty></td></tr>}
            </tbody>
          </table>
        </div>

        <div className="card space-y-4 p-6">
          <p className="font-bold">Preview pesan (template)</p>
          {sel ? (
            <>
              <div className="rounded-2xl rounded-tl-sm bg-mint-50 p-4 text-sm leading-relaxed text-maroon-900/85">{message}</div>
              <div className="flex gap-2">
                <button onClick={() => { markReminder(sel.u.username, 'SENT'); toast('Pesan terkirim (simulasi).', 'success') }} className="btn-dark flex-1 !py-2.5">Kirim pesan</button>
                <button onClick={() => { markReminder(sel.u.username, 'FAILED'); toast('Pengiriman ditandai gagal.', 'warning') }} className="rounded-full border border-rose-200 px-4 text-xs font-semibold text-rose-700">Tandai gagal</button>
              </div>
            </>
          ) : <Empty>Tidak ada pesan yang perlu dikirim.</Empty>}
        </div>
      </div>

      <div className="card p-6">
        <p className="font-bold">Skor risiko semua member</p>
        <p className="text-xs text-maroon-900/55">Heuristik: kedaluwarsa, akan habis, no-show, dan belum berlangganan.</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {rows.map((r) => (
            <div key={r.u.username} className="flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex justify-between text-sm"><span className="truncate font-semibold">{r.u.name}</span><span className="text-xs text-maroon-900/55">{r.risk.score}%</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-maroon-900/10"><div className={`h-full rounded-full transition-all duration-700 ${r.risk.level === 'TINGGI' ? 'bg-pink-600' : r.risk.level === 'SEDANG' ? 'bg-amber-400' : 'bg-mint-600'}`} style={{ width: `${r.risk.score}%` }} /></div>
              </div>
              <Badge tone={riskTone[r.risk.level]}>{r.risk.level}</Badge>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// =============== LAPORAN ===============
const catOf = (label) => {
  if (label.startsWith('Sesi PT')) return 'Sesi PT (bayar tunai)'
  if (/Private PT|Program PT/i.test(label)) return 'Top-up token PT'
  if (/Member Gym|Gym Harian/i.test(label)) return 'Gym reguler'
  if (/Paket Bundling|^Paket [A-D]$/i.test(label)) return 'Paket bundling'
  return 'Lainnya'
}

export function ReportsPage() {
  const { db, allBookings, trainers } = useApp()
  const payments = allPayments(db).filter((p) => p.status === 'PAID')
  const byCat = Object.entries(payments.reduce((acc, p) => { const k = catOf(p.label); acc[k] = (acc[k] || 0) + p.amount; return acc }, {})).sort((a, b) => b[1] - a[1])
  const total = byCat.reduce((s, [, v]) => s + v, 0)
  const now = new Date()
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    return { key, short: d.toLocaleDateString('id-ID', { month: 'short' }), label: d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }), value: payments.filter((p) => monthOf(p.date) === key).reduce((s, p) => s + p.amount, 0) }
  })
  const perTrainer = trainers.map((t) => {
    const b = allBookings.filter((x) => x.trainerId === t.id)
    return { name: t.name, booked: b.filter((x) => x.status === 'BOOKED').length, completed: b.filter((x) => x.status === 'COMPLETED').length, noShow: b.filter((x) => x.status === 'NO_SHOW').length, cancelled: b.filter((x) => x.status === 'CANCELLED').length }
  })
  const maxSess = Math.max(1, ...perTrainer.map((t) => t.booked + t.completed + t.noShow + t.cancelled))

  const exportCsv = () => {
    const header = ['order_id', 'member', 'item', 'kategori', 'metode', 'jumlah', 'status', 'tanggal']
    const lines = allPayments(db).map((p) => [p.orderId, p.memberName, p.label, catOf(p.label), p.method, p.amount, p.status, p.date.slice(0, 10)].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `laporan-aisyah-gym-${todayISO()}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="space-y-6">
      <PageHead code="Laporan" title="Laporan & rekap pendapatan" desc="Pendapatan 6 bulan terakhir, komposisi per kategori, dan rekap sesi PT per trainer.">
        <button onClick={exportCsv} className="btn-dark !py-2.5"><Download className="h-4 w-4" /> Unduh CSV</button>
      </PageHead>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card p-6 xl:col-span-2">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="font-bold">Pendapatan bulanan</p>
              <p className="text-xs text-maroon-900/55">6 bulan terakhir (pembayaran lunas)</p>
            </div>
            <p className="text-lg font-black">{rupiah(total)}</p>
          </div>
          <div className="mt-8"><BarChart data={months} height={230} format={(n) => rupiah(n)} /></div>
        </div>

        <div className="card p-6">
          <p className="font-bold">Komposisi pendapatan</p>
          <p className="text-xs text-maroon-900/55">Berdasarkan kategori paket</p>
          <div className="mt-6 space-y-5">
            {byCat.length === 0 && <Empty>Belum ada pembayaran lunas.</Empty>}
            {byCat.map(([k, v], i) => (
              <div key={k}>
                <div className="mb-2 flex justify-between text-sm"><span className="font-semibold">{k}</span><span className="text-xs text-maroon-900/60">{total ? Math.round((v / total) * 100) : 0}%</span></div>
                <div className="h-2.5 overflow-hidden rounded-full bg-maroon-900/10">
                  <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${total ? (v / total) * 100 : 0}%`, background: ['#EE2D84', '#2E0E22', '#FF8CC0', '#4F1B37'][i % 4] }} />
                </div>
                <p className="mt-1 text-xs font-semibold text-maroon-900/70">{rupiah(v)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card overflow-x-auto p-6">
        <p className="font-bold">Rekap sesi private PT per trainer</p>
        <p className="text-xs text-maroon-900/55">Dihitung dari status booking semua member.</p>
        <div className="mt-6 space-y-5">
          {perTrainer.map((t) => {
            const tot = t.booked + t.completed + t.noShow + t.cancelled
            const seg = [['Selesai', t.completed, '#1F7A4D'], ['Terjadwal', t.booked, '#EE2D84'], ['Tidak hadir', t.noShow, '#2E0E22'], ['Batal', t.cancelled, '#D9C6CF']]
            return (
              <div key={t.name} className="grid items-center gap-4 md:grid-cols-[160px_1fr_60px]">
                <p className="font-semibold">{t.name}</p>
                <div className="flex h-4 overflow-hidden rounded-full bg-maroon-900/5">
                  {seg.map(([label, n, c]) => (
                    <div key={label} title={`${label}: ${n}`} className="h-full transition-all duration-700 hover:opacity-80" style={{ width: `${(n / maxSess) * 100}%`, background: c }} />
                  ))}
                </div>
                <p className="text-right text-sm font-bold">{tot}</p>
              </div>
            )
          })}
        </div>
        <div className="mt-6 flex flex-wrap gap-4 text-xs text-maroon-900/60">
          {[['Selesai', '#1F7A4D'], ['Terjadwal', '#EE2D84'], ['Tidak hadir', '#2E0E22'], ['Batal', '#D9C6CF']].map(([l, c]) => (
            <span key={l} className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{l}</span>
          ))}
        </div>
      </div>
    </div>
  )
}

// =============== ANALITIK STREAMLIT (FRONTEND EMBED) ===============
const STREAMLIT_STORAGE_KEY = 'aisyah-gym-streamlit-url'
const DEFAULT_STREAMLIT_URL = import.meta.env.VITE_STREAMLIT_URL || 'http://localhost:8501'

function toStreamlitEmbedUrl(rawUrl) {
  try {
    const u = new URL(rawUrl)
    if (!u.searchParams.has('embed')) u.searchParams.set('embed', 'true')
    return u.toString()
  } catch {
    return rawUrl
  }
}

export function StreamlitAnalyticsPage() {
  const { toast } = useApp()
  const [url, setUrl] = useState(() => localStorage.getItem(STREAMLIT_STORAGE_KEY) || DEFAULT_STREAMLIT_URL)
  const [draftUrl, setDraftUrl] = useState(url)
  const [showConfig, setShowConfig] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const embedUrl = useMemo(() => toStreamlitEmbedUrl(url), [url])

  const saveUrl = (e) => {
    e.preventDefault()
    const next = draftUrl.trim()
    if (!/^https?:\/\//i.test(next)) {
      toast('URL Streamlit harus diawali http:// atau https://', 'warning')
      return
    }
    localStorage.setItem(STREAMLIT_STORAGE_KEY, next)
    setUrl(next)
    setReloadKey((k) => k + 1)
    setShowConfig(false)
    toast('URL Streamlit diperbarui.', 'success')
  }

  const resetUrl = () => {
    localStorage.removeItem(STREAMLIT_STORAGE_KEY)
    setUrl(DEFAULT_STREAMLIT_URL)
    setDraftUrl(DEFAULT_STREAMLIT_URL)
    setReloadKey((k) => k + 1)
    toast('URL Streamlit dikembalikan ke default.', 'info')
  }

  return (
    <div className="space-y-6">
      <PageHead
        code="Analitik Data · Streamlit"
        title="Analitik Streamlit"
        desc="Tampilan interaktif dashboard Streamlit langsung di dalam area admin."
      >
        <button
          type="button"
          onClick={() => setShowConfig((s) => !s)}
          className="rounded-full border border-maroon-900/15 bg-white px-4 py-2.5 text-xs font-semibold transition hover:border-pink hover:text-pink"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" /> Atur URL
        </button>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="rounded-full border border-maroon-900/15 bg-white px-4 py-2.5 text-xs font-semibold transition hover:border-pink hover:text-pink"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Muat ulang
        </button>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-pink !py-2.5 !text-xs"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Buka di Tab Baru
        </a>
      </PageHead>

      {showConfig && (
        <form onSubmit={saveUrl} className="card flex flex-wrap items-end gap-3 p-5">
          <div className="min-w-[260px] flex-1">
            <label htmlFor="st-url" className="mb-1.5 block text-xs font-semibold text-maroon-900/70">
              URL Aplikasi Streamlit
            </label>
            <input
              id="st-url"
              type="url"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              placeholder="http://localhost:8501"
              className="input"
            />
          </div>
          <button type="submit" className="btn-dark !py-2.5 !text-xs">Simpan URL</button>
          <button
            type="button"
            onClick={resetUrl}
            className="rounded-full border border-maroon-900/15 px-4 py-2.5 text-xs font-semibold text-maroon-900/70 transition hover:border-pink hover:text-pink"
          >
            Reset Default
          </button>
        </form>
      )}

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-maroon-900/10 bg-blush/60 px-5 py-3 text-xs text-maroon-900/65">
          <span>
            Sumber: <code className="rounded bg-white px-2 py-0.5 font-semibold text-maroon-900">{url}</code>
          </span>
          <span>Jika tampilan kosong, pastikan server Streamlit aktif atau klik <strong>Buka di Tab Baru</strong>.</span>
        </div>
        <iframe
          key={reloadKey}
          src={embedUrl}
          title="Streamlit Analytics Dashboard"
          className="h-[calc(100vh-260px)] min-h-[680px] w-full border-0 bg-white"
        />
      </div>
    </div>
  )
}
