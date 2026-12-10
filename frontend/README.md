# Aisyah Gym Muslimah – Frontend Gabungan (User + Admin)

React + Vite + Tailwind CSS (v3). Satu project berisi:
- **User/Member**: beranda, paket membership (A–D), jadwal PT dengan token, dashboard member
- **Admin**: dashboard, member & token, paket layanan, trainer & jadwal, booking PT, transaksi, pengingat WA & risiko, laporan

## Menjalankan
```bash
npm install
npm run dev      # development (http://localhost:5173)
npm run build    # production build -> dist/
```

## Akun demo
- Member (login pakai nomor HP): `081200000001` / `demo1234`, atau `082140981123` / `member123` (Ayu Lestari, saldo token PT 5)
- Admin: `/admin/login` dengan `admin` / `admin123`

## Rute
- `/` beranda · `/member/paket` paket membership · `/jadwal` jadwal PT & token
- `/login`, `/register`, `/member` dashboard member
- `/admin/login`, `/admin/*` admin space

## Alur token
- **Token PT**: dari Paket A–D (3/6/9/12 sesi) atau top-up PT. 1 sesi (90 menit) = 1 token. Booking minimal H-1.
- **Token membership harian**: dari Gym Harian (+1). Paket bulanan/bundling bersifat unlimited.
- Booking, pembelian, dan aksi admin memakai satu store (sinkron antar tab lewat localStorage).

## Sebelum produksi
- `src/lib/data.js` → `WA_NUMBER`, `BRAND_NAME`
- `src/lib/seed.js` → paket, trainer, dan data contoh
- Login, pembayaran, WhatsApp, dan Midtrans masih simulasi. Perlu backend untuk produksi.
- `src/assets/supplements.jpg` → ganti dengan foto berlisensi (stock photo dengan watermark)
