import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, Receipt, Ticket, Trash2, MessageCircle, ShoppingBag, Package, ExternalLink, RefreshCw } from 'lucide-react'
import Reveal from '../components/Reveal.jsx'
import { useApp } from '../context/AppContext.jsx'
import { formatDateShort, rupiah, waLink } from '../lib/data.js'
import { STATUS_LABEL } from '../lib/schedule.js'

function daysLeft(expiresAt) {
  const diff = new Date(expiresAt) - new Date()
  return Math.max(0, Math.ceil(diff / 86400000))
}

const statusCls = {
  BOOKED: 'bg-pink-50 text-pink-600',
  COMPLETED: 'bg-mint-50 text-mint-600',
  NO_SHOW: 'bg-maroon-900/10 text-maroon-900/70',
  CANCELLED: 'bg-maroon-900/5 text-maroon-900/50 line-through',
}

export default function MemberDashboard() {
  const { user, record, isMemberActive, cancelBooking, cancelOrder, refreshMemberData, toast } = useApp()
  const [pendingCancel, setPendingCancel] = useState(null)
  const [refreshingPay, setRefreshingPay] = useState(false)

  const handleRefreshPay = async () => {
    setRefreshingPay(true)
    await refreshMemberData()
    setRefreshingPay(false)
    toast('Status pembayaran diperbarui.', 'info')
  }

  const membership = record.membership
  const remaining = membership && isMemberActive ? daysLeft(membership.expiresAt) : 0
  const progress = Math.min(100, Math.round((remaining / 30) * 100))
  const bookings = record.bookings || []
  const payments = record.payments || []

  return (
    <section id="member" className="scroll-mt-20 bg-blush pb-24">
      <div className="mx-auto max-w-7xl px-5 pt-12 md:px-8">
        {/* header */}
        <Reveal className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="eyebrow">Member space</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-maroon-900 md:text-5xl">
              Halo, {user?.name}!
            </h1>
            <p className="mt-3 text-sm text-maroon-900/55">
              Selamat datang di area member Aisyah Gym. Pantau membership dan aktivitasmu di sini.
            </p>
          </div>
          <Link to="/" className="btn-dark self-start md:self-auto">
            <ArrowLeft className="h-4 w-4" /> Kembali ke Beranda
          </Link>
        </Reveal>

        {/* kartu membership */}
        <Reveal delay={80}>
          <div className="mt-10 overflow-hidden rounded-3xl bg-maroon-900 p-7 text-white shadow-[0_40px_70px_-40px_rgba(46,14,34,.9)] md:p-10">
            <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
              <div className="max-w-xl">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">Your membership</p>
                <h2 className="mt-3 text-3xl font-black md:text-4xl">
                  {isMemberActive ? membership.label : 'Belum ada membership'}
                </h2>
                <p className="mt-3 text-sm text-white/65">
                  {isMemberActive
                    ? `Masa aktif sampai ${formatDateShort(membership.expiresAt.slice(0, 10))}.`
                    : 'Segera berlangganan membership Aisyah Gym untuk mulai booking sesi Personal Trainer.'}
                </p>

                {isMemberActive && (
                  <div className="mt-6 max-w-md">
                    <div className="mb-2 flex justify-between text-xs text-white/60">
                      <span>Sisa masa aktif</span>
                      <span className="font-semibold text-white">{remaining} hari</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-pink to-pink-300 transition-all duration-1000"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 md:w-[320px]">
                <div className="rounded-2xl bg-white/[0.07] p-5">
                  <p className="text-xs text-white/55">Status</p>
                  <p className={`mt-2 text-lg font-bold ${isMemberActive ? 'text-mint-50' : 'text-pink-300'}`}>
                    {isMemberActive ? 'Aktif' : 'Belum terdaftar'}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/[0.07] p-5">
                  <p className="text-xs text-white/55">Token PT</p>
                  <p className="mt-2 text-lg font-bold text-pink-300">{record.ptTokens || 0} token</p>
                </div>
                <div className="rounded-2xl bg-white/[0.07] p-5">
                  <p className="text-xs text-white/55">Token harian</p>
                  <p className="mt-2 text-lg font-bold text-pink-300">{record.membership?.unlimited ? 'Unlimited' : `${record.dailyTokens || 0} token`}</p>
                </div>
                {!isMemberActive && (
                  <Link to="/#membership" className="btn-pink col-span-2 w-full">
                    Pilih paket membership <ArrowUpRight className="h-4 w-4" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        </Reveal>

        {/* riwayat & akses cepat */}
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Reveal className="lg:col-span-2">
            <div className="card h-full p-7">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-pink-50 text-pink"><Receipt className="h-5 w-5" /></span>
                  <div>
                    <h3 className="font-bold text-maroon-900">Riwayat Pembayaran</h3>
                    <p className="text-xs text-maroon-900/55">Transaksi membership dan sesi PT yang tercatat di akunmu.</p>
                  </div>
                </div>
                {payments.some((p) => p.orderStatus === 'PENDING') && (
                  <button
                    onClick={handleRefreshPay}
                    disabled={refreshingPay}
                    className="inline-flex items-center gap-1.5 rounded-full border border-maroon-900/15 px-3 py-1.5 text-xs font-semibold text-maroon-900/70 transition hover:border-pink hover:text-pink"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshingPay ? 'animate-spin' : ''}`} /> Cek Status
                  </button>
                )}
              </div>

              {payments.length === 0 ? (
                <div className="grid min-h-[160px] place-items-center text-center">
                  <p className="text-sm text-maroon-900/50">Belum ada riwayat pembayaran.</p>
                </div>
              ) : (
                <ul className="mt-6 divide-y divide-maroon-900/10">
                  {payments.slice(0, 6).map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-4 py-4">
                      <div>
                        <p className="text-sm font-semibold text-maroon-900">{p.label}</p>
                        <p className="text-xs text-maroon-900/50">
                          {formatDateShort(p.date.slice(0, 10))} · {p.method}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-maroon-900">{rupiah(p.amount)}</p>
                        <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2">
                          <span className={`pill ${p.status === 'PAID' ? 'bg-mint-50 text-mint-600' : p.status === 'PENDING' ? 'bg-amber-50 text-amber-700' : 'bg-maroon-900/5 text-maroon-900/55'}`}>{p.status}</span>
                          {p.orderStatus === 'PENDING' && p.redirectUrl && (
                            <a
                              href={p.redirectUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-pink px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-pink-600"
                            >
                              Lanjutkan Bayar <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          {p.orderStatus === 'PENDING' && (
                            <button onClick={() => cancelOrder(p.id)} className="text-[11px] font-semibold text-pink-600 hover:underline">Batalkan</button>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Reveal>

          <Reveal delay={120}>
            <div className="card h-full p-7">
              <h3 className="font-bold text-maroon-900">Akses Cepat</h3>
              <p className="mt-1 text-xs text-maroon-900/55">Informasi dan layanan untuk member.</p>

              <div className="mt-6 grid gap-3">
                <Link to="/#membership" className="group flex items-center justify-between rounded-2xl border border-maroon-900/10 p-4 transition duration-300 hover:-translate-y-0.5 hover:border-pink/40 hover:shadow-md">
                  <span className="flex items-center gap-3">
                    <ShoppingBag className="h-5 w-5 text-pink" />
                    <span>
                      <span className="block text-sm font-bold text-maroon-900">Beli Membership</span>
                      <span className="text-xs text-maroon-900/50">Mulai langganan membership</span>
                    </span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-maroon-900/40 transition group-hover:text-pink" />
                </Link>
                <Link to="/#produk" className="group flex items-center justify-between rounded-2xl border border-maroon-900/10 p-4 transition duration-300 hover:-translate-y-0.5 hover:border-pink/40 hover:shadow-md">
                  <span className="flex items-center gap-3">
                    <Package className="h-5 w-5 text-pink" />
                    <span>
                      <span className="block text-sm font-bold text-maroon-900">Katalog Produk</span>
                      <span className="text-xs text-maroon-900/50">Suplemen dan perlengkapan gym</span>
                    </span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-maroon-900/40 transition group-hover:text-pink" />
                </Link>
              </div>

              <a
                href={waLink(`Halo Aisyah Gym, saya ${user?.name}. Saya mau tanya soal membership.`)}
                target="_blank"
                rel="noreferrer"
                className="group mt-4 flex items-center justify-between rounded-2xl bg-pink-50 p-4 text-sm font-semibold text-pink-600 transition hover:bg-pink hover:text-white"
              >
                <span className="flex items-center gap-2"><MessageCircle className="h-4 w-4" /> Hubungi admin untuk tanya lebih lanjut</span>
                <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          </Reveal>
        </div>

        {/* booking saya */}
        <Reveal className="mt-12">
          <div className="card p-7">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-pink-50 text-pink"><Ticket className="h-5 w-5" /></span>
              <div>
                <h3 className="font-bold text-maroon-900">Booking PT Saya</h3>
                <p className="text-xs text-maroon-900/55">Riwayat booking dan status pembayaran sesi PT.</p>
              </div>
            </div>

            {bookings.length === 0 ? (
              <div className="mt-6 grid min-h-[120px] place-items-center rounded-2xl bg-blush text-center">
                <p className="text-sm text-maroon-900/50">Belum ada booking PT.</p>
              </div>
            ) : (
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-maroon-900/10 text-xs uppercase tracking-wider text-maroon-900/50">
                      <th className="px-4 py-3 font-semibold">Tanggal</th>
                      <th className="px-4 py-3 font-semibold">Jam</th>
                      <th className="px-4 py-3 font-semibold">PT</th>
                      <th className="px-4 py-3 font-semibold">Biaya</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((b) => {
                      const cancellable = b.status === 'BOOKED' && b.date > new Date().toISOString().slice(0, 10)
                      return (
                        <tr key={b.id} className="border-b border-maroon-900/5 transition hover:bg-blush/70">
                          <td className="px-4 py-4 font-semibold text-maroon-900">{formatDateShort(b.date)}</td>
                          <td className="px-4 py-4 text-maroon-900/75">{b.time}</td>
                          <td className="px-4 py-4 text-maroon-900/75">{b.trainer}</td>
                          <td className="px-4 py-4 text-maroon-900/75">{b.paidWith === 'Token PT' ? 'Token PT' : rupiah(b.price || 150000)}</td>
                          <td className="px-4 py-4">
                            <span className={`pill ${statusCls[b.status]}`}>{STATUS_LABEL[b.status]}</span>
                          </td>
                          <td className="px-4 py-4 text-right">
                            {cancellable ? (
                              pendingCancel === b.id ? (
                                <span className="inline-flex gap-2">
                                  <button onClick={async () => { await cancelBooking(b.id); setPendingCancel(null) }} className="rounded-full bg-pink px-3 py-1.5 text-xs font-semibold text-white">Ya, batalkan</button>
                                  <button onClick={() => setPendingCancel(null)} className="rounded-full px-3 py-1.5 text-xs font-semibold text-maroon-900/60 hover:bg-maroon-900/5">Tidak</button>
                                </span>
                              ) : (
                                <button onClick={() => setPendingCancel(b.id)} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-pink-600 transition hover:bg-pink-50">
                                  <Trash2 className="h-3.5 w-3.5" /> Batalkan
                                </button>
                              )
                            ) : (
                              <span className="text-xs text-maroon-900/35">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  )
}
