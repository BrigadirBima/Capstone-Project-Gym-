import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, CheckCircle2, Loader2, ExternalLink, Lock, ShieldCheck, Clock, XCircle } from 'lucide-react'
import Modal from '../components/Modal.jsx'
import Reveal from '../components/Reveal.jsx'
import { useApp } from '../context/AppContext.jsx'
import { getMemberToken, ordersApi } from '../lib/api.js'
import { formatDateShort, rupiah } from '../lib/data.js'

const PAYMENT_METHODS = [
  { value: 'QRIS', label: 'QRIS Instan' },
  { value: 'VA_BCA', label: 'Virtual Account BCA' },
  { value: 'VA_BRI', label: 'Virtual Account BRI' },
  { value: 'VA_MANDIRI', label: 'Virtual Account Mandiri' },
  { value: 'EWALLET_GOPAY', label: 'GoPay' },
  { value: 'EWALLET_OVO', label: 'OVO' },
]

function Option({ selected, disabled, interactive, onClick, children }) {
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
          <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition ${selected ? 'border-pink bg-pink text-white' : 'border-maroon-900/25 bg-white'}`}>
            {selected && <Check className="h-3 w-3" />}
          </span>
        )}
      </span>
    </button>
  )
}

export default function MembershipSection() {
  const { user, record, isMemberActive, createOrder, cancelOrder, refreshMemberData, toast, plans } = useApp()
  const navigate = useNavigate()

  const bundles = plans.filter((p) => p.category === 'BUNDLING' && p.active)
  const accessOpts = plans.filter((p) => p.category === 'GYM_REGULER' && p.active)
  const addonOpts = plans.filter((p) => p.category === 'PT_TOPUP' && p.active)

  const [selectedPlanId, setSelectedPlanId] = useState(null)
  const [method, setMethod] = useState(PAYMENT_METHODS[0].value)
  const [processing, setProcessing] = useState(false)
  const [done, setDone] = useState(null)
  const [checking, setChecking] = useState(false)

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || null

  useEffect(() => {
    if (selectedPlanId && !plans.some((p) => p.id === selectedPlanId && p.active)) {
      setSelectedPlanId(null)
    }
  }, [plans, selectedPlanId])

  const pickPlan = (id) => {
    setSelectedPlanId((cur) => (cur === id ? null : id))
  }

  const pay = async (e) => {
    e?.preventDefault()
    if (!user) {
      toast('Login dulu untuk membeli membership.', 'warning')
      navigate('/login', { state: { from: '/#membership' } })
      return
    }
    if (!selectedPlan) return toast('Pilih salah satu paket terlebih dahulu.', 'warning')

    setProcessing(true)
    const res = await createOrder({ planId: selectedPlan.id, method })
    setProcessing(false)

    if (!res.ok) {
      toast(res.error, 'warning')
      return
    }

    const { order, payment, midtrans, plan } = res.data
    setDone({
      orderId: order.id,
      gatewayRef: payment.gateway_ref,
      label: plan.name,
      total: Number(order.total_amount),
      ptTokens: Number(plan.pt_token_amount || 0),
      dailyTokens: Number(plan.gym_daily_token_amount || 0),
      redirectUrl: midtrans?.redirect_url || null,
      snapToken: midtrans?.snap_token || null,
      status: order.status,
    })
    setSelectedPlanId(null)
  }

  const checkStatus = async () => {
    if (!done?.orderId) return
    setChecking(true)
    try {
      const latest = await ordersApi.getById(getMemberToken(), done.orderId)
      await refreshMemberData()
      const nextStatus = latest?.status || done.status
      setDone((d) => (d ? { ...d, status: nextStatus } : d))
      if (nextStatus === 'PAID') toast('Pembayaran lunas! Membership & token sudah aktif.', 'success')
      else if (nextStatus === 'PENDING') toast('Pembayaran masih menunggu konfirmasi.', 'info')
      else toast(`Status order: ${nextStatus}`, 'warning')
    } catch (err) {
      toast(err.message, 'warning')
    } finally {
      setChecking(false)
    }
  }

  const handleCancelFromModal = async () => {
    if (!done?.orderId) return
    setChecking(true)
    const res = await cancelOrder(done.orderId)
    setChecking(false)
    if (res?.ok) {
      setDone((d) => (d ? { ...d, status: 'CANCELLED' } : d))
      toast('Order pembayaran dibatalkan.', 'success')
    } else if (res?.error) {
      toast(res.error, 'warning')
    }
  }

  return (
    <section id="membership" className="pattern-dots scroll-mt-20 bg-blush py-24">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <Reveal className="mb-12">
          <p className="eyebrow">Membership & pembayaran</p>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-maroon-900 md:text-5xl">Pilih paket, mulai perubahanmu.</h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-maroon-900/60">Paket bundling sudah termasuk membership 1 bulan dan token PT. Akses harian dan top-up PT bisa dibeli kapan saja.</p>
        </Reveal>

        {user && isMemberActive && (
          <div className="mb-8 flex items-center gap-3 rounded-2xl border border-mint-600/20 bg-mint-50 px-5 py-4 text-sm text-mint-600">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            Membership kamu aktif sampai {formatDateShort(String(record.membership.expiresAt).slice(0, 10))}. Kamu bisa menambah paket kapan saja.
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
                    <Option key={b.id} interactive={!!user} selected={selectedPlanId === b.id} onClick={() => pickPlan(b.id)}>
                      <div className="flex items-center justify-between gap-3">
                        <span className="pill bg-pink-50 text-pink-600">{b.name}</span>
                        <span className="pill bg-mint-50 text-mint-600">+{b.ptSessions} Token PT</span>
                      </div>
                      <p className="mt-4 text-2xl font-black text-maroon-900">{rupiah(b.price)}</p>
                      <p className="mt-2 text-sm font-semibold text-maroon-900/80">{b.desc}</p>
                      {b.note && <p className="mt-1 text-xs text-maroon-900/50">{b.note}</p>}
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
                    const disabled = isMemberActive && a.gymDailyTokens > 0
                    return (
                      <Option key={a.id} interactive={!!user} disabled={disabled} selected={selectedPlanId === a.id} onClick={() => pickPlan(a.id)}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="pill bg-maroon-900/5 text-maroon-900/70">{a.durationDays > 0 ? 'Bulanan' : 'Harian'}</span>
                          {a.gymDailyTokens > 0 && <span className="pill bg-mint-50 text-mint-600">+{a.gymDailyTokens} Token Harian</span>}
                          {disabled && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-maroon-900/50"><Lock className="h-3 w-3" /> Sudah aktif bulanan</span>}
                        </div>
                        <p className="mt-4 text-base font-bold text-maroon-900">{a.name}</p>
                        <p className="mt-2 text-2xl font-black text-pink">{rupiah(a.price)} <span className="text-sm font-semibold text-maroon-900/50">{a.unit}</span></p>
                        <p className="mt-2 text-xs text-maroon-900/55">{a.desc}</p>
                      </Option>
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
                    <Option key={a.id} interactive={!!user} selected={selectedPlanId === a.id} onClick={() => pickPlan(a.id)}>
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
                    {selectedPlan ? (
                      <div className="rounded-2xl border border-pink/30 bg-pink-50 p-4">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-pink-600">Paket dipilih</p>
                        <p className="mt-1 font-bold text-maroon-900">{selectedPlan.name}</p>
                        <p className="mt-1 text-xs text-maroon-900/60">{selectedPlan.desc}</p>
                      </div>
                    ) : (
                      <p className="rounded-2xl bg-blush p-4 text-sm text-maroon-900/55">Pilih salah satu paket di sebelah kiri untuk membuat order pembayaran.</p>
                    )}

                    <div className="space-y-3">
                      <div className="rounded-xl bg-blush px-4 py-3 text-xs text-maroon-900/70">
                        <p className="font-semibold text-maroon-900">{user.name}</p>
                        <p className="mt-0.5">{user.phone}</p>
                      </div>
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold text-maroon-900/70">Metode pembayaran (Midtrans)</span>
                        <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
                          {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                        </select>
                      </label>
                    </div>

                    {selectedPlan && (
                      <div className="space-y-3 border-t border-maroon-900/10 pt-5 text-sm">
                        <Row label={selectedPlan.name} value={rupiah(selectedPlan.price)} />
                        {selectedPlan.durationDays > 0 && <Row label="Durasi membership" value={`${selectedPlan.durationDays} hari`} />}
                        {selectedPlan.ptSessions > 0 && <Row label="Kuota token PT" value={`+${selectedPlan.ptSessions} token`} pink />}
                        {selectedPlan.gymDailyTokens > 0 && <Row label="Token gym harian" value={`+${selectedPlan.gymDailyTokens} token`} pink />}
                        <div className="flex items-end justify-between border-t border-maroon-900/10 pt-4">
                          <span className="font-semibold">Total pembayaran</span>
                          <span className="text-2xl font-black text-pink">{rupiah(selectedPlan.price)}</span>
                        </div>
                      </div>
                    )}

                    <button type="submit" disabled={processing || !selectedPlan} className="btn-pink w-full">
                      {processing ? <><Loader2 className="h-4 w-4 animate-spin" /> Membuat order…</> : 'Buat Order & Bayar'}
                    </button>
                  </div>
                </form>
              </Reveal>
            )}

            <Reveal delay={160}>
              <div className="rounded-3xl bg-maroon-900 p-6 text-white">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">Cara kerja sistem token PT</p>
                <ol className="mt-4 space-y-4 text-sm">
                  <li><b>1. Bayar paket A–D / Private PT di membership</b><p className="text-xs text-white/60">Saldo Token PT otomatis masuk setelah pembayaran Midtrans lunas.</p></li>
                  <li><b>2. Pilih hari & jam di Jadwal PT (min. H-1)</b><p className="text-xs text-white/60">1 sesi coaching (1–1,5 jam) memotong 1 Token PT.</p></li>
                  <li><b>3. Slot otomatis terkunci setelah dibooking</b><p className="text-xs text-white/60">Jadwal yang sudah dipilih tidak bisa dibooking member lain.</p></li>
                </ol>
              </div>
            </Reveal>
          </aside>
        </div>
      </div>

      <Modal open={!!done} onClose={() => setDone(null)} title={done?.status === 'PAID' ? 'Pembayaran berhasil' : done?.status === 'CANCELLED' || done?.status === 'EXPIRED' ? 'Order tidak aktif' : 'Order pembayaran dibuat'}>
        {done && (
          <div className="text-center">
            {done.status === 'PAID' ? (
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-mint-50"><CheckCircle2 className="h-9 w-9 text-mint-600" /></div>
            ) : done.status === 'CANCELLED' || done.status === 'EXPIRED' ? (
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-maroon-900/5"><XCircle className="h-9 w-9 text-maroon-900/60" /></div>
            ) : (
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-pink-50"><Clock className="h-9 w-9 text-pink" /></div>
            )}
            <p className="mt-4 text-sm font-bold text-maroon-900">{done.label}</p>
            <p className="mt-1 font-mono text-xs text-maroon-900/55">{done.gatewayRef} · {done.status}</p>
            <p className="mt-3 text-sm text-maroon-900/70">
              {done.status === 'PAID'
                ? 'Pembayaran lunas. Membership dan token sudah otomatis aktif di akunmu.'
                : done.status === 'CANCELLED' || done.status === 'EXPIRED'
                ? 'Order ini sudah dibatalkan atau kedaluwarsa. Silakan buat order baru jika masih ingin membeli.'
                : <>Total tagihan <b className="text-maroon-900">{rupiah(done.total)}</b>. Selesaikan pembayaran melalui Midtrans agar membership/token otomatis aktif.</>}
            </p>
            {done.status === 'PENDING' && done.redirectUrl && (
              <a
                href={done.redirectUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-pink mt-6 w-full"
              >
                Lanjutkan Pembayaran Midtrans <ExternalLink className="h-4 w-4" />
              </a>
            )}
            {done.status === 'PENDING' && (
              <>
                <button onClick={checkStatus} disabled={checking} className="btn-dark mt-3 w-full">
                  {checking ? <><Loader2 className="h-4 w-4 animate-spin" /> Memeriksa…</> : 'Refresh Status Pembayaran'}
                </button>
                <button onClick={handleCancelFromModal} disabled={checking} className="mt-3 w-full rounded-full border border-pink/30 py-2.5 text-sm font-semibold text-pink-600 hover:bg-pink-50">
                  Batalkan Order
                </button>
              </>
            )}
            <button onClick={() => { setDone(null); navigate('/#member') }} className="mt-3 w-full rounded-full border border-maroon-900/15 py-2.5 text-sm font-semibold text-maroon-900/70 hover:text-pink">
              Lihat di dashboard member
            </button>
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
