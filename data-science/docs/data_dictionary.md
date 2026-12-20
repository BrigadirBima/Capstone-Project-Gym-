# Data Dictionary (SSOT v2.0) – Aisyah GYM Muslimah

**Proyek:** Aisyah Gym Management & Smart Reminder System (Tim Capstone A26-CS067)  
**Cakupan:** Dataset ML (`model_ready.csv` — 17 Kolom), Fitur Turunan (`DomainFeatureBuilder`), dan 14 Tabel Operasional (`data/cleaned/*.csv`)  
**Tanggal Acuan Demo:** `2026-12-15` | **Kebijakan Privasi:** Anti-PII (Sintetis Terkalibrasi, `SEED=42`)

---

## 1. Ringkasan Dataset & Pembagian Data (*Splits*)

Dataset pelatihan model klasifikasi risiko keterlambatan perpanjangan (`data/processed/model_ready.csv`) dibangun secara kronologis dari **1.898 siklus keanggotaan historis (`KEDALUWARSA`)** sebelum `2026-12-15`. Pembagian data dilakukan menggunakan **`StratifiedGroupKFold` berbasis `user_ref`** untuk menjamin **0 irisan pengguna** (*zero data leakage*) antar partisi:

| File Partisi | Jumlah Baris | Proporsi | Tujuan Penggunaan |
| :--- | :---: | :---: | :--- |
| `data/splits/train.csv` | **1.338** | 70,50% | Pelatihan model & *cross-validation* |
| `data/splits/val.csv` | **291** | 15,33% | Pemilihan model kandidat & *hyperparameter tuning* |
| `data/splits/test.csv` | **269** | 14,17% | Evaluasi akhir (*held-out test set*, `TC-06`) |
| **Total (`model_ready.csv`)** | **1.898** | **100,00%** | **69,18% Tepat Waktu (`0`) vs 30,82% Telat/Berhenti (`1`)** |

---

## 2. Kamus Data Dataset ML (`model_ready.csv` — 17 Kolom SSOT v2.0)

Dataset siap model terdiri dari **1 kolom identitas non-PII**, **15 fitur input kontrak API (`POST /predict-risk`)**, dan **1 kolom target biner**:

