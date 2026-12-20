# Kontrak API & Panduan Integrasi Back-End ↔ Layanan AI (FastAPI)

**Proyek:** Aisyah GYM Muslimah — Management, Token & Smart Reminder System (Tim A26-CS067)  
**Versi Kontrak:** `v2.0` (Selaras 14 Tabel ERD FS, 12 ENUM Baku, Model Benchmark DS `aisyah-gym-risk-v2.0`, & Kompatibel dengan Layanan Produksi Gen AI `v2.2`)  
**Status Integrasi Terkini:** Terverifikasi *End-to-End* (`15/15` fitur sinkron di `backend/src/`, hasil risiko tayang di Web Admin React.js)  
**Target Pengguna Dokumen:**
- **Back-End (Davi):** Acuan *query* ekstraksi fitur PostgreSQL, pemanggilan HTTP *endpoint* AI, *error fallback*, dan penyimpanan hasil ke tabel `risk_predictions` & `reminder_logs`.
- **Gen AI / ML Serving (Naufal):** Acuan skema validasi `Pydantic`, struktur *payload* *request/response*, pemuatan artefak `models/`, dan *fallback* pesan pengingat WhatsApp.
- **Data Science (Huda & Agnesia):** Acuan audit kesesuaian fitur latih vs fitur produksi (*zero training-serving skew*) dan verifikasi anti-PII.

---

## 1. Arsitektur Integrasi & Aturan Wajib

### 1.1 Alur Komunikasi Sistem (*End-to-End*)
```text
[PostgreSQL (14 Tabel)]
        │  1. Cron Job Harian (02:00 / 09:00 WIB) & H-1 PT (17:00 WIB)
        ▼
[Back-End Service — Davi]
        │  2. POST /predict-risk (atau /predict-risk/batch)  [15 fitur kontrak, 0 PII]
        ▼
[AI / ML Service (FastAPI) — Naufal]
        │     ├── Load: models/risk_classifier_pipeline.joblib (Benchmark DS: XGBoost + DomainFeatureBuilder)
        │     │         atau model produksi teroptimasi (Gradient Boosting v2.2) dengan kontrak 15 fitur identik
        │     └── Return: score (0.0..1.0), risk_level (RENDAH|SEDANG|TINGGI)
        ▼
[Back-End Service — Davi]
        │  3. INSERT INTO risk_predictions (membership_id, risk_level, score, predicted_at)
        │  4. POST /generate-reminder [reminder_type + risk_level + konteks non-PII]
        ▼
[AI / Gen AI Service (FastAPI) — Naufal]
        │     └── Return: message (teks WhatsApp Muslimah yang santun, 0 PII)
        ▼
[Back-End Service — Davi]
        │  5. Lookup users.phone di DB lokal -> kirim ke WhatsApp Gateway
        │  6. INSERT/UPDATE reminder_logs (status: SENT | FAILED | CANCELLED)
        ▼
[WhatsApp Member & Web Admin React.js (Dashboard, Member, Pengingat WA)]
```

> **Prinsip Modularitas:** `POST /predict-risk` (ML *scoring*) dan `POST /generate-reminder` (LLM *message drafting*) **sengaja dipisah**. Jika penyedia LLM sedang lambat atau *rate-limited*, penyimpanan skor risiko ke tabel `risk_predictions` tetap sukses 100%, dan pengiriman WhatsApp tetap bisa berjalan memakai *template fallback*.

### 1.2 Kebijakan Anti-PII (WAJIB Dipatuhi Kedua Pihak)
1. Back-End **DILARANG** mengirimkan data pribadi (`users.name`, `users.phone`, `users.password_hash`, `trainers.phone`) ke layanan FastAPI maupun LLM eksternal.
2. Gunakan hanya pengenal anonim **`user_ref`** (format `USR-0001`, dibentuk dari `users.id`) dan **`membership_id`** untuk korelasi data.
3. Teks pesan hasil `POST /generate-reminder` **TIDAK** memuat nama asli atau nomor HP (sapaan baku memakai `"Assalamualaikum Kak"`), sesuai aturan audit `TC-05`.
4. Pencocokan nomor tujuan (`users.phone`) untuk pengiriman ke WhatsApp Gateway hanya dilakukan secara lokal di server Back-End.

