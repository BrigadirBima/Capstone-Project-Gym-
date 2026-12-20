# Single Source of Truth — Data Schema, API Contract & Prompt Rules

Dokumen ini menjadi acuan tunggal untuk pengembangan ML Pipeline, skema Pydantic FastAPI, dan generator pesan SLM.

---

## 1. Skema Dataset Training (15 Kolom dari Tim DS)

| # | Nama Kolom | Tipe | Peran | Aturan & Validasi |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `member_ref` | `string` | ID Anonim | Format `MBR-XXXX`. **Bukan fitur training**, hanya untuk tracking & `GroupSplit`. |
| 2 | `membership_duration_days` | `int` | Fitur Numerik | `> 0` (mayoritas `30`, bisa `90` untuk paket triwulan). |
| 3 | `days_to_expiry` | `int` | Fitur Numerik | Titik snapshot: `{7, 5, 2, 0}` (di API valid `>= 0` atau toleransi kecil jika terlambat). |
| 4 | `total_due` | `float` | Fitur Numerik | `> 0` (nominal rupiah). |
| 5 | `total_paid` | `float` | Fitur Numerik | `0 <= total_paid <= total_due`. |
| 6 | `outstanding_balance` | `float` | Fitur Numerik | `>= 0`, konsisten dengan `total_due - total_paid`. |
| 7 | `payment_completion_ratio` | `float` | Fitur Numerik | `0.0` – `1.0` (`total_paid / total_due`). |
| 8 | `installment_count` | `int` | Fitur Numerik | `>= 0` (`1` = lunas langsung, `> 1` = cicilan). |
| 9 | `late_payment_count` | `int` | Fitur Numerik | `0 <= late_payment_count <= installment_count`. |
| 10 | `days_since_last_payment` | `int \| null` | Fitur Numerik | `>= 0`, atau `null` / `-1` jika `total_paid == 0`. Pipeline wajib tangani `NaN`/`-1` secara konsisten. |
| 11 | `renewal_count` | `int` | Fitur Numerik | `>= 0` (`0` = member baru). |
| 12 | `previous_late_renewal_count` | `int` | Fitur Numerik | `0 <= previous_late_renewal_count <= renewal_count`. |
| 13 | `payment_method` | `string` | Fitur Kategorikal | Enum: `transfer`, `cash`, `qris`, `none` (jika belum bayar). |
| 14 | `package_type` | `string` | Fitur Kategorikal | Contoh: `bulanan_reguler`, `bulanan_pelajar`, `triwulan`. |
| 15 | `renewed_after_expiry` | `int` | **Target (Label)** | `1` = perpanjang setelah `end_date` (telat), `0` = tepat waktu. |

### Fitur Turunan (Dibuat di dalam `ml/features.py` — Tidak Perlu Dikirim Backend)
* `late_payment_ratio` = `late_payment_count / max(installment_count, 1)`
* `late_renewal_ratio` = `previous_late_renewal_count / max(renewal_count, 1)`
* `is_installment` = `1` jika `installment_count > 1` else `0`
* `is_new_member` = `1` jika `renewal_count == 0` else `0`
* `has_never_paid` = `1` jika `total_paid == 0` atau `days_since_last_payment` kosong/negatif else `0`

### Pemetaan Probabilitas ke `risk_level`
*(Threshold dapat dikalibrasi ulang berdasarkan PR/ROC curve setelah dataset final DS masuk)*
* `prob < 0.35` -> `"LOW"`
* `0.35 <= prob < 0.70` -> `"MEDIUM"`
* `prob >= 0.70` -> `"HIGH"`

---

## 2. Kontrak REST API (FastAPI <-> Backend Express)

### Autentikasi
* Header wajib untuk semua endpoint `/api/v1/*`: `X-API-Key: <AI_SERVICE_API_KEY>`
* Endpoint `GET /health` bersifat publik (tanpa API key) agar mudah di-ping untuk *keep-alive*.

### A. `GET /health`
**Response (`200 OK`):**
```json
{
  "status": "ok",
  "ml_model_loaded": true,
  "ml_model_version": "renewal-risk-v0-mock",
  "slm_loaded": true,
  "slm_model_name": "qwen2.5-0.5b-instruct-q4_k_m",
  "prompt_version": "wa-reminder-v1"
}
```

