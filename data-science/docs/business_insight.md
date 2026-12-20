# Business Insights – Aisyah GYM Muslimah

**Proyek:** Aisyah Gym Management & Smart Reminder System (Tim Capstone A26-CS067)

**Basis Data:** 14 Tabel Bersih (`data/cleaned/*.csv`) | **Tanggal Acuan Demo:** `2026-12-15`

**Sumber Analisis:** `notebooks/03_eda_business_bq.ipynb` & `reports/eda_summary_bq.md`

## 1. Pendahuluan & Tujuan Analisis

Dokumen ini menyajikan hasil *Exploratory Data Analysis* (EDA) serta rekomendasi bisnis operasional dari ekosistem data keanggotaan **Aisyah GYM Muslimah**. Analisis dilakukan terhadap **14 tabel relasional bersih** (berbasis karakteristik operasional 210 anggota dan 8 paket resmi UMKM dengan dataset sintetis terkalibrasi anti-PII, `SEED=42`) untuk menjawab lima pertanyaan bisnis (*Business Questions* `BQ-01` s.d. `BQ-05`) terkait:

1. Kinerja pendapatan bulanan serta kontribusi omzet kategori `GYM_REGULER`, `PT_TOPUP`, dan `BUNDLING` (Paket A–D).
2. Preferensi metode *Payment Gateway* dan tingkat konversi status *checkout* (`PAID`, `EXPIRED`, `CANCELLED`, `PENDING`).
3. Distribusi status keanggotaan, pola selisih hari perpanjangan (*renewal gap*), dan faktor pembeda member tepat waktu vs terlambat/berhenti.
4. Mutasi buku besar token (`GYM_DAILY` & `PT_SESSION`), beban serta kehadiran sesi *Private PT* per pelatih wanita, dan kepadatan jadwal studio.
5. Efektivitas pengiriman pengingat WhatsApp (`H7`, `H5`, `H2`, `H0`, `PT_SESSION`, `PAYMENT`) serta sebaran kategori risiko AI (`RENDAH`, `SEDANG`, `TINGGI`).

## 2. Ringkasan KPI Bisnis & Pemetaan Dasbor Web (per `2026-12-15`)

Untuk menjaga tampilan aplikasi tetap ringkas dan ramah bagi operasional harian admin UMKM, metrik di bawah ini dipisahkan menjadi dua cakupan: **KPI Dasbor Web (MVP)** yang tayang langsung secara *real-time* di antarmuka Admin React.js (`Dashboard`, `Laporan`, `Transaksi`, `Member`, `Booking PT`, `Pengingat WA`), serta **Metrik Evaluasi EDA** yang digunakan sebagai pendalaman analisis strategis.

| Indikator KPI Bisnis | Nilai Aktual (EDA) | Cakupan Tampilan | Keterangan & Implementasi |
| :--- | :---: | :---: | :--- |
| Total Akun Member (`USER`) | **650 member** | **KPI Dasbor Web (MVP)** | 100% wanita Muslimah (bebas PII; + 2 akun `ADMIN`). Tampil di `Dashboard` (*Donut chart*) & `Member`. |
| Membership Berjalan | **457 siklus** | **KPI Dasbor Web (MVP)** | `AKTIF`: **370** \| `AKAN_HABIS` ($\le 7$ hari): **87**. Tampil sebagai kartu KPI & *Donut chart* interaktif di `Dashboard`. |
| Total Pendapatan Kotor (`PAID`) | **Rp 960.915.000** | **KPI Dasbor Web (MVP)** | Tampil pada kartu KPI, grafik 14 hari (`Dashboard`), grafik 6 bulan & komposisi kategori (`Laporan`), serta `Transaksi`. |
| Total Transaksi Sukses (`PAID`) | **3.206 order** | **KPI Web + Evaluasi EDA** | Jumlah transaksi lunas tampil di `Transaksi`; **Konversi *checkout* (76,55% dari 4.188 order)** & **AOV (Rp 299.724)** sebagai metrik EDA. |
| Tingkat Kehadiran Sesi *Private PT* | **87,87%** | **KPI Web + Evaluasi EDA** | Rekap status per trainer (`COMPLETED`: 3.080, `NO_SHOW`: 425, `BOOKED`: 168, `CANCELLED`: 516) tampil di `Laporan` & `Booking PT`; persentase agregat sebagai metrik EDA. |
| Total Siklus Historis (`KEDALUWARSA`) | **1.898 siklus** | **KPI Web + Evaluasi EDA** | Status `KEDALUWARSA` tampil di kartu KPI `Dashboard`; riwayat 1.898 siklus menjadi basis pelatihan model risiko AI. |
| Skor & Tier Risiko AI | **65,3% / 21,6% / 13,1%** | **KPI Web + Evaluasi EDA** | Skor (%) & tier risiko tiap member tampil di tabel prioritas `Dashboard`, `Member`, & `Pengingat WA`; distribusi agregat (`RENDAH`/`SEDANG`/`TINGGI`) sebagai metrik EDA. |
| *Delivery Rate* Pengingat WhatsApp | **96,27%** | **KPI Web + Evaluasi EDA** | Status kirim per pesan (`SENT`: 7.458, `FAILED`: 289, `CANCELLED` BR-10: 1.897) tampil di `Pengingat WA`; *delivery rate* agregat sebagai metrik EDA. |
| Saldo Token Beredar Saat Ini | **3.635 token** | **Detail Web + Evaluasi EDA** | `PT_SESSION`: **3.552** \| `GYM_DAILY`: **83** (sinkron 100% dengan *ledger*). Saldo tampil per individu member di `Member`; total agregat seluruh gym sebagai metrik EDA. |