### 1.3 Base URL, Autentikasi & Timeout
| Parameter | Nilai / Standar | Keterangan |
| :--- | :--- | :--- |
| **Base URL** | `https://<space-name>.hf.space` (Prod) / `http://localhost:8000` (Lokal) | Disimpan di `.env` Back-End sebagai `AI_SERVICE_BASE_URL` |
| **Header Wajib** | `Content-Type: application/json` dan `X-API-Key: <AI_SERVICE_API_KEY>` | Disepakati bersama di `.env` Davi dan Naufal |
| **Timeout HTTP** | `5 detik` (`/predict-risk`), `12 detik` (`/generate-reminder`) | Cukup toleran untuk *cold start* Hugging Face Spaces; tambahkan `1x` *retry* jika `503` |
| **Graceful Fallback** | Jika AI Service *down*/*timeout*, Cron Job Back-End **tidak boleh crash** | Untuk risiko: gunakan *fallback* `SEDANG` (`score = 0.50`) atau tunda; untuk pesan WA: pakai *template* statis lokal |

---

## 2. Daftar ENUM & Konstanta Baku FS

Seluruh nilai string *enum* pada *request* dan *response* **bersifat *case-sensitive*** dan wajib 100% cocok dengan `data/sql/schema.sql`:

| Nama ENUM / Field | Nilai Valid Baku | Dipakai Pada |
| :--- | :--- | :--- |
| **`risk_level_enum`** | `RENDAH`, `SEDANG`, `TINGGI` | Output `/predict-risk`, input `/generate-reminder`, tabel `risk_predictions` |
| **`reminder_type_enum`** | `H7`, `H5`, `H2`, `H0`, `PT_SESSION`, `PAYMENT` | Input `/generate-reminder`, tabel `reminder_logs` |
| **`reminder_status_enum`** | `SCHEDULED`, `SENT`, `FAILED`, `CANCELLED` | Tabel `reminder_logs` (`SENT` wajib `sent_at NOT NULL`, lainnya `NULL`) |
| **`plan_category`** (untuk ML) | `GYM_REGULER`, `BUNDLING` | Input `/predict-risk` (khusus siklus bulanan `memberships`) |
| **`payment_method`** | `QRIS`, `VA_BCA`, `VA_BRI`, `VA_MANDIRI`, `EWALLET_GOPAY`, `EWALLET_OVO` | Input `/predict-risk`, tabel `payments.method` |

### Ambang Batas Kategori Risiko (`models/model_metadata.json`)
| Kategori Risiko (`risk_level`) | Rentang Skor (`score`) | Aktual Telat di Holdout `test.csv` | Strategi Nada Pesan WhatsApp |
| :--- | :---: | :---: | :--- |
| **`RENDAH`** | `score < 0.35` | 19,44% (`n=72`) | Ramah, ringkas, informatif (pengingat rutin) |
| **`SEDANG`** | `0.35 <= score < 0.65` | 34,04% (`n=141`) | Hangat & proaktif, tekankan kemudahan bayar cepat via aplikasi (QRIS/VA) |
| **`TINGGI`** | `score >= 0.65` | 48,21% (`n=56`) | Persuasif, empatik, dorong perpanjangan sebelum akses terputus & tawarkan bantuan admin |

---

## 3. Kamus Data 15 Fitur Kontrak Input (`POST /predict-risk`)

Urutan dan nama **15 field** di bawah ini **harus identik** dengan `input_features` pada `models/model_metadata.json`.  
> **Catatan penting untuk Davi:** Model `.joblib` sudah membawa modul `DomainFeatureBuilder` (`models/feature_transformer.py`) yang otomatis menghitung 7 fitur turunan tambahan (`late_renewal_rate`, `failed_orders_per_cycle`, `has_failed_order`, `is_new_member`, `pt_utilization_ratio`, `has_pt_engagement`, `risk_history_flag`). **Back-End cukup mengirim 15 fitur dasar ini saja.**

| No | Nama Field | Tipe | Rentang / Nilai Valid | Sumber Tabel PostgreSQL | Definisi Perhitungan |
| :---: | :--- | :---: | :--- | :--- | :--- |
| 1 | `days_to_expiry` | `int` | `>= 0` (utama: `7, 5, 2, 0`) | `memberships` | `(end_date - CURRENT_DATE)` dalam satuan hari |
| 2 | `plan_price` | `int` | `150000, 400000, 645000, 895000, 1100000` | `membership_plans.price` | Harga paket siklus aktif saat ini (Rupiah, integer) |
| 3 | `plan_pt_quota` | `int` | `0, 3, 6, 9, 12` | `membership_plans.pt_token_amount` | Jumlah kuota token PT bawaan paket siklus aktif |
| 4 | `renewal_count` | `int` | `>= 0` | `memberships` | Jumlah siklus membership sebelumnya (tidak termasuk siklus berjalan dan status `DIBATALKAN`) |
| 5 | `previous_late_renewal_count` | `int` | `0 <= x <= renewal_count` | `memberships` | Banyaknya perpanjangan sebelumnya yang telat (`start_date > prev_end_date`) |
| 6 | `avg_renewal_gap_days` | `float` | `float` (`0.0` jika member baru) | `memberships` | Rata-rata selisih hari `(start_date - prev_end_date)` dari perpanjangan sebelumnya (negatif berarti bayar lebih awal) |
| 7 | `failed_or_expired_orders_count` | `int` | `>= 0` | `orders` | Jumlah histori order user berstatus `EXPIRED` atau `CANCELLED` sampai waktu prediksi |
| 8 | `pt_topup_count` | `int` | `>= 0` | `orders` + `membership_plans` | Jumlah histori order `PAID` dengan `category = 'PT_TOPUP'` sampai waktu prediksi |
| 9 | `pt_sessions_completed_cycle` | `int` | `>= 0` | `pt_bookings` | Jumlah sesi PT `COMPLETED` pada siklus berjalan (`session_date >= m.start_date` dan `< CURRENT_DATE`) |
| 10 | `pt_noshow_or_cancel_count` | `int` | `>= 0` | `pt_bookings` | Total histori sesi PT user yang berstatus `NO_SHOW` (`session_date < CURRENT_DATE`) atau `CANCELLED` |
| 11 | `pt_noshow_or_cancel_rate` | `float` | `0.0` s.d. `1.0` | `pt_bookings` | Rasio `pt_noshow_or_cancel_count / total_histori_pt_teramati` (`0.0` jika belum pernah booking PT) |
| 12 | `remaining_pt_tokens` | `int` | `>= 0` | `tokens` | Sisa saldo dompet `tokens.balance` dengan `token_type = 'PT_SESSION'` (`0` jika belum punya baris token) |
| 13 | `past_gym_daily_count` | `int` | `>= 0` | `gym_daily_accesses` | Total histori kunjungan harian `status = 'ACTIVE'` dengan `access_date < CURRENT_DATE` |
| 14 | `plan_category` | `str` | `GYM_REGULER` \| `BUNDLING` | `membership_plans.category` | Kategori paket pada siklus berjalan |
| 15 | `payment_method` | `str` | 6 kode baku Payment Gateway | `payments.method` | Metode pembayaran transaksi siklus berjalan (`QRIS`, `VA_BCA`, `VA_BRI`, `VA_MANDIRI`, `EWALLET_GOPAY`, `EWALLET_OVO`) |

---

## 4. Spesifikasi Lengkap Endpoint FastAPI

### 4.1 `GET /health`
Digunakan oleh Back-End / *uptime monitor* untuk memastikan server FastAPI dan model `.joblib` siap melayani trafik.

**Response `200 OK`:**
```json
{
  "status": "ok",
  "model_loaded": true,
  "model_version": "aisyah-gym-risk-v2.0",
  "algorithm": "XGBoost",
  "llm_ready": true
}
```

---

### 4.2 `POST /predict-risk` (Prediksi Satuan)
Menghitung probabilitas risiko keterlambatan perpanjangan untuk **1 siklus membership**.

**Request Body:**
```json
{
  "membership_id": 1906,
  "user_ref": "USR-0279",
  "features": {
    "days_to_expiry": 0,
    "plan_price": 150000,
    "plan_pt_quota": 0,
    "renewal_count": 4,
    "previous_late_renewal_count": 3,
    "avg_renewal_gap_days": 7.75,
    "failed_or_expired_orders_count": 5,
    "pt_topup_count": 1,
    "pt_sessions_completed_cycle": 0,
    "pt_noshow_or_cancel_count": 1,
    "pt_noshow_or_cancel_rate": 1.0,
    "remaining_pt_tokens": 1,
    "past_gym_daily_count": 0,
    "plan_category": "GYM_REGULER",
    "payment_method": "QRIS"
  }
}
```

**Response `200 OK`:**
```json
{
  "membership_id": 1906,
  "user_ref": "USR-0279",
  "score": 0.7412,
  "risk_level": "TINGGI",
  "predicted_late": true,
  "model_version": "aisyah-gym-risk-v2.0",
  "predicted_at": "2026-12-15T02:00:01Z"
}
```

---

### 4.3 `POST /predict-risk/batch` (Prediksi Massal — Rekomendasi Cron Job)
Menghitung skor risiko untuk banyak membership sekaligus dalam 1 panggilan HTTP (maksimal **100 item** per request).

**Request Body:**
```json
{
  "items": [
    {
      "membership_id": 1906,
      "user_ref": "USR-0279",
      "features": {
        "days_to_expiry": 0,
        "plan_price": 150000,
        "plan_pt_quota": 0,
        "renewal_count": 4,
        "previous_late_renewal_count": 3,
        "avg_renewal_gap_days": 7.75,
        "failed_or_expired_orders_count": 5,
        "pt_topup_count": 1,
        "pt_sessions_completed_cycle": 0,
        "pt_noshow_or_cancel_count": 1,
        "pt_noshow_or_cancel_rate": 1.0,
        "remaining_pt_tokens": 1,
        "past_gym_daily_count": 0,
        "plan_category": "GYM_REGULER",
        "payment_method": "QRIS"
      }
    },
    {
      "membership_id": 1962,
      "user_ref": "USR-0256",
      "features": {
        "days_to_expiry": 5,
        "plan_price": 400000,
        "plan_pt_quota": 3,
        "renewal_count": 4,
        "previous_late_renewal_count": 0,
        "avg_renewal_gap_days": -1.0,
        "failed_or_expired_orders_count": 1,
        "pt_topup_count": 2,
        "pt_sessions_completed_cycle": 3,
        "pt_noshow_or_cancel_count": 1,
        "pt_noshow_or_cancel_rate": 0.0833,
        "remaining_pt_tokens": 3,
        "past_gym_daily_count": 0,
        "plan_category": "BUNDLING",
        "payment_method": "VA_BCA"
      }
    }
  ]
}
```

**Response `200 OK`:**
```json
{
  "model_version": "aisyah-gym-risk-v2.0",
  "processed_count": 2,
  "predictions": [
    {
      "membership_id": 1906,
      "user_ref": "USR-0279",
      "score": 0.7412,
      "risk_level": "TINGGI",
      "predicted_late": true,
      "predicted_at": "2026-12-15T02:00:01Z"
    },
    {
      "membership_id": 1962,
      "user_ref": "USR-0256",
      "score": 0.1425,
      "risk_level": "RENDAH",
      "predicted_late": false,
      "predicted_at": "2026-12-15T02:00:01Z"
    }
  ]
}
```

---

### 4.4 `POST /generate-reminder` (Pembuatan Teks WhatsApp Terpersonalifikasi — Gen AI)
Menghasilkan teks pesan pengingat WhatsApp berbahasa Indonesia yang sopan, bernuansa Muslimah (`Assalamualaikum Kak ... Jazakillah khairan`), adaptif terhadap `risk_level` dan `reminder_type`, serta **100% bebas PII**.

**Request Body:**
```json
{
  "membership_id": 1906,
  "user_ref": "USR-0279",
  "reminder_type": "H0",
  "risk_level": "TINGGI",
  "context": {
    "plan_name": "Member Bulanan Reguler",
    "days_to_expiry": 0,
    "end_date": "2026-12-15",
    "remaining_pt_tokens": 1,
    "pt_session_date": null,
    "pt_session_time": null,
    "payment_amount": null,
    "payment_expired_at": null
  }
}
```

**Keterangan Field `context` per `reminder_type`:**
- **`H7`, `H5`, `H2`, `H0`:** Wajib mengisi `plan_name`, `days_to_expiry`, `end_date`; opsional `remaining_pt_tokens`. Field `risk_level` wajib diisi (`RENDAH`/`SEDANG`/`TINGGI`).
- **`PT_SESSION`:** Wajib mengisi `pt_session_date` (format `YYYY-MM-DD`) dan `pt_session_time` (format `HH:MM`). Field `risk_level` boleh `null` (default `RENDAH`).
- **`PAYMENT`:** Wajib mengisi `plan_name`, `payment_amount` (integer Rupiah), dan `payment_expired_at` (format `YYYY-MM-DD HH:MM`). Field `risk_level` boleh `null`.

**Response `200 OK`:**
```json
{
  "membership_id": 1906,
  "user_ref": "USR-0279",
  "reminder_type": "H0",
  "risk_level": "TINGGI",
  "message": "Assalamualaikum Kak, hari ini adalah hari terakhir masa aktif Member Bulanan Reguler Kakak di Aisyah GYM (berakhir 15 Des 2026). Yuk perpanjang sekarang lewat aplikasi via QRIS atau Virtual Account agar akses latihan dan 1 token PT Kakak tetap lancar tanpa terputus. Jika butuh bantuan memilih paket, admin siap membantu ya Kak. Jazakillah khairan.",
  "source": "llm",
  "contains_pii": false
}
```

> **Field `source`:** Bernilai `"llm"` jika dihasilkan oleh Generative AI, atau `"template_fallback"` jika LLM sedang gagal/*timeout* dan sistem otomatis memakai *template* aman bawaan. Panjang pesan dibatasi maksimal **450 karakter** agar nyaman dibaca di WhatsApp.

---

### 4.5 Standar Kode Status HTTP & Format Error

| HTTP Code | Kondisi | Tindakan Back-End (Davi) |
| :---: | :--- | :--- |
| `200 OK` | Permintaan sukses | Proses dan simpan ke PostgreSQL |
| `401 Unauthorized` | Header `X-API-Key` hilang atau salah | Periksa variabel `.env` `AI_SERVICE_API_KEY` |
| `422 Unprocessable Entity` | Payload melanggar skema Pydantic (mis. field kurang, ENUM salah, angka negatif) | Log detail `detail` error, perbaiki *query*/mapping di Back-End |
| `500 Internal Server Error` | Error internal pada server FastAPI | Catat log error & aktifkan *fallback* lokal agar Cron Job tidak berhenti |
| `503 Service Unavailable` | Space Hugging Face sedang *sleep* / *cold start* | Lakukan `1x` *retry* setelah jeda 3–5 detik, lalu gunakan *fallback* jika tetap gagal |