| No. | Nama Kolom | Tipe Data | Peran | Rentang / Nilai Valid | Sumber & Penjelasan |
| :---: | :--- | :---: | :---: | :--- | :--- |
| 1 | `user_ref` | `string` | Identifier | Format anonim (non-PII) | Referensi unik member tanpa PII; dipakai sebagai *group key* anti-*data leakage* dan tidak dimasukkan sebagai fitur latih. |
| 2 | `days_to_expiry` | `int` | Fitur Input (1) | $\ge 0$ (umumnya `0`, `2`, `5`, `7`) | Sisa hari menuju tanggal berakhirnya siklus keanggotaan (`end_date`) saat evaluasi/inferensi dilakukan. |
| 3 | `plan_category` | `string` | Fitur Input (2) | `GYM_REGULER`, `BUNDLING` | Kategori paket keanggotaan bulanan/bundling yang sedang berjalan (`membership_plans.category`). |
| 4 | `plan_price` | `int` | Fitur Input (3) | `150000` – `1100000` (Rp) | Harga resmi paket yang sedang aktif (`membership_plans.price`). |
| 5 | `renewal_count` | `int` | Fitur Input (4) | $\ge 0$ | Jumlah siklus keanggotaan sebelumnya yang telah diselesaikan member secara kronologis. |
| 6 | `previous_late_renewal_count` | `int` | Fitur Input (5) | $\ge 0$ | Jumlah riwayat keterlambatan perpanjangan (`next_start_date > end_date`) pada siklus-siklus sebelumnya. |
| 7 | `avg_renewal_gap_days` | `float` | Fitur Input (6) | Bilangan riil (hari) | Rata-rata selisih hari antara tanggal berakhir siklus sebelumnya dan tanggal mulai siklus berikutnya (`0.0` untuk member baru). |
| 8 | `failed_or_expired_orders_count` | `int` | Fitur Input (7) | $\ge 0$ | Total riwayat order berstatus `EXPIRED` atau `CANCELLED` milik member sebelum titik evaluasi (`orders`). |
| 9 | `last_payment_method` | `string` | Fitur Input (8) | `QRIS`, `VA_BCA`, `VA_BRI`, `VA_MANDIRI`, `EWALLET_GOPAY`, `EWALLET_OVO` | Metode *Payment Gateway* terakhir yang digunakan member pada transaksi berstatus `PAID` (`payments.method`). |
| 10 | `pt_topup_count` | `int` | Fitur Input (9) | $\ge 0$ | Jumlah transaksi pembelian tambahan kategori `PT_TOPUP` (`Program PT 3x` / `Private PT Satuan 1x`) yang telah lunas. |
| 11 | `pt_tokens_balance` | `int` | Fitur Input (10) | $\ge 0$ | Saldo token `PT_SESSION` yang dimiliki member pada saat evaluasi (`tokens.balance`). |
| 12 | `pt_sessions_completed` | `int` | Fitur Input (11) | $\ge 0$ | Jumlah sesi *Private PT* berstatus `COMPLETED` yang telah diikuti member (`pt_bookings`). |
| 13 | `pt_sessions_noshow` | `int` | Fitur Input (12) | $\ge 0$ | Jumlah sesi *Private PT* berstatus `NO_SHOW` (tidak hadir tanpa pembatalan) (`pt_bookings`). |
| 14 | `pt_sessions_cancelled` | `int` | Fitur Input (13) | $\ge 0$ | Jumlah sesi *Private PT* berstatus `CANCELLED` (`pt_bookings`). |
| 15 | `gym_daily_access_count` | `int` | Fitur Input (14) | $\ge 0$ | Jumlah riwayat penukaran akses harian gym (`gym_daily_accesses`). |
| 16 | `reminder_sent_count` | `int` | Fitur Input (15) | $\ge 0$ | Jumlah log pengingat WhatsApp berstatus `SENT` yang pernah diterima member sebelumnya (`reminder_logs`). |
| 17 | `renewed_after_expiry` | `int` | **Target** | `0` atau `1` | **`0`** = Perpanjang tepat waktu ($\le 0$ hari); **`1`** = Terlambat perpanjang ($> 0$ hari) atau berhenti (*churn*). |

> **Pemetaan Output Model (`POST /predict-risk`):** Probabilitas kelas `1` ($p \in [0, 1]$) dikalibrasi menjadi 3 tingkat risiko: **`RENDAH`** ($p \le 0,30$), **`SEDANG`** ($0,30 < p < 0,55$), dan **`TINGGI`** ($p \ge 0,55$).

---

## 3. Fitur Turunan (`DomainFeatureBuilder` — 7 Fitur)

Dihitung otomatis di dalam *pipeline* pemodelan (`models/feature_transformer.py`) dari 15 fitur dasar di atas (total **22 fitur**):

| No. | Nama Fitur Turunan | Tipe | Definisi / Rumus Logika | Tujuan Bisnis |
| :---: | :--- | :---: | :--- | :--- |
| 1 | `late_renewal_rate` | `float` | `previous_late_renewal_count / max(renewal_count, 1)` | Mengukur proporsi kebiasaan terlambat dibanding total siklus member. |
| 2 | `failed_orders_per_cycle` | `float` | `failed_or_expired_orders_count / max(renewal_count + 1, 1)` | Menormalkan frekuensi gagal *checkout* terhadap lama keanggotaan. |
| 3 | `has_failed_order` | `int` | `1` jika `failed_or_expired_orders_count > 0`, selainnya `0` | Menangkap sinyal biner keraguan *checkout* (risiko $2,72\times$ lebih tinggi di EDA). |
| 4 | `is_new_member` | `int` | `1` jika `renewal_count == 0`, selainnya `0` | Membedakan perilaku member siklus pertama vs member berulang. |
| 5 | `pt_utilization_ratio` | `float` | `pt_sessions_completed / max(pt_sessions_completed + pt_sessions_noshow + pt_sessions_cancelled, 1)` | Mengukur tingkat kedisiplinan kehadiran pada layanan *Private PT*. |
| 6 | `has_pt_engagement` | `int` | `1` jika `plan_category == 'BUNDLING'` atau `pt_topup_count > 0` atau `pt_sessions_completed > 0`, selainnya `0` | Mengidentifikasi keterikatan member pada layanan PT yang memiliki retensi lebih tinggi. |
| 7 | `risk_history_flag` | `int` | `1` jika `previous_late_renewal_count > 0` atau `failed_or_expired_orders_count > 0`, selainnya `0` | Bendera gabungan untuk member yang pernah menunjukkan friksi pembayaran atau keterlambatan. |

