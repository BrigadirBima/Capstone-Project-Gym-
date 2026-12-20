# PRD — AI & Generative AI Service (Aisyah Gym)

## 1. Latar Belakang & Tujuan Produk
Aisyah Gym membutuhkan sistem otomatis untuk menekan keterlambatan perpanjangan membership dan tunggakan pembayaran bertahap. Layanan AI ini bertugas sebagai mesin intelijen di balik alur pengingat WhatsApp otomatis yang dipicu oleh Cron Job Backend pada jadwal **H-7, H-5, H-2, dan H-0** sebelum masa aktif berakhir.

Tujuan utama layanan ini:
1. Memprediksi tingkat risiko keterlambatan perpanjangan membership (**LOW / MEDIUM / HIGH**) berdasarkan data histori pembayaran dan perpanjangan yang anonim.
2. Menghasilkan draf pesan pengingat WhatsApp berbahasa Indonesia yang sopan, personal, kontekstual, dan bebas halusinasi secara mandiri (tanpa bergantung API LLM eksternal).
3. Menyediakan REST API yang tervalidasi, terdokumentasi otomatis (Swagger UI), tahan terhadap kegagalan/timeout (*graceful fallback*), dan siap di-deploy di lingkungan *free-tier* CPU.

## 2. Ruang Lingkup (Scope)

### In-Scope (MVP)
* **Model ML Klasifikasi Risiko:**
  * Pipeline preprocessing konsisten untuk training & inference (imputasi, scaling numerik, encoding kategorikal, dan *feature engineering*).
  * Penanganan *imbalanced data* khusus pada *train set*.
  * Perbandingan minimal 2 algoritma (Logistic Regression sebagai baseline vs Random Forest / XGBoost) dengan metrik utama **Macro F1** pada *held-out test set*.
  * Mapping probabilitas kelas positif (`renewed_after_expiry = 1`) menjadi kategori risiko (`LOW`, `MEDIUM`, `HIGH`).
* **Generator Pesan WA (SLM + Fallback):**
  * Menggunakan SLM lokal ringan (*quantized*) dengan *structured few-shot prompt* bahasa Indonesia.
  * Menyesuaikan nada pesan berdasarkan kombinasi `offset_code` (H-7/H-5/H-2/H-0), `risk_level`, dan `payment_status`.
  * Mekanisme *guardrail* output (wajib mengandung `{{nama}}`, tidak mengarang promo/denda, panjang pesan proporsional untuk WhatsApp).
  * **Rule-based fallback template** otomatis apabila SLM mengalami timeout, error, atau gagal lolos validasi output.
* **REST API Serving (FastAPI):**
  * Autentikasi `X-API-Key`.
  * Endpoint `GET /health` untuk *monitoring* dan *keep-alive ping*.
  * Endpoint utama gabungan `POST /api/v1/reminder-inference` (ML + SLM dalam 1 panggilan untuk menghemat *latency* & *cold start*).
  * Endpoint modular opsional (`POST /api/v1/predict-risk` dan `POST /api/v1/generate-reminder`) untuk kebutuhan pengujian terpisah.
  * Validasi ketat Pydantic v2 dengan respons error jelas (`400`/`422`/`401`/`500`) serta Swagger UI (`/docs`).
* **Dokumentasi & Pengujian:**
  * Pengujian otomatis (`pytest`) untuk API, ML pipeline, dan fallback.
  * Dokumentasi lengkap di `README.md` (rumusan masalah, preprocessing, tabel perbandingan model, confusion matrix, batasan data sintetis, arsitektur SLM/fallback).

### Out-of-Scope
* Integrasi langsung ke WhatsApp Gateway atau database PostgreSQL/MySQL (menjadi tanggung jawab Backend Express).
* Pengolahan PII (nama asli, nomor telepon, foto bukti transfer).
* Chatbot percakapan dua arah (sistem ini adalah generator draf pengingat satu arah).
* Reservasi Personal Trainer, manajemen stok, akuntansi, atau payment gateway.

## 3. Persyaratan Fungsional (Functional Requirements)
* **FR-01 (Prediksi Risiko):** Sistem menerima 13 fitur perilaku pembayaran & membership, mengembalikan `late_renewal_probability` (`0.0`–`1.0`) dan `risk_level` (`LOW` | `MEDIUM` | `HIGH`).
* **FR-02 (Generasi Pesan Kontekstual):** Sistem menghasilkan `draft_message` berbahasa Indonesia yang sopan, mencantumkan `{{nama}}`, tanggal berakhir (`end_date`), sisa hari, jenis paket, serta nominal `outstanding_balance` **hanya jika** status belum lunas (`outstanding_balance > 0`).
* **FR-03 (Fallback Otomatis):** Jika inferensi SLM melebihi batas *timeout* (default konfigurasi mis. `15` detik) atau menghasilkan teks yang melanggar aturan (*guardrail*), sistem otomatis mengembalikan pesan dari template cadangan dan menandai `"is_fallback": true` tanpa mengembalikan HTTP 500.
* **FR-04 (Auditability):** Setiap respons menyertakan `model_version` dan `prompt_version` agar Backend dapat mencatatnya ke tabel `ai_inference_logs`.
* **FR-05 (Validasi Ketat):** Payload yang tidak lengkap, tipe data salah, atau nilai di luar domain bisnis (mis. `total_paid > total_due` atau `outstanding_balance < 0`) wajib ditolak dengan HTTP `422`.

## 4. Persyaratan Non-Fungsional (Non-Functional Requirements)
* **NFR-01 (Performa & Latency):** Inferensi ML < 200 ms; total respons gabungan (ML + SLM di CPU) ditargetkan < 15 detik, dengan batas *timeout* fallback ketat agar tidak memblokir Cron Job Backend (timeout Backend 20–30 detik).
* **NFR-02 (Resource Free-Tier):** Memori total container (FastAPI + ML `.joblib` + SLM GGUF) harus aman di bawah batas RAM Hugging Face Spaces free-tier (target operasional < 4 GB RAM).
* **NFR-03 (Privasi):** Nol PII di request, response, maupun log aplikasi.
* **NFR-04 (Reproducibility):** Seluruh proses training ML menggunakan `random_state` tetap, tersimpan sebagai skrip bersih, dan mengekspor artefak versi jelas.

## 5. Kriteria Keberhasilan (Acceptance Criteria)
1. Endpoint `/health` dan `/api/v1/reminder-inference` berjalan online di Hugging Face Spaces dan dapat diuji lewat `/docs` (Swagger UI).
2. Payload valid menghasilkan `200 OK` dengan format JSON persis sesuai kontrak; payload invalid menghasilkan `422`; API key salah menghasilkan `401`.
3. Tersedia tabel perbandingan minimal 2 model ML (Logistic Regression vs Random Forest / XGBoost) dengan metrik **Macro F1** dan *confusion matrix* pada *held-out test set*.
4. Seluruh 12 kombinasi skenario pesan (`4 offset` × `3 risk level`) serta kondisi lunas vs belum lunas menghasilkan pesan Bahasa Indonesia yang sopan, akurat secara angka, dan bebas halusinasi (baik mode SLM maupun mode fallback).