**Contoh Error `422 Unprocessable Entity`:**
```json
{
  "detail": [
    {
      "loc": ["body", "features", "payment_method"],
      "msg": "Input should be 'QRIS', 'VA_BCA', 'VA_BRI', 'VA_MANDIRI', 'EWALLET_GOPAY' or 'EWALLET_OVO'",
      "type": "literal_error"
    }
  ]
}
```

---

## 5. Panduan & Query Siap Pakai untuk Back-End (Davi)

### 5.1 Query PostgreSQL — Ekstraksi 15 Fitur Cron Job (`H7`, `H5`, `H2`, `H0`)
Query ini sudah menerapkan:
1. Pemilihan target pada `H7`, `H5`, `H2`, dan `H0` dari tanggal eksekusi (`:run_date`, misalnya `'2026-12-15'::date` saat demo atau `CURRENT_DATE` di produksi).
2. **Aturan Bisnis BR-10:** Otomatis mengecualikan membership yang user-nya **sudah memiliki perpanjangan aktif baru** (`m_next.end_date > m.end_date`).
3. **Anti-Duplikat:** Mengecualikan membership yang sudah memiliki log `SENT` untuk tipe pengingat hari tersebut.

```sql
-- Parameter: $1 = run_date (DATE, contoh demo: '2026-12-15'::date atau CURRENT_DATE)
WITH params AS (
    SELECT
        $1::date AS run_date,
        ($1::date + TIME '09:00:00') AS run_ts
),
target_memberships AS (
    SELECT
        m.id AS membership_id,
        m.user_id,
        m.plan_id,
        m.order_id,
        m.start_date,
        m.end_date,
        (m.end_date - prm.run_date)::int AS days_to_expiry,
        CASE (m.end_date - prm.run_date)::int
            WHEN 7 THEN 'H7'
            WHEN 5 THEN 'H5'
            WHEN 2 THEN 'H2'
            WHEN 0 THEN 'H0'
        END AS reminder_type,
        mp.name AS plan_name,
        mp.category::text AS plan_category,
        mp.price::int AS plan_price,
        mp.pt_token_amount::int AS plan_pt_quota,
        pay.method AS payment_method
    FROM memberships m
    CROSS JOIN params prm
    JOIN membership_plans mp ON mp.id = m.plan_id
    JOIN payments pay ON pay.order_id = m.order_id
    WHERE m.status IN ('AKTIF', 'AKAN_HABIS')
      AND (m.end_date - prm.run_date)::int IN (0, 2, 5, 7)
      -- BR-10: Skip jika user sudah memperpanjang ke siklus yang lebih baru
      AND NOT EXISTS (
          SELECT 1
          FROM memberships m_next
          WHERE m_next.user_id = m.user_id
            AND m_next.id <> m.id
            AND m_next.status IN ('AKTIF', 'AKAN_HABIS')
            AND m_next.end_date > m.end_date
      )
      -- Anti-duplikat: Skip jika tipe reminder yang sama sudah SENT
      AND NOT EXISTS (
          SELECT 1
          FROM reminder_logs rl
          WHERE rl.membership_id = m.id
            AND rl.type::text = ('H' || (m.end_date - prm.run_date)::int::text)
            AND rl.status = 'SENT'
      )
),
user_cycles AS (
    SELECT
        m.id AS membership_id,
        m.user_id,
        m.start_date,
        m.end_date,
        LAG(m.end_date) OVER (PARTITION BY m.user_id ORDER BY m.start_date, m.id) AS prev_end_date
    FROM memberships m
    WHERE m.status <> 'DIBATALKAN'
),
cycle_gaps AS (
    SELECT
        membership_id,
        user_id,
        start_date,
        CASE
            WHEN prev_end_date IS NOT NULL THEN (start_date - prev_end_date)::float
            ELSE NULL
        END AS prev_gap_days
    FROM user_cycles
)
SELECT
    tm.membership_id,
    tm.user_id,
    'USR-' || LPAD(tm.user_id::text, 4, '0') AS user_ref,
    tm.reminder_type,
    tm.plan_name,
    tm.end_date,
    -- 15 FITUR KONTRAK INPUT AI (urutan sesuai model_metadata.json)
    tm.days_to_expiry,
    tm.plan_price,
    tm.plan_pt_quota,
    (
        SELECT COUNT(*)::int
        FROM memberships m2
        WHERE m2.user_id = tm.user_id
          AND m2.status <> 'DIBATALKAN'
          AND (m2.start_date < tm.start_date OR (m2.start_date = tm.start_date AND m2.id < tm.membership_id))
    ) AS renewal_count,
    COALESCE((
        SELECT SUM(CASE WHEN cg.prev_gap_days > 0 THEN 1 ELSE 0 END)::int
        FROM cycle_gaps cg
        WHERE cg.user_id = tm.user_id
          AND (cg.start_date < tm.start_date OR (cg.start_date = tm.start_date AND cg.membership_id <= tm.membership_id))
    ), 0) AS previous_late_renewal_count,
    ROUND(COALESCE((
        SELECT AVG(cg.prev_gap_days)::numeric
        FROM cycle_gaps cg
        WHERE cg.user_id = tm.user_id
          AND cg.prev_gap_days IS NOT NULL
          AND (cg.start_date < tm.start_date OR (cg.start_date = tm.start_date AND cg.membership_id <= tm.membership_id))
    ), 0.0), 2)::float AS avg_renewal_gap_days,
    (
        SELECT COUNT(*)::int
        FROM orders o
        CROSS JOIN params prm
        WHERE o.user_id = tm.user_id
          AND o.status IN ('EXPIRED', 'CANCELLED')
          AND o.created_at <= prm.run_ts
    ) AS failed_or_expired_orders_count,
    (
        SELECT COUNT(*)::int
        FROM orders o
        CROSS JOIN params prm
        JOIN membership_plans mp2 ON mp2.id = o.plan_id
        WHERE o.user_id = tm.user_id
          AND o.status = 'PAID'
          AND mp2.category = 'PT_TOPUP'
          AND o.created_at <= prm.run_ts
    ) AS pt_topup_count,
    (
        SELECT COUNT(*)::int
        FROM pt_bookings pb
        CROSS JOIN params prm
        WHERE pb.user_id = tm.user_id
          AND pb.status = 'COMPLETED'
          AND pb.session_date >= tm.start_date
          AND pb.session_date < prm.run_date
    ) AS pt_sessions_completed_cycle,
    (
        SELECT COUNT(*)::int
        FROM pt_bookings pb
        CROSS JOIN params prm
        WHERE pb.user_id = tm.user_id
          AND (
              (pb.status = 'NO_SHOW' AND pb.session_date < prm.run_date)
              OR (pb.status = 'CANCELLED' AND pb.created_at <= prm.run_ts)
          )
    ) AS pt_noshow_or_cancel_count,
    ROUND(COALESCE(
        (
            SELECT COUNT(*)::numeric
            FROM pt_bookings pb
            CROSS JOIN params prm
            WHERE pb.user_id = tm.user_id
              AND (
                  (pb.status = 'NO_SHOW' AND pb.session_date < prm.run_date)
                  OR (pb.status = 'CANCELLED' AND pb.created_at <= prm.run_ts)
              )
        )
        / NULLIF((
            SELECT COUNT(*)::numeric
            FROM pt_bookings pb
            CROSS JOIN params prm
            WHERE pb.user_id = tm.user_id
              AND (
                  (pb.status IN ('COMPLETED', 'NO_SHOW') AND pb.session_date < prm.run_date)
                  OR (pb.status = 'CANCELLED' AND pb.created_at <= prm.run_ts)
              )
        ), 0),
        0.0
    ), 4)::float AS pt_noshow_or_cancel_rate,
    COALESCE((
        SELECT t.balance::int
        FROM tokens t
        WHERE t.user_id = tm.user_id
          AND t.token_type = 'PT_SESSION'
    ), 0) AS remaining_pt_tokens,
    (
        SELECT COUNT(*)::int
        FROM gym_daily_accesses g
        CROSS JOIN params prm
        WHERE g.user_id = tm.user_id
          AND g.status = 'ACTIVE'
          AND g.access_date < prm.run_date
    ) AS past_gym_daily_count,
    tm.plan_category,
    tm.payment_method
FROM target_memberships tm
ORDER BY tm.days_to_expiry ASC, tm.membership_id ASC;
```