**Statistik Deskriptif Ringkas (Evaluasi EDA):**

* **Nominal Pembayaran Lunas (`payments.amount`, $n = 3.206$):** rata-rata **Rp 299.724**, standar deviasi **Rp 279.315**, minimum **Rp 25.000** (*Gym Harian*), kuartil 25% & median **Rp 150.000** (*Member Bulanan Reguler*), kuartil 75% **Rp 400.000** (*Paket Bundling A*), maksimum **Rp 1.100.000** (*Paket Bundling D*).
* **Skor Probabilitas Risiko AI (`risk_predictions.score`, $n = 1.985$):** rata-rata **0,25**, standar deviasi **0,21**, minimum **0,01**, kuartil 25% **0,07**, median **0,18**, kuartil 75% **0,41**, maksimum **0,85**.

## 3. Matriks Ringkasan Business Questions (`BQ-01` – `BQ-05`)

| Kode | Pertanyaan Bisnis | Temuan Kunci |
| :---: | :--- | :--- |
| **BQ-01** | Tren pendapatan bulanan & kontribusi kategori paket | Kategori **`BUNDLING` (Paket A–D)** mendominasi **71,74%** total omzet (**Rp 689,34 juta** dari 1.113 transaksi), dengan puncak pendapatan bulanan pada **Oktober 2026 (Rp 185,09 juta)**. |
| **BQ-02** | Preferensi metode *Payment Gateway* & konversi *checkout* | **QRIS** menjadi metode terpopuler (**33,62%** transaksi; **Rp 325,08 juta**), diikuti **VA BCA (20,06%)**. Konversi *checkout* tertinggi pada `PT_TOPUP` (**91,41%**) dan terendah pada `GYM_REGULER` (**72,84%**). |
| **BQ-03** | Status keanggotaan, *renewal gap*, & faktor risiko telat/berhenti | Dari 1.898 siklus historis, **69,18%** tepat waktu dan **30,82%** terlambat/berhenti (**25,03%** telat; **5,80%** berhenti). Member dengan riwayat order gagal (`EXPIRED`/`CANCELLED`) memiliki risiko $2,72\times$ **lebih tinggi** (**40,63%** vs **14,92%**). |
| **BQ-04** | Utilisasi token, beban pelatih wanita, & kepadatan jadwal PT | Total saldo beredar **3.635 token** seimbang penuh dengan 6.966 baris mutasi. Beban 3 pelatih wanita aktif merata (~1.374–1.426 *booking*) dengan kehadiran **87,68%–88,02%**. Hari Minggu **0 sesi** (patuh aturan libur `BR-07`). |
| **BQ-05** | Efektivitas pengingat WhatsApp & distribusi skor risiko AI | *Delivery rate* WA mencapai **95,48%–97,41%** di semua tipe pengingat. Aturan `BR-10` mencegah **1.897** pesan tidak perlu (1.771 *renewal* `H2`/`H0` + 126 `PT_SESSION`). Sebaran risiko AI: **65,34%** `RENDAH`, **21,56%** `SEDANG`, **13,10%** `TINGGI`. |