---

## 4. Ringkasan 14 Tabel Operasional (`data/cleaned/*.csv` & `schema.sql`)

Seluruh 14 tabel di bawah telah lulus audit skrip `scripts/validate_dataset.py` (`TC-05`: 0 duplikasi PK, 0 kebocoran PII, integritas *Foreign Key* 100%, dan saldo token sinkron 100%):

| No. | Nama Tabel | Baris | Kolom | Deskripsi & Aturan Utama |
| :---: | :--- | :---: | :---: | :--- |
| 1 | `users` | 652 | 7 | Akun pengguna (`650 USER` wanita Muslimah + `2 ADMIN`); tanpa PII asli. |
| 2 | `membership_plans` | 8 | 8 | Katalog 8 paket resmi Aisyah Gym (`GYM_REGULER`, `PT_TOPUP`, `BUNDLING` A–D). |
| 3 | `orders` | 4.188 | 7 | Header transaksi pembelian paket (`PAID`, `EXPIRED`, `CANCELLED`, `PENDING`). |
| 4 | `payments` | 4.188 | 7 | Catatan pembayaran *Payment Gateway* (6 metode: `QRIS`, `VA_*`, `EWALLET_*`). |
| 5 | `payment_webhook_logs` | 4.180 | 5 | Log *callback* JSON dari *Payment Gateway* (tervalidasi JSON valid 100%). |
| 6 | `memberships` | 2.355 | 7 | Siklus keanggotaan (`370 AKTIF`, `87 AKAN_HABIS`, `1.898 KEDALUWARSA`). |
| 7 | `tokens` | 569 | 5 | Saldo token aktif per user (`PT_SESSION`: 3.552; `GYM_DAILY`: 83; total 3.635). |
| 8 | `token_transactions` | 6.966 | 10 | Buku besar mutasi token (`PURCHASE`, `BOOKING_PT`, `REFUND_CANCEL`, `REDEEM_GYM_DAILY`, `ADMIN_ADJUSTMENT`). |
| 9 | `gym_daily_accesses` | 281 | 6 | Riwayat penggunaan akses harian gym mandiri (*no PT*). |
| 10 | `trainers` | 4 | 4 | Data pelatih wanita (3 aktif, 1 non-aktif). |
| 11 | `trainer_schedules` | 48 | 6 | Slot jadwal ketersediaan pelatih Senin–Sabtu (Minggu libur sesuai `BR-07`). |
| 12 | `pt_bookings` | 4.189 | 10 | Riwayat pemesanan sesi *Private PT* (`COMPLETED`, `NO_SHOW`, `CANCELLED`, `BOOKED`). |
| 13 | `risk_predictions` | 1.985 | 5 | Riwayat skor probabilitas & label tier risiko AI (`RENDAH`, `SEDANG`, `TINGGI`). |
| 14 | `reminder_logs` | 9.644 | 7 | Log pengingat WhatsApp (`H7`, `H5`, `H2`, `H0`, `PT_SESSION`, `PAYMENT`) dengan status `SENT`, `FAILED`, `CANCELLED` (`BR-10`). |

---

## 5. Kebijakan Anti-PII & Keterbatasan Data

* **Anti-PII:** Seluruh nama, nomor telepon, dan identitas pada dataset sintetis (`data/cleaned/*.csv` & `seed.sql`) merupakan data simulasi non-PII yang dihasilkan secara deterministik (`SEED=42`). Data asli 210 anggota UMKM hanya digunakan sebagai acuan proporsi distribusi dan aturan bisnis.
* **Keterbatasan Dataset:** Karena data historis multi-siklus digital UMKM belum tersedia sebelum sistem ini dibangun, pola perilaku pada dataset ini bersifat simulasi. Oleh karena itu, model perlu dikalibrasi ulang (*retraining*) setelah data transaksi riil multi-siklus terkumpul di PostgreSQL produksi.