> **Hasil verifikasi pada `seed.sql` dengan `$1 = '2026-12-15'`:** Dari 24 membership jangkar (`H0`, `H2`, `H5`, `H7`), query ini akan mengembalikan **22 membership** yang memang belum memperpanjang, dan otomatis melewati 2 membership (`membership_id` `1900` milik `user_id=149` dan `1908` milik `user_id=356`) karena keduanya sudah membayar perpanjangan baru pada `2026-12-15` (**BR-10 bekerja otomatis**).

### 5.2 Query Penyimpanan Hasil ke `risk_predictions` & `reminder_logs`
```sql
-- 1) Simpan hasil prediksi risiko dari POST /predict-risk
INSERT INTO risk_predictions (membership_id, risk_level, score, predicted_at)
VALUES ($1, $2::risk_level_enum, $3, CURRENT_TIMESTAMP);

-- 2) Simpan log pengingat WhatsApp setelah kirim ke WA Gateway
-- PENTING (chk_reminder_sent_at): sent_at WAJIB diisi jika status = 'SENT', dan WAJIB NULL jika 'SCHEDULED'/'FAILED'/'CANCELLED'
INSERT INTO reminder_logs (membership_id, type, message, status, scheduled_at, sent_at)
VALUES (
    $1,
    $2::reminder_type_enum,
    $3,
    $4::reminder_status_enum,
    $5,
    CASE WHEN $4 = 'SENT' THEN CURRENT_TIMESTAMP ELSE NULL END
);

-- 3) BR-10: Batalkan reminder SCHEDULED lama otomatis saat webhook pembayaran perpanjangan sukses (PAID)
UPDATE reminder_logs
SET status = 'CANCELLED', sent_at = NULL
WHERE membership_id = $1
  AND type IN ('H7', 'H5', 'H2', 'H0')
  AND status = 'SCHEDULED';
```