## 4. Hasil Exploratory Data Analysis (Detail per BQ)

### 4.1 BQ-01 — Tren Pendapatan Bulanan & Kontribusi Kategori Paket

Pendapatan tumbuh konsisten sejak fase awal Maret 2026 (Rp 0,70 juta) hingga memuncak pada **Oktober 2026 sebesar Rp 185,09 juta** (650 transaksi) dan **November 2026 sebesar Rp 178,32 juta** (591 transaksi). Nilai Desember 2026 sebesar Rp 106,85 juta merupakan pencatatan parsial hingga tanggal acuan `2026-12-15`.

**Kontribusi per Kategori:**

* **`BUNDLING`:** 1.113 transaksi | **Rp 689.340.000** (**71,74%** omzet)
* **`GYM_REGULER`:** 1.593 transaksi | **Rp 195.075.000** (**20,30%** omzet)
* **`PT_TOPUP`:** 500 transaksi | **Rp 76.500.000** (**7,96%** omzet)

**Performa 8 Paket Pricelist Resmi:**

| Kategori | Nama Paket | Harga (Rp) | Transaksi | Porsi Trx (%) | Total Pendapatan (Rp) | Porsi Omzet (%) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `BUNDLING` | Paket Bundling A (1 Bulan + 3x PT) | 400.000 | 525 | 16,38% | 210.000.000 | **21,85%** |
| `BUNDLING` | Paket Bundling B (1 Bulan + 6x PT) | 645.000 | 291 | 9,08% | 187.695.000 | **19,53%** |
| `GYM_REGULER` | Member Bulanan Reguler | 150.000 | 1.242 | **38,74%** | 186.300.000 | **19,39%** |
| `BUNDLING` | Paket Bundling C (1 Bulan + 9x PT) | 895.000 | 171 | 5,33% | 153.045.000 | 15,93% |
| `BUNDLING` | Paket Bundling D (1 Bulan + 12x PT) | 1.100.000 | 126 | 3,93% | 138.600.000 | 14,42% |
| `PT_TOPUP` | Program PT 3x | 270.000 | 175 | 5,46% | 47.250.000 | 4,92% |
| `PT_TOPUP` | Private PT Satuan (1x) | 90.000 | 325 | 10,14% | 29.250.000 | 3,04% |
| `GYM_REGULER` | Gym Harian (Mandiri / No PT) | 25.000 | 351 | 10,95% | 8.775.000 | 0,91% |

*Catatan:* Meskipun *Member Bulanan Reguler* mencetak volume transaksi terbesar (**38,74%**), kontribusi omzet terbesar justru ditopang oleh *Paket Bundling A* (**21,85%**) dan *Paket Bundling B* (**19,53%**).

### 4.2 BQ-02 — Metode Payment Gateway & Funnel Konversi Checkout

**Preferensi Metode Pembayaran (`PAID`, $n = 3.206$):**

| Metode Pembayaran | Jumlah Trx | Porsi Trx (%) | Total Pendapatan (Rp) | Rata-rata Nominal (Rp) |
| :--- | :---: | :---: | :---: | :---: |
| `QRIS` | 1.078 | **33,62%** | 325.080.000 | 301.558 |
| `VA_BCA` | 643 | **20,06%** | 200.445.000 | 311.734 |
| `EWALLET_GOPAY` | 467 | 14,57% | 137.315.000 | 294.036 |
| `VA_BRI` | 379 | 11,82% | 118.290.000 | 312.111 |
| `EWALLET_OVO` | 347 | 10,82% | 96.035.000 | 276.758 |
| `VA_MANDIRI` | 292 | 9,11% | 83.750.000 | 286.815 |

**Funnel Status Checkout per Kategori Paket ($n = 4.188$ order):**

