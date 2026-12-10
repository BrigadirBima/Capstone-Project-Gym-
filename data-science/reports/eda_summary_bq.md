# Ringkasan Exploratory Data Analysis (EDA) & Business Questions - Aisyah GYM Muslimah

**Tanggal Acuan Demo:** `2026-12-15` | **Basis Data:** 14 Tabel Bersih (`data/cleaned/*.csv`)

## 1. Executive KPI Summary
| Indikator KPI Bisnis | Nilai Aktual | Keterangan |
|---|---|---|
| Total Akun Member (USER) | 650 member | 100% wanita Muslimah (anti-PII) |
| Total Transaksi Sukses (PAID) | 3,206 order | Konversi checkout: 76.55% dari 4,188 order |
| Total Pendapatan Kotor (PAID) | Rp 960,915,000 | Average Order Value (AOV): Rp 299,724 |
| Membership Bulanan/Bundling Berjalan | 457 siklus | AKTIF: 370 | AKAN_HABIS (<=7 hari): 87 |
| Total Siklus Historis (KEDALUWARSA) | 1,898 siklus | Basis pelatihan model risiko AI |
| Saldo Token Beredar Saat Ini | 3,635 token | PT_SESSION: 3552 | GYM_DAILY: 83 |
| Tingkat Kehadiran Sesi Private PT | 87.87% | COMPLETED: 3,080 | NO_SHOW: 425 | BOOKED: 168 |
| Delivery Rate Pengingat WhatsApp | 96.27% | SENT: 7,458 | CANCELLED (sudah perpanjang): 1,897 |

## 2. BQ-01 - Kontribusi Pendapatan per Kategori & Paket Pricelist
| category | name | price | trx_count | trx_share_pct | total_revenue | revenue_share_pct |
|---|---|---|---|---|---|---|
| BUNDLING | Paket Bundling A (1 Bulan + 3x PT) | 400000 | 525 | 16.38 | 210000000 | 21.85 |
| BUNDLING | Paket Bundling B (1 Bulan + 6x PT) | 645000 | 291 | 9.08 | 187695000 | 19.53 |
| GYM_REGULER | Member Bulanan Reguler | 150000 | 1242 | 38.74 | 186300000 | 19.39 |
| BUNDLING | Paket Bundling C (1 Bulan + 9x PT) | 895000 | 171 | 5.33 | 153045000 | 15.93 |
| BUNDLING | Paket Bundling D (1 Bulan + 12x PT) | 1100000 | 126 | 3.93 | 138600000 | 14.42 |
| PT_TOPUP | Program PT 3x | 270000 | 175 | 5.46 | 47250000 | 4.92 |
| PT_TOPUP | Private PT Satuan (1x) | 90000 | 325 | 10.14 | 29250000 | 3.04 |
| GYM_REGULER | Gym Harian (Mandiri / No PT) | 25000 | 351 | 10.95 | 8775000 | 0.91 |

## 3. BQ-02 - Preferensi Metode Payment Gateway (Transaksi PAID)
| method | trx_count | trx_share_pct | total_revenue | avg_amount |
|---|---|---|---|---|
| QRIS | 1078 | 33.62 | 325080000 | 301558.44 |
| VA_BCA | 643 | 20.06 | 200445000 | 311734.06 |
| EWALLET_GOPAY | 467 | 14.57 | 137315000 | 294036.4 |
| VA_BRI | 379 | 11.82 | 118290000 | 312110.82 |
| EWALLET_OVO | 347 | 10.82 | 96035000 | 276757.93 |
| VA_MANDIRI | 292 | 9.11 | 83750000 | 286815.07 |

## 4. BQ-03 - Faktor Pembeda Risiko Keterlambatan Perpanjangan
| Segmen Perilaku | Late_or_Churn_Pct | N_Siklus |
|---|---|---|
| Paket: BUNDLING | 21.78 | 900 |
| Paket: GYM_REGULER | 38.98 | 998 |
| Order Gagal: Tidak Ada | 14.92 | 724 |
| Order Gagal: >= 1x | 40.63 | 1174 |
| PT NO_SHOW: Tidak Ada | 32.2 | 1177 |
| PT NO_SHOW: >= 1x | 28.57 | 721 |

## 5. BQ-04 - Performa & Tingkat Kehadiran Private PT per Pelatih Wanita
| name | COMPLETED | NO_SHOW | CANCELLED | BOOKED | Total_Booking | Completion_Rate_Pct |
|---|---|---|---|---|---|---|
| Khadijah Nurhaliza | 1027 | 141 | 165 | 56 | 1389 | 87.93 |
| Nadia Rahmawati | 1032 | 145 | 193 | 56 | 1426 | 87.68 |
| Salsabila Putri | 1021 | 139 | 158 | 56 | 1374 | 88.02 |

## 6. BQ-05 - Efektivitas Pengingat WhatsApp per Tipe
| type | SENT | CANCELLED | FAILED | Total | Delivery_Rate_Pct |
|---|---|---|---|---|---|
| H7 | 1889 | 0 | 84 | 1973 | 95.74 |
| H5 | 1888 | 0 | 69 | 1957 | 96.47 |
| H2 | 1429 | 458 | 38 | 1925 | 97.41 |
| H0 | 565 | 1313 | 20 | 1898 | 96.58 |
| PT_SESSION | 820 | 126 | 37 | 983 | 95.68 |
| PAYMENT | 867 | 0 | 41 | 908 | 95.48 |

## 7. Insight Bisnis & Rekomendasi Operasional Utama
1. **Paket Bundling sebagai Penopang Utama Omzet:** Paket kategori `BUNDLING` (Paket A-D) menyumbang porsi pendapatan terbesar sekaligus memiliki tingkat keterlambatan/berhenti lebih rendah (~21,8%) dibanding `GYM_REGULER` (~39,0%).
2. **Sinyal Dini Keraguan Checkout:** Member yang pernah mengalami order `EXPIRED` atau `CANCELLED` memiliki kecenderungan telat memperpanjang/berhenti **2,7x lebih tinggi** (40,6% vs 14,9%) dibanding member tanpa riwayat gagal bayar, sehingga efektif dijadikan pemicu tindak lanjut lebih awal.
3. **Optimasi Jadwal Pelatih & Pengingat H-1 PT:** Kepadatan sesi Private PT terkonsentrasi pada jam pulang kerja (`16:00-19:00`) di hari Senin-Sabtu, sementara pengingat otomatis `PT_SESSION` menjaga tingkat kehadiran di atas 87% dan `BR-10` otomatis membatalkan 1.897 pengingat perpanjangan bagi member yang sudah membayar lebih awal.