### 5.3 Contoh Pemanggilan HTTP Client di Back-End (Node.js / TypeScript)
```ts
const AI_BASE_URL = process.env.AI_SERVICE_BASE_URL!;
const AI_API_KEY = process.env.AI_SERVICE_API_KEY!;

async function callPredictRiskBatch(items: Array<{ membership_id: number; user_ref: string; features: Record<string, any> }>) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${AI_BASE_URL}/predict-risk/batch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": AI_API_KEY,
      },
      body: JSON.stringify({ items }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`AI Service HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}
```

---

## 6. Panduan & Kode Referensi untuk Gen AI / FastAPI (Naufal)

### 6.1 Struktur Folder Repositori FastAPI
Pastikan seluruh 4 file dari `data-science/models/` disalin utuh ke folder `models/` di root proyek FastAPI:
```text
ai-service/
├── models/
│   ├── __init__.py
│   ├── feature_transformer.py            # WAJIB ada agar joblib.load() bisa import DomainFeatureBuilder
│   ├── model_metadata.json
│   └── risk_classifier_pipeline.joblib
├── app/
│   ├── schemas.py                        # Validasi Pydantic 15 fitur & ENUM FS
│   └── main.py                           # Endpoint FastAPI
├── requirements.txt
└── .env                                  # AI_SERVICE_API_KEY=... , GEMINI_API_KEY=...
```

### 6.2 Dependensi Minimum (`requirements.txt`)
```text
fastapi>=0.111.0
uvicorn[standard]>=0.30.0
pydantic>=2.7.0
pandas>=2.0.0
numpy>=1.24.0
scikit-learn==1.6.1
xgboost>=2.0.0
joblib>=1.3.0
```
*(**Penting:** `scikit-learn==1.6.1` wajib dikunci agar deserialisasi `models/risk_classifier_pipeline.joblib` tidak gagal dengan `AttributeError`. Library `imbalanced-learn` tidak perlu diinstal di server FastAPI karena pipeline pemenang `XGBoost | Tuned (CV)` tidak memakai SMOTE saat inferensi.)*

### 6.3 Kode Referensi `app/schemas.py` (Pydantic v2)
```python
from typing import List, Literal, Optional
from pydantic import BaseModel, Field

PlanCategory = Literal["GYM_REGULER", "BUNDLING"]
PaymentMethod = Literal["QRIS", "VA_BCA", "VA_BRI", "VA_MANDIRI", "EWALLET_GOPAY", "EWALLET_OVO"]
RiskLevel = Literal["RENDAH", "SEDANG", "TINGGI"]
ReminderType = Literal["H7", "H5", "H2", "H0", "PT_SESSION", "PAYMENT"]


class RiskFeatures(BaseModel):
    days_to_expiry: int = Field(..., ge=0)
    plan_price: int = Field(..., gt=0)
    plan_pt_quota: int = Field(..., ge=0)
    renewal_count: int = Field(..., ge=0)
    previous_late_renewal_count: int = Field(..., ge=0)
    avg_renewal_gap_days: float
    failed_or_expired_orders_count: int = Field(..., ge=0)
    pt_topup_count: int = Field(..., ge=0)
    pt_sessions_completed_cycle: int = Field(..., ge=0)
    pt_noshow_or_cancel_count: int = Field(..., ge=0)
    pt_noshow_or_cancel_rate: float = Field(..., ge=0.0, le=1.0)
    remaining_pt_tokens: int = Field(..., ge=0)
    past_gym_daily_count: int = Field(..., ge=0)
    plan_category: PlanCategory
    payment_method: PaymentMethod