| Kategori | `PAID` (%) | `EXPIRED` (%) | `CANCELLED` (%) | `PENDING` (%) |
| :--- | :---: | :---: | :---: | :---: |
| `PT_TOPUP` | **91,41%** | 4,57% | 3,47% | 0,55% |
| `BUNDLING` | **76,55%** | 11,21% | 12,10% | 0,14% |
| `GYM_REGULER` | **72,84%** | 14,49% | 12,53% | 0,14% |

Secara keseluruhan, terdapat **974 order gagal/batal** (`505 EXPIRED` dan `469 CANCELLED`, atau **23,26%** dari seluruh order). Tingkat pembatalan tertinggi terjadi pada kategori `GYM_REGULER` (**27,02%** gabungan `EXPIRED` + `CANCELLED`).

### 4.3 BQ-03 — Pola Perpanjangan Membership & Faktor Risiko Keterlambatan

Dari **1.898 siklus historis** sebelum `2026-12-15`:

* **Tepat Waktu ($\le 0$ hari):** 1.313 siklus (**69,18%**), dengan jeda perpanjangan antara $-2$ hingga $0$ hari (median $-1$ hari).
* **Terlambat Perpanjang ($> 0$ hari):** 475 siklus (**25,03%**), dengan jeda keterlambatan antara $2$ hingga $25$ hari (median **9 hari**, rata-rata **9,87 hari**).
* **Berhenti / Churn:** 110 siklus (**5,80%**).
* **Total Target Positif (Telat/Berhenti):** 585 siklus (**30,82%**).

Pada tanggal acuan `2026-12-15`, terdapat **57 member** yang tepat berada pada titik jadwal pengingat utama: `H-7` (**12**), `H-5` (**12**), `H-2` (**15**), dan `H-0` (**18**).

**Laju Keterlambatan / Berhenti Berdasarkan Segmen Perilaku:**

| Segmen Perilaku | Laju Telat / Berhenti (%) | Jumlah Siklus ($n$) |
| :--- | :---: | :---: |
| Paket: `BUNDLING` | **21,78%** | 900 |
| Paket: `GYM_REGULER` | **38,98%** | 998 |
| Order Gagal (`EXPIRED`/`CANCELLED`): Tidak Ada | **14,92%** | 724 |
| Order Gagal (`EXPIRED`/`CANCELLED`): $\ge 1\times$ | **40,63%** | 1.174 |
| PT `NO_SHOW`: Tidak Ada | 32,20% | 1.177 |
| PT `NO_SHOW`: $\ge 1\times$ | 28,57% | 721 |

*Catatan Analitis:* Member dengan riwayat order gagal menunjukkan rasio keterlambatan/berhenti $2,72\times$ **lebih tinggi** (`40,63%` vs `14,92%`), sedangkan pemegang paket `GYM_REGULER` hampir $1,8\times$ **lebih rentan** dibanding `BUNDLING` (`38,98%` vs `21,78%`). Adapun angka `PT NO_SHOW >= 1x` yang tampak lebih rendah (`28,57%` vs `32,20%`) disebabkan oleh komposisi segmen (*confounding*): seluruh member yang bisa mengalami `NO_SHOW` adalah pengguna layanan PT (`BUNDLING`/`PT_TOPUP`) yang secara dasar memiliki tingkat retensi jauh lebih tinggi dibanding `GYM_REGULER`.

### 4.4 BQ-04 — Utilisasi Token, Beban Pelatih Wanita & Kepadatan Jadwal PT

**Mutasi Buku Besar Token (`token_transactions`, 6.966 baris):**

* `PURCHASE`: 1.964 mutasi (`+7.573` token)
* `BOOKING_PT`: 4.189 mutasi (`-4.189` token)
* `REFUND_CANCEL`: 529 mutasi (`+529` token)
* `REDEEM_GYM_DAILY`: 281 mutasi (`-281` token)
* `ADMIN_ADJUSTMENT`: 3 mutasi (`+3` token)
* **Saldo Bersih Total:** `3.635` token — **100% sinkron** dengan penjumlahan kolom `tokens.balance`.

**Performa & Kehadiran Sesi *Private PT* per Pelatih Wanita Aktif (3 aktif dari 4 terdaftar):**

