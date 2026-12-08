import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Loader2, CheckCircle2, Lock, Minus, Plus, ShieldCheck } from 'lucide-react'
import Modal from '../components/Modal.jsx'
import Reveal from '../components/Reveal.jsx'
import { useApp } from '../context/AppContext.jsx'
import { formatDateShort, rupiah } from '../lib/data.js'

const methods = ['QRIS Instan', 'Transfer Bank', 'E-Wallet']

// Kartu paket. Tamu hanya melihat (tidak bisa dipilih), member bisa memilih.
function Option({ selected, disabled, interactive, onClick, children, checkbox }) {
  return (
    <button
      type="button"
      onClick={interactive && !disabled ? onClick : undefined}
      disabled={!interactive || disabled}
      aria-pressed={interactive ? selected : undefined}
      className={`group relative w-full rounded-2xl border p-5 text-left transition duration-300 ${
        !interactive
          ? 'cursor-default border-maroon-900/10 bg-white'
          : disabled
          ? 'cursor-not-allowed border-maroon-900/10 bg-maroon-900/[0.03] opacity-55'
          : selected
          ? 'border-pink bg-pink-50 shadow-[0_18px_30px_-22px_rgba(238,45,132,.8)]'
          : 'border-maroon-900/10 bg-white hover:-translate-y-0.5 hover:border-maroon-900/25 hover:shadow-md'
      }`}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 flex-1">{children}</span>
        {interactive && (
          <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center border-2 transition ${checkbox ? 'rounded-md' : 'rounded-full'} ${selected ? 'border-pink bg-pink text-white' : 'border-maroon-900/25 bg-white'}`}>
            {selected && (checkbox ? <Check className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-white" />)}
          </span>
        )}
      </span>
    </button>
  )
}

// Stepper (- n +) yang dipakai di kartu dan di ringkasan
function Stepper({ value, onChange, min = 0, max = 12, label }) {
  return (
    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
      <button type="button" aria-label={`Kurangi ${label}`} onClick={() => onChange(Math.max(min, value - 1))} className="grid h-8 w-8 place-items-center rounded-full bg-white shadow-sm ring-1 ring-maroon-900/10 transition hover:text-pink"><Minus className="h-3.5 w-3.5" /></button>
      <span className="w-7 text-center text-sm font-bold">{value}</span>
      <button type="button" aria-label={`Tambah ${label}`} onClick={() => onChange(Math.min(max, value + 1))} className="grid h-8 w-8 place-items-center rounded-full bg-white shadow-sm ring-1 ring-maroon-900/10 transition hover:text-pink"><Plus className="h-3.5 w-3.5" /></button>
    </div>
  )
}

export default function MembershipSection() {
  const { user, record, isMemberActive, purchase, toast, plans } = useApp()
  const navigate = useNavigate()

  const bundles = plans.filter((p) => p.category === 'BUNDLING' && p.active)
  const accessOpts = plans.filter((p) => p.category === 'GYM_REGULER' && p.active)
  const addonOpts = plans.filter((p) => p.category === 'PT_TOPUP' && p.active)

  const [bundleId, setBundleId] = useState(null)
  const [qty, setQty] = useState(1)
  const [access, setAccess] = useState({}) // { [planId]: jumlah }
  const [addons, setAddons] = useState([])
  const [name, setName] = useState(user?.name || '')
  const [phone, setPhone] = useState('')
  const [method, setMethod] = useState(methods[0])
  const [processing, setProcessing] = useState(false)
  const [done, setDone] = useState(null)

  const bundle = bundles.find((b) => b.id === bundleId)
  const accessLines = accessOpts.filter((a) => (access[a.id] || 0) > 0).map((a) => ({ ...a, qty: access[a.id] }))
  const addonObjs = addonOpts.filter((a) => addons.includes(a.id))

  const sum = useMemo(() => {
    const bQty = bundle ? qty : 0
    const bundleTotal = bundle ? bundle.price * bQty : 0
    const accessTotal = accessLines.reduce((s, a) => s + a.price * a.qty, 0)
    const addonTotal = addonObjs.reduce((s, a) => s + a.price, 0)
    const names = [
      bundle && `${bundle.name} × ${bQty}`,
      ...accessLines.map((a) => `${a.name} × ${a.qty}`),
      ...addonObjs.map((a) => a.name),
    ].filter(Boolean)
    return {
      total: bundleTotal + accessTotal + addonTotal,
      durationDays: (bundle ? bundle.durationDays * bQty : 0) + accessLines.reduce((s, a) => s + a.durationDays * a.qty, 0),
      ptTokens: (bundle ? bundle.ptSessions * bQty : 0) + addonObjs.reduce((s, a) => s + a.ptSessions, 0),
      dailyTokens: accessLines.reduce((s, a) => s + (a.gymDailyTokens || 0) * a.qty, 0),
      unlimited: !!bundle || accessLines.some((a) => a.unlimited),
      label: names.join(' + '),
      planId: [bundle?.id, ...accessLines.map((a) => a.id), ...addonObjs.map((a) => a.id)].filter(Boolean).join(','),
    }
  }, [bundle, qty, accessLines, addonObjs])

  const canPay = !!(bundle || accessLines.length)

  const setAccessQty = (a, n) => {
    if (bundle && a.multi) return // bulanan sudah termasuk di paket bundling
    setAccess((m) => ({ ...m, [a.id]: n }))
  }

  const pickBundle = (b) => {
    setBundleId((cur) => (cur === b.id ? null : b.id))
    setAccess((m) => ({ ...m, bulanan: 0 }))
  }

  const toggleAddon = (id) => setAddons((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))

  const pay = (e) => {
    e?.preventDefault()
    if (!user) {
      toast('Login dulu untuk membeli membership.', 'warning')
      navigate('/login', { state: { from: '/#membership' } })
      return
    }
    if (!canPay) return toast('Pilih paket bundling atau akses gym dulu.', 'warning')
    if (!name.trim() || phone.replace(/\D/g, '').length < 9) return toast('Lengkapi nama dan nomor WhatsApp.', 'warning')
    setProcessing(true)
    setTimeout(() => {
      purchase({ durationDays: sum.durationDays, ptTokens: sum.ptTokens, dailyTokens: sum.dailyTokens, unlimited: sum.unlimited, total: sum.total, label: sum.label, method, planId: sum.planId })
      setProcessing(false)
      setDone({ label: sum.label, total: sum.total, tokens: sum.ptTokens })
      setBundleId(null); setAccess({}); setAddons([]); setQty(1)
    }, 1100)
  }

  return (
    <section id="membership" className="pattern-dots scroll-mt-20 bg-blush py-24">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <Reveal className="mb-12">
          <p className="eyebrow">Membership & pembayaran</p>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-maroon-900 md:text-5xl">Pilih paket, mulai perubahanmu.</h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-maroon-900/60">Paket bundling sudah termasuk membership 1 bulan dan token PT. Akses harian dan top-up PT bisa ditambahkan kapan saja.</p>
        </Reveal>

        {user && isMemberActive && (
          <div className="mb-8 flex items-center gap-3 rounded-2xl border border-mint-600/20 bg-mint-50 px-5 py-4 text-sm text-mint-600">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            Membership kamu aktif sampai {formatDateShort(record.membership.expiresAt.slice(0, 10))}. Kamu bisa menambah paket kapan saja.
          </div>
        )}

        <div className="grid gap-10 lg:grid-cols-[1fr_400px]">
          <div className="space-y-10">
            <Reveal>
              <section className="card p-6 md:p-8">
                <p className="eyebrow">1. Pricelist paket bundling (member 1 bulan + token private PT)</p>
                <h3 className="mt-2 text-xl font-bold text-maroon-900">Paket A, Paket B, Paket C & Paket D</h3>
                <div className="mt-6 grid gap-4 md:grid-cols-2">
                  {bundles.map((b) => (
                    <Option key={b.id} interactive={!!user} selected={bundleId === b.id} onClick={() => pickBundle(b)}>
                      <div className="flex items-center justify-between gap-3">
                        <span className="pill bg-pink-50 text-pink-600">{b.name.toUpperCase()}</span>
                        <span className="pill bg-mint-50 text-mint-600">+{b.ptSessions} Token PT</span>
                      </div>
                      <p className="mt-4 text-2xl font-black text-maroon-900">{rupiah(b.price)}</p>
                      <p className="mt-2 text-sm font-semibold text-maroon-900/80">{b.desc}</p>
                      <p className="mt-1 text-xs text-maroon-900/50">{b.note}</p>
                    </Option>
                  ))}
                </div>
              </section>
            </Reveal>

            <Reveal>
              <section className="card p-6 md:p-8">
                <p className="eyebrow">2. Akses gym reguler (harian atau bulanan)</p>
                <h3 className="mt-2 text-xl font-bold text-maroon-900">Harian mandiri & member bulanan</h3>
                <p className="mt-1 text-xs text-maroon-900/55">Member bulanan sudah termasuk jika kamu memilih paket bundling.</p>
                <div className="mt-6 grid gap-4 md:grid-cols-2">
                  {accessOpts.map((a) => {
                    const disabled = !!bundle && !!a.multi
                    const n = access[a.id] || 0
                    const selected = n > 0
                    return (
                      <div
                        key={a.id}
                        onClick={() => user && !disabled && setAccessQty(a, selected ? 0 : 1)}
                        className={`group relative rounded-2xl border p-5 transition duration-300 ${
                          disabled ? 'cursor-not-allowed border-maroon-900/10 bg-maroon-900/[0.03] opacity-55'
                          : selected ? 'border-pink bg-pink-50 shadow-[0_18px_30px_-22px_rgba(238,45,132,.8)]'
                          : user ? 'cursor-pointer border-maroon-900/10 bg-white hover:-translate-y-0.5 hover:border-maroon-900/25 hover:shadow-md'
                          : 'border-maroon-900/10 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="pill bg-maroon-900/5 text-maroon-900/70">{a.id === 'harian' ? 'Harian' : 'Bulanan'}</span>
                          {a.gymDailyTokens > 0 && <span className="pill bg-mint-50 text-mint-600">+{a.gymDailyTokens} Token Membership</span>}
                          {disabled && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-maroon-900/50"><Lock className="h-3 w-3" /> Termasuk bundling</span>}
                        </div>
                        <p className="mt-4 text-base font-bold text-maroon-900">{a.name}</p>
                        <p className="mt-2 text-2xl font-black text-pink">{rupiah(a.price)} <span className="text-sm font-semibold text-maroon-900/50">{a.unit}</span></p>
                        <p className="mt-2 text-xs text-maroon-900/55">{a.desc}</p>
                        {user && !disabled && (
                          <div className="mt-5 flex items-center justify-between border-t border-maroon-900/10 pt-4">
                            <span className="text-xs font-semibold text-maroon-900/60">Jumlah</span>
                            <Stepper value={n} label={a.name} onChange={(v) => setAccessQty(a, v)} />
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            </Reveal>

            <Reveal>
              <section className="card p-6 md:p-8">
                <p className="eyebrow">3. Top-up sesi private PT (coaching 1 jam – 1 jam 30 menit)</p>
                <h3 className="mt-2 text-xl font-bold text-maroon-900">Private 90k & program PT 3x @270k</h3>
                <div className="mt-6 grid gap-4 md:grid-cols-2">
                  {addonOpts.map((a) => (
                    <Option key={a.id} checkbox interactive={!!user} selected={addons.includes(a.id)} onClick={() => toggleAddon(a.id)}>
                      <div className="flex items-center justify-between gap-3">
                        <span className="pill bg-mint-50 text-mint-600">+{a.ptSessions} Token PT</span>
                      </div>
                      <p className="mt-4 text-base font-bold text-maroon-900">{a.name}</p>
                      <p className="mt-2 text-2xl font-black text-pink">{rupiah(a.price)}</p>
                      <p className="mt-2 text-xs text-maroon-900/55">{a.desc}</p>
                    </Option>
                  ))}
                </div>
              </section>
            </Reveal>
          </div>

          <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start">
            {!user ? (
              <Reveal delay={100}>
                <div className="card p-6 text-center">
                  <p className="font-bold text-maroon-900">Ingin membeli paket?</p>
                  <p className="mt-2 text-sm text-maroon-900/60">Login terlebih dahulu untuk memilih paket dan melakukan pembayaran.</p>
                  <button onClick={() => navigate('/login', { state: { from: '/#membership' } })} className="btn-pink mt-6 w-full">Login untuk membeli</button>
                </div>
              </Reveal>
            ) : (
              <Reveal delay={100}>
                <form onSubmit={pay} className="card overflow-hidden">
                  <div className="border-b border-maroon-900/10 p-6">
                    <p className="font-bold">Ringkasan pembayaran</p>
                  </div>
                  <div className="space-y-5 p-6">
                    {bundle ? (
                      <div className="rounded-2xl border border-pink/30 bg-pink-50 p-4">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-pink-600">Paket dipilih</p>
                        <p className="mt-1 font-bold text-maroon-900">{bundle.name} ({bundle.desc})</p>
                        <div className="mt-3 flex items-center justify-between">
                          <span className="text-sm font-semibold">Jumlah paket</span>
                          <Stepper value={qty} min={1} label="paket" onChange={setQty} />
                        </div>
                      </div>
                    ) : (
                      <p className="rounded-2xl bg-blush p-4 text-sm text-maroon-900/55">Pilih paket bundling di sebelah kiri untuk melihat detail.</p>
                    )}

                    <div className="space-y-3">
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold text-maroon-900/70">Nama lengkap</span>
                        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama sesuai pendaftaran" />
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <label className="block">
                          <span className="mb-1.5 block text-xs font-semibold text-maroon-900/70">No. WhatsApp</span>
                          <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="08xxxxxxxxxx" />
                        </label>
                        <label className="block">
                          <span className="mb-1.5 block text-xs font-semibold text-maroon-900/70">Metode pembayaran</span>
                          <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
                            {methods.map((m) => <option key={m}>{m}</option>)}
                          </select>
                        </label>
                      </div>
                    </div>

                    <div className="space-y-3 border-t border-maroon-900/10 pt-5 text-sm">
                      {bundle && <Row label={`Harga ${bundle.name} × ${qty}`} value={rupiah(bundle.price * qty)} />}
                      {accessLines.map((a) => <Row key={a.id} label={`${a.name} × ${a.qty}`} value={rupiah(a.price * a.qty)} />)}
                      {addonObjs.map((a) => <Row key={a.id} label={a.name} value={rupiah(a.price)} />)}
                      <Row label="Biaya admin" value="Rp 0 (tanpa admin)" green />
                      {sum.ptTokens > 0 && <Row label="Kuota token PT didapat" value={`+${sum.ptTokens} token`} pink />}
                      {sum.dailyTokens > 0 && <Row label="Token membership harian" value={`+${sum.dailyTokens} token`} pink />}
                      <div className="flex items-end justify-between border-t border-maroon-900/10 pt-4">
                        <span className="font-semibold">Total pembayaran</span>
                        <span className="text-2xl font-black text-pink">{rupiah(sum.total)}</span>
                      </div>
                    </div>

                    <button type="submit" disabled={processing || !canPay} className="btn-pink w-full">
                      {processing ? <><Loader2 className="h-4 w-4 animate-spin" /> Memproses…</> : 'Konfirmasi & Proses Pembayaran'}
                    </button>
                  </div>
                </form>
              </Reveal>
            )}

            <Reveal delay={160}>
              <div className="rounded-3xl bg-maroon-900 p-6 text-white">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">Cara kerja sistem token PT</p>
                <ol className="mt-4 space-y-4 text-sm">
                  <li><b>1. Bayar paket A–D / Private PT di membership</b><p className="text-xs text-white/60">Saldo Token PT otomatis masuk sesuai jumlah sesi paket.</p></li>
                  <li><b>2. Pilih hari & jam di Jadwal PT (min. H-1)</b><p className="text-xs text-white/60">1 sesi coaching (1–1,5 jam) memotong 1 Token PT.</p></li>
                  <li><b>3. Slot otomatis terkunci setelah dibooking</b><p className="text-xs text-white/60">Jadwal yang sudah dipilih tidak bisa dibooking member lain.</p></li>
                </ol>
              </div>
            </Reveal>
          </aside>
        </div>
      </div>

      <Modal open={!!done} onClose={() => setDone(null)} title="Pembayaran berhasil">
        {done && (
          <div className="text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-mint-50"><CheckCircle2 className="h-9 w-9 text-mint-600" /></div>
            <p className="mt-5 text-sm text-maroon-900/70">Membership kamu sudah aktif. {done.tokens > 0 && <>Token PT yang kamu dapat: <b className="text-maroon-900">{done.tokens}</b>.</>}</p>
            <p className="mt-2 text-xs text-maroon-900/50">Total dibayar {rupiah(done.total)}</p>
            <button onClick={() => { setDone(null); navigate('/#jadwal') }} className="btn-pink mt-6 w-full">Booking jadwal PT sekarang</button>
            <button onClick={() => { setDone(null); navigate('/#member') }} className="btn-dark mt-3 w-full">Lihat dashboard member</button>
          </div>
        )}
      </Modal>
    </section>
  )
}

function Row({ label, value, green, pink }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-maroon-900/60">{label}</span>
      <span className={`shrink-0 font-semibold ${green ? 'text-mint-600' : pink ? 'text-pink' : 'text-maroon-900'}`}>{value}</span>
    </div>
  )
}