class PredictRiskRequest(BaseModel):
    membership_id: int = Field(..., gt=0)
    user_ref: str = Field(..., pattern=r"^USR-\d{4,}$")
    features: RiskFeatures


class PredictRiskResponse(BaseModel):
    membership_id: int
    user_ref: str
    score: float = Field(..., ge=0.0, le=1.0)
    risk_level: RiskLevel
    predicted_late: bool
    model_version: str
    predicted_at: str


class BatchPredictRequest(BaseModel):
    items: List[PredictRiskRequest] = Field(..., min_length=1, max_length=100)


class ReminderContext(BaseModel):
    plan_name: Optional[str] = None
    days_to_expiry: Optional[int] = Field(default=None, ge=0)
    end_date: Optional[str] = None
    remaining_pt_tokens: Optional[int] = Field(default=0, ge=0)
    pt_session_date: Optional[str] = None
    pt_session_time: Optional[str] = None
    payment_amount: Optional[int] = Field(default=None, gt=0)
    payment_expired_at: Optional[str] = None


class GenerateReminderRequest(BaseModel):
    membership_id: int = Field(..., gt=0)
    user_ref: str = Field(..., pattern=r"^USR-\d{4,}$")
    reminder_type: ReminderType
    risk_level: Optional[RiskLevel] = "RENDAH"
    context: ReminderContext


class GenerateReminderResponse(BaseModel):
    membership_id: int
    user_ref: str
    reminder_type: ReminderType
    risk_level: RiskLevel
    message: str
    source: Literal["llm", "template_fallback"]
    contains_pii: bool = False
```

### 6.4 Kode Referensi `app/main.py` (FastAPI + Template Fallback Anti-PII)
```python
import json
import os
from datetime import datetime, timezone

import joblib
import pandas as pd
from fastapi import Depends, FastAPI, Header, HTTPException

from app.schemas import (
    BatchPredictRequest,
    GenerateReminderRequest,
    GenerateReminderResponse,
    PredictRiskRequest,
    PredictRiskResponse,
)

# Pastikan root project ada di sys.path agar joblib bisa memuat models.feature_transformer
MODEL_PATH = "models/risk_classifier_pipeline.joblib"
META_PATH = "models/model_metadata.json"
API_KEY = os.getenv("AI_SERVICE_API_KEY", "dev-secret-key")

with open(META_PATH, "r", encoding="utf-8") as f:
    META = json.load(f)

PIPELINE = joblib.load(MODEL_PATH)
INPUT_COLS = META["input_features"]
LOW_MAX = float(META["risk_tier_thresholds"]["low_max"])       # 0.35
MED_MAX = float(META["risk_tier_thresholds"]["medium_max"])    # 0.65
BIN_THR = float(META["binary_threshold"])                      # 0.50
MODEL_VER = META["model_version"]                              # aisyah-gym-risk-v2.0

app = FastAPI(title="Aisyah GYM AI Risk & Reminder Service", version=MODEL_VER)


def verify_api_key(x_api_key: str = Header(..., alias="X-API-Key")):
    if x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid X-API-Key")


def map_risk_level(score: float) -> str:
    if score >= MED_MAX:
        return "TINGGI"
    if score >= LOW_MAX:
        return "SEDANG"
    return "RENDAH"


def build_fallback_message(req: GenerateReminderRequest) -> str:
    ctx = req.context
    plan = ctx.plan_name or "membership Aisyah GYM"
    if req.reminder_type == "PT_SESSION":
        tgl = ctx.pt_session_date or "besok"
        jam = ctx.pt_session_time or "sesuai jadwal"
        return (
            f"Assalamualaikum Kak, pengingat sesi Private PT Kakak pada {tgl} pukul {jam}. "
            "Mohon hadir tepat waktu dan jangan lupa membawa perlengkapan latihan. Jazakillah khairan."
        )
    if req.reminder_type == "PAYMENT":
        nom = f"Rp {ctx.payment_amount:,}" if ctx.payment_amount else "paket Aisyah GYM"
        return (
            f"Assalamualaikum Kak, pembayaran {plan} ({nom}) belum selesai. "
            "Silakan selesaikan pembayaran melalui aplikasi sebelum batas waktu berakhir. Jazakillah khairan."
        )
    if req.reminder_type == "H0":
        return (
            f"Assalamualaikum Kak, hari ini adalah hari terakhir masa aktif {plan} Kakak di Aisyah GYM. "
            "Perpanjang sekarang melalui aplikasi agar akses latihan tidak terputus. Jazakillah khairan."
        )
    days = ctx.days_to_expiry if ctx.days_to_expiry is not None else int(req.reminder_type.replace("H", ""))
    if req.risk_level == "TINGGI":
        return (
            f"Assalamualaikum Kak, masa aktif {plan} Kakak tinggal {days} hari lagi. "
            "Yuk perpanjang lebih awal lewat aplikasi (QRIS/VA) agar rutinitas latihan tetap terjaga; "
            "jika butuh bantuan paket, admin siap membantu ya Kak. Jazakillah khairan."
        )
    return (
        f"Assalamualaikum Kak, masa aktif {plan} Kakak akan berakhir {days} hari lagi. "
        "Jangan lupa diperpanjang melalui aplikasi agar jadwal latihan tetap lancar. Jazakillah khairan."
    )


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": PIPELINE is not None,
        "model_version": MODEL_VER,
        "algorithm": META["algorithm"],
    }