| Nama Pelatih | `COMPLETED` | `NO_SHOW` | `CANCELLED` | `BOOKED` | Total Booking | *Completion Rate* (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Salsabila Putri | 1.021 | 139 | 158 | 56 | 1.374 | **88,02%** |
| Khadijah Nurhaliza | 1.027 | 141 | 165 | 56 | 1.389 | **87,93%** |
| Nadia Rahmawati | 1.032 | 145 | 193 | 56 | 1.426 | **87,68%** |

*(Pelatih ke-4, Maryam Anjani, berstatus `is_active = False` sehingga tidak menerima jadwal baru.)*

**Pola Kepadatan Jadwal Studio (`3.673` sesi aktif `COMPLETED`/`NO_SHOW`/`BOOKED`):**

* Beban terdistribusi seimbang antara sesi pagi **`08:00–11:00` (1.836 sesi)** dan sesi sore **`16:00–19:00` (1.837 sesi)**, dengan puncak ringan pada pukul `10:00` (470 sesi), `16:00` (464 sesi), dan `17:00` (462 sesi).
* Hari operasional Senin–Sabtu melayani `597–631` sesi/hari (tertinggi Senin `630` & Selasa `631`), sementara **hari Minggu tercatat `0` sesi** sesuai aturan libur studio (`BR-07`).

### 4.5 BQ-05 — Efektivitas Pengingat WhatsApp & Distribusi Skor Risiko AI

**Status Pengiriman Pengingat WhatsApp (`reminder_logs`, $n = 9.644$):**

| Tipe Pengingat | `SENT` | `CANCELLED` | `FAILED` | Total | *Delivery Rate* (%) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `H7` | 1.889 | 0 | 84 | 1.973 | 95,74% |
| `H5` | 1.888 | 0 | 69 | 1.957 | 96,47% |
| `H2` | 1.429 | 458 | 38 | 1.925 | **97,41%** |
| `H0` | 565 | 1.313 | 20 | 1.898 | 96,58% |
| `PT_SESSION` | 820 | 126 | 37 | 983 | 95,68% |
| `PAYMENT` | 867 | 0 | 41 | 908 | 95,48% |

**Distribusi Prediksi Risiko AI Historis (`risk_predictions`, $n = 1.985$):**

| Tier Risiko | Jumlah | Proporsi (%) | Rata-rata Skor | Rentang Skor |
| :---: | :---: | :---: | :---: | :---: |
| `RENDAH` | 1.297 | **65,34%** | 0,1117 | `0,0100 – 0,3000` |
| `SEDANG` | 428 | **21,56%** | 0,4248 | `0,3009 – 0,5496` |
| `TINGGI` | 260 | **13,10%** | 0,6422 | `0,5500 – 0,8494` |

Aturan pembatalan otomatis `BR-10` berhasil menekan **1.897 pesan tidak perlu** (**1.771** pengingat perpanjangan `H2`/`H0` untuk member yang sudah memperpanjang lebih awal + **126** pengingat `PT_SESSION` untuk sesi yang dibatalkan), sehingga mencegah *spam* ke pelanggan.

## 5. Daftar Visualisasi Data (EDA)

Seluruh grafik hasil notebook `03_eda_business_bq.ipynb` tersimpan di direktori `reports/figures eda/`:

| No. | Pertanyaan Bisnis | Nama Visualisasi | Lokasi File |
| :---: | :---: | :--- | :--- |
| 1 | `BQ-01` | Tren Pendapatan Bulanan & Kontribusi 8 Paket Pricelist | `../reports/figures eda/eda_bq01_revenue_by_plan.png` |
| 2 | `BQ-02` | Distribusi Metode Payment Gateway & Funnel Checkout | `../reports/figures eda/eda_bq02_payment_funnel.png` |
| 3 | `BQ-03` | Distribusi *Renewal Gap* & Faktor Risiko Keterlambatan | `../reports/figures eda/eda_bq03_renewal_churn_patterns.png` |
| 4 | `BQ-04` | Beban Sesi PT per Pelatih Wanita & Heatmap Hari × Jam | `../reports/figures eda/eda_bq04_pt_token_heatmap.png` |
| 5 | `BQ-05` | Status Pengiriman WA Reminder & Distribusi Skor Risiko AI | `../reports/figures eda/eda_bq05_reminder_ai_risk.png` |

## 6. Business Insights & Rekomendasi Operasional

1. **Dorong *Upselling* dari `GYM_REGULER` ke `BUNDLING` (Paket A & B):**
   Kategori `BUNDLING` menyumbang **71,74% omzet** sekaligus menunjukkan laju keterlambatan/berhenti jauh lebih rendah (**21,78%** vs **38,98%** pada `GYM_REGULER`). Admin disarankan menawarkan promo transisi (*upgrade*) dari *Member Bulanan Reguler* ke *Paket Bundling A (3x PT)* saat masa aktif memasuki `H-7` atau `H-5`.
2. **Intervensi Dini pada Member dengan Riwayat Order `EXPIRED` / `CANCELLED`:**
   Riwayat gagal *checkout* merupakan sinyal dini terkuat keterlambatan perpanjangan (**40,63%** vs **14,92%**, atau $2,72\times$ **lebih tinggi**), sementara tingkat kegagalan *checkout* `GYM_REGULER` mencapai **27,02%**. Sistem *Smart Reminder* perlu memprioritaskan pesan tindak lanjut singkat berisi tautan **QRIS** (metode terpopuler, **33,62%**) bagi order yang belum dibayar sebelum masa berlaku habis.
3. **Prioritaskan Tindak Lanjut Berbasis 3 Tier Risiko AI:**
   Dengan **87 member** berstatus `AKAN_HABIS` (termasuk **57 member** pada jadwal `H-7/H-5/H-2/H-0`) dan **13,10%** siklus berada di tier `TINGGI`, admin dan *Smart Reminder* Gemini API dapat membedakan intensitas komunikasi: pengingat sopan ringan untuk `RENDAH`, pengingat terarah untuk `SEDANG`, dan tindak lanjut personal lebih awal (`H-7` & `H-5`) untuk `TINGGI`.
4. **Pertahankan Mekanisme *Anti-Spam* `BR-10` & *Retry* untuk Pesan `FAILED`:**
   Aturan `BR-10` terbukti efektif membatalkan **1.897** pengingat yang tidak lagi relevan. Untuk **289 log `FAILED`** (~3,73% dari pengiriman aktif), sistem Back-End perlu mempertahankan mekanisme *retry* terjadwal agar pengingat krusial `H-2` dan `H-0` tidak terlewat.
5. **Jaga Keseimbangan Beban Pelatih & Pantau Saldo Token Beredar:**
   Beban tiga pelatih wanita aktif saat ini seimbang (~87,7%–88,0% kehadiran) pada blok pagi (`08:00–11:00`) dan sore (`16:00–19:00`). Dengan saldo **`PT_SESSION` beredar sebesar 3.552 token**, admin dapat memanfaatkan pengingat `PT_SESSION` dan rekomendasi jadwal slot senggang untuk mendorong pemakaian token agar keterikatan member tetap tinggi.

> **Catatan Keterbatasan:** Seluruh temuan dan rekomendasi di atas bersifat analitis berdasarkan dataset sintetis terkalibrasi (`SEED=42`) yang meniru karakteristik operasional UMKM Aisyah Gym dan bukan merupakan pembuktian hubungan sebab-akibat kausal. Evaluasi ulang dan kalibrasi direkomendasikan setelah data transaksi riil multi-siklus terkumpul di sistem produksi.

## 7. Kesimpulan

Hasil EDA terhadap 14 tabel bersih Aisyah GYM Muslimah berhasil menjawab seluruh lima pertanyaan bisnis (`BQ-01` s.d. `BQ-05`) serta memvalidasi tiga pijakan utama pengembangan fitur aplikasi dan model AI: **(1)** paket `BUNDLING` menjadi penopang utama omzet sekaligus retensi; **(2)** riwayat gagal *checkout* (`EXPIRED`/`CANCELLED`) dan kategori `GYM_REGULER` merupakan indikator utama risiko keterlambatan perpanjangan; serta **(3)** integrasi prediksi risiko 3 tier dengan pengingat WhatsApp otomatis beraturan `BR-10` memberikan alur retensi yang terukur, efisien, dan bebas *spam* bagi operasional Aisyah Gym.