### B. `POST /api/v1/reminder-inference` (Endpoint Utama)
**Request Body (`application/json`):**
```json
{
  "member_ref": "MBR-0001",
  "offset_code": "H-5",
  "end_date": "2026-12-05",
  "payment_status": "sebagian",
  "membership_duration_days": 30,
  "days_to_expiry": 5,
  "total_due": 150000,
  "total_paid": 100000,
  "outstanding_balance": 50000,
  "payment_completion_ratio": 0.67,
  "installment_count": 2,
  "late_payment_count": 1,
  "days_since_last_payment": 10,
  "renewal_count": 2,
  "previous_late_renewal_count": 1,
  "payment_method": "transfer",
  "package_type": "bulanan_reguler"
}
```

**Aturan Validasi Pydantic (`schemas.py`):**
* `offset_code`: `Literal["H-7", "H-5", "H-2", "H-0"]`
* `payment_status`: `Literal["lunas", "sebagian", "belum_dibayar", "menunggak"]`
* `payment_method`: `Literal["transfer", "cash", "qris", "none"]` (atau `Optional` yang dinormalisasi ke `"none"`).
* `end_date`: Format ISO date `YYYY-MM-DD`.
* Cross-field validator:
  * `total_paid <= total_due`
  * `late_payment_count <= installment_count`
  * `previous_late_renewal_count <= renewal_count`
  * `days_since_last_payment`: `Optional[int]` (terima `None` atau `-1` saat `total_paid == 0`).

**Response (`200 OK`):**
```json
{
  "member_ref": "MBR-0001",
  "risk_level": "MEDIUM",
  "late_renewal_probability": 0.62,
  "model_version": "renewal-risk-v1",
  "prompt_version": "wa-reminder-v1",
  "draft_message": "Halo {{nama}}, masa aktif paket bulanan reguler Aisyah Gym Anda akan berakhir pada 2026-12-05 (5 hari lagi). Saat ini masih terdapat sisa tagihan Rp50.000. Silakan hubungi admin untuk informasi perpanjangan ya.",
  "is_fallback": false
}
```

**Error Responses:**
* `401 Unauthorized`: Header `X-API-Key` kosong atau salah.
* `422 Unprocessable Entity`: Validasi Pydantic gagal (mengembalikan detail field yang error).
* `500 Internal Server Error`: Kesalahan tak terduga pada sistem.

---

## 3. Aturan Generator Pesan (SLM & Fallback Template)

### Prinsip Pesan WhatsApp Aisyah Gym
* Bahasa Indonesia sopan, hangat, dan ringkas (2–4 kalimat, ideal < 450 karakter).
* **Wajib** menyapa dengan literal `{{nama}}`.
* **Wajib** menyebutkan tanggal berakhir (`end_date`) dan nama paket (`package_type` diformat rapi, mis. `bulanan_reguler` -> `Bulanan Reguler`).
* **Kondisional Tagihan:**
  * Jika `payment_status == "lunas"` atau `outstanding_balance == 0`: **Jangan** menyinggung tunggakan; fokus pada pengingat perpanjangan masa aktif.
  * Jika `outstanding_balance > 0`: Cantumkan nominal sisa tagihan dalam format Rupiah (`Rp50.000`).
* **Anti-Halusinasi (Output Validator):**
  * Dilarang mengarang diskon/promo, nominal denda, nomor rekening, atau link yang tidak diberikan di input.
  * Jika output SLM tidak mengandung `{{nama}}`, kosong, terlalu panjang (> 600 karakter), atau mengandung kata terlarang (mis. "diskon", "promo", "denda", "http"), sistem **wajib fallback** ke template deterministik (`is_fallback = true`).

### Matriks Nada Pesan (Tone Matrix)
* **`H-7` / `LOW`:** Ramah, informatif, sekadar mengingatkan lebih awal tanpa tekanan.
* **`H-5` / `MEDIUM`:** Sopan dan persuasif, mengingatkan sisa waktu & sisa tagihan (jika ada) agar latihan tidak terhenti.
* **`H-2` / `H-0` atau `HIGH`:** Tetap sopan, namun tegas & prioritas, mengajak segera konfirmasi ke admin Aisyah Gym hari ini agar masa aktif tetap berjalan lancar.