@app.post("/predict-risk", response_model=PredictRiskResponse, dependencies=[Depends(verify_api_key)])
def predict_risk(req: PredictRiskRequest):
    df = pd.DataFrame([req.features.model_dump()])[INPUT_COLS]
    score = round(float(PIPELINE.predict_proba(df)[0, 1]), 4)
    return PredictRiskResponse(
        membership_id=req.membership_id,
        user_ref=req.user_ref,
        score=score,
        risk_level=map_risk_level(score),
        predicted_late=(score >= BIN_THR),
        model_version=MODEL_VER,
        predicted_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    )


@app.post("/predict-risk/batch", dependencies=[Depends(verify_api_key)])
def predict_risk_batch(req: BatchPredictRequest):
    rows = [item.features.model_dump() for item in req.items]
    df = pd.DataFrame(rows)[INPUT_COLS]
    probs = PIPELINE.predict_proba(df)[:, 1]
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    results = []
    for item, prob in zip(req.items, probs):
        sc = round(float(prob), 4)
        results.append({
            "membership_id": item.membership_id,
            "user_ref": item.user_ref,
            "score": sc,
            "risk_level": map_risk_level(sc),
            "predicted_late": bool(sc >= BIN_THR),
            "predicted_at": now_iso,
        })
    return {
        "model_version": MODEL_VER,
        "processed_count": len(results),
        "predictions": results,
    }


@app.post("/generate-reminder", response_model=GenerateReminderResponse, dependencies=[Depends(verify_api_key)])
def generate_reminder(req: GenerateReminderRequest):
    # Integrasikan pemanggilan LLM (Gemini/Groq/dsb.) di blok try; fallback otomatis jika gagal/timeout
    try:
        raise NotImplementedError("Sambungkan client LLM di sini, atau pakai fallback template")
    except Exception:
        msg = build_fallback_message(req)
        return GenerateReminderResponse(
            membership_id=req.membership_id,
            user_ref=req.user_ref,
            reminder_type=req.reminder_type,
            risk_level=req.risk_level or "RENDAH",
            message=msg,
            source="template_fallback",
            contains_pii=False,
        )
```

---

## 7. Pengujian Integrasi (*Smoke Test* & Status Verifikasi)

### 7.1 Uji Cepat dengan `curl`
```bash
# 1. Healthcheck
curl -s http://localhost:8000/health

# 2. Uji POST /predict-risk (skenario risiko TINGGI)
curl -s -X POST http://localhost:8000/predict-risk \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-secret-key" \
  -d '{
    "membership_id": 1906,
    "user_ref": "USR-0279",
    "features": {
      "days_to_expiry": 0, "plan_price": 150000, "plan_pt_quota": 0,
      "renewal_count": 4, "previous_late_renewal_count": 3, "avg_renewal_gap_days": 7.75,
      "failed_or_expired_orders_count": 5, "pt_topup_count": 1,
      "pt_sessions_completed_cycle": 0, "pt_noshow_or_cancel_count": 1,
      "pt_noshow_or_cancel_rate": 1.0, "remaining_pt_tokens": 1,
      "past_gym_daily_count": 0, "plan_category": "GYM_REGULER", "payment_method": "QRIS"
    }
  }'

# 3. Uji POST /generate-reminder
curl -s -X POST http://localhost:8000/generate-reminder \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-secret-key" \
  -d '{
    "membership_id": 1906,
    "user_ref": "USR-0279",
    "reminder_type": "H0",
    "risk_level": "TINGGI",
    "context": {
      "plan_name": "Member Bulanan Reguler",
      "days_to_expiry": 0,
      "end_date": "2026-12-15",
      "remaining_pt_tokens": 1
    }
  }'
```

### 7.2 Status Verifikasi Bersama (Davi, Naufal, Huda)
- [x] **Naufal:** `joblib.load("models/risk_classifier_pipeline.joblib")` berhasil tanpa error `AttributeError` pada `DomainFeatureBuilder` (dengan `scikit-learn==1.6.1`).
- [x] **Naufal:** Seluruh 50 baris `data/processed/sample_50_rows.csv` sukses diprediksi lewat `/predict-risk/batch` dengan 0 `NaN` dan seluruh `risk_level` valid (`RENDAH`/`SEDANG`/`TINGGI`).
- [x] **Naufal:** `POST /generate-reminder` menghasilkan teks santun Muslimah `<= 450` karakter tanpa PII, dan otomatis jatuh ke `template_fallback` jika API key LLM tidak tersedia.
- [x] **Davi:** `schema.sql` dan `seed.sql` terpasang bersih di PostgreSQL; seluruh 15 fitur kontrak input selaras dengan implementasi `backend/src/`.
- [x] **Davi:** Query ekstraksi 15 fitur (Bagian 5.1) dengan tanggal simulasi `2026-12-15` mengembalikan **22 baris** (otomatis melewati `membership_id` `1900` & `1908` sesuai **BR-10**).
- [x] **Integrasi End-to-End:** Alur Cron Job Back-End → `/predict-risk` → `risk_predictions` → `/generate-reminder` → `reminder_logs` → tampilan Web Admin React.js terverifikasi berjalan normal (`10/10` skenario lulus).