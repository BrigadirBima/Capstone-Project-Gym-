import PtScheduler from '../components/PtScheduler.jsx'
import Reveal from '../components/Reveal.jsx'

export default function JadwalSection() {
  return (
    <section id="jadwal" className="pattern-plus scroll-mt-20 border-t border-maroon-900/10 bg-white py-24">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <Reveal>
          <p className="eyebrow">Booking sesi coaching (1 jam – 1 jam 30 menit)</p>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-maroon-900 md:text-5xl">Kalender jadwal PT & token</h2>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-maroon-900/60">
            Janjian minimal <b>H-1</b>. Pilih pelatih yang diinginkan dan tukarkan <b>1 Token PT</b>. Slot yang sudah dibooking otomatis terkunci.
          </p>
        </Reveal>
        <Reveal className="mt-12">
          <PtScheduler from="/#jadwal" />
        </Reveal>
      </div>
    </section>
  )
}
