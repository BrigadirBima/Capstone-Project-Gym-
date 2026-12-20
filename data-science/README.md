# Data Science – Aisyah GYM Muslimah

**Proyek:** Aisyah Gym Management & Smart Reminder System (Tim Capstone A26-CS067)  
**Peran Divisi Data Science:** Perancangan skema & validasi data (14 tabel ERD anti-PII), *Exploratory Data Analysis* (`BQ-01`–`BQ-05`), *feature engineering* & pemodelan prediksi risiko keterlambatan perpanjangan (`TC-06`), serta perancangan prototipe & indikator bisnis (KPI) untuk dasbor analitik.

---

## 1. Struktur Direktori

```text
data-science/
├── README.md                              # Dokumentasi utama divisi Data Science
├── requirements.txt                       # Dependensi Python (termasuk scikit-learn==1.6.1 & Streamlit)
├── data/
│   ├── raw/                               # 14 dataset mentah sintetis dengan anomali terkontrol
│   ├── cleaned/                           # 14 tabel operasional bersih (lulus audit TC-05)
│   ├── processed/                         # Dataset siap model (model_ready.csv & sample_50_rows.csv)
│   ├── splits/                            # Partisi anti-leakage (train.csv, val.csv, test.csv)
│   └── sql/                               # Skrip PostgreSQL (schema.sql & seed.sql)
├── docs/
│   ├── business_insight.md                # Temuan EDA (BQ-01 s.d. BQ-05), pemetaan KPI Web vs EDA, & rekomendasi
│   ├── data_dictionary.md                 # Kamus data SSOT v2.0 (17 kolom ML, 7 fitur turunan, 14 tabel)
│   └── api_contract_backend_ai.md         # Kontrak API 15 fitur (Back-End ↔ FastAPI) & panduan integrasi
├── models/
│   ├── __init__.py
│   ├── feature_transformer.py             # Modul DomainFeatureBuilder (7 fitur turunan)
│   ├── model_metadata.json                # Kontrak 15 fitur input, ambang batas risiko, & metadata model
│   └── risk_classifier_pipeline.joblib    # Artefak pipeline model benchmark (XGBoost Tuned)
├── notebooks/
│   ├── 01_generate_synthetic.ipynb        # Generasi 14 tabel sintetis (SEED=42, acuan 2026-12-15)
│   ├── 02_wrangling_cleaning.ipynb        # Pembersihan anomali & ekspor schema.sql / seed.sql
│   ├── 03_eda_business_bq.ipynb           # EDA untuk menjawab BQ-01 s.d. BQ-05
│   ├── 04_feature_eng_split.ipynb         # Ekstraksi 15 fitur kronologis & StratifiedGroupKFold split
│   └── 05_modeling_evaluation.ipynb       # Eksperimen 11 konfigurasi model & evaluasi TC-06
├── reports/
│   ├── eda_summary_bq.md                  # Ringkasan otomatis tabel & metrik EDA
│   ├── modeling_summary_tc06.md           # Ringkasan eksperimen, evaluasi model (TC-06), & keterbatasan
│   ├── figures eda/                       # 5 grafik visualisasi EDA (eda_bq01 – eda_bq05)
│   └── figures modeling/                  # 5 grafik evaluasi model (komparasi, ROC/PR, CM, kalibrasi)
├── scripts/
│   └── validate_dataset.py                # Skrip audit otomatis 7 kelompok uji (TC-05)
└── streamlit/
    ├── dashboard_app.py                   # Prototipe dasbor interaktif DS (CSV/Excel & PostgreSQL)
    └── README.md                          # Dokumentasi acuan ke FS & alasan integrasi native
```

> **Catatan Lingkungan Notebook:** Seluruh notebook pada folder `notebooks/` dijalankan dan diuji di lingkungan **Google Colab**. Pastikan jalur direktori disesuaikan jika dijalankan di mesin lokal.

---

## 2. Ringkasan Data & Validasi (`TC-05`)

- **Basis Data:** 14 tabel operasional bersih (`data/cleaned/*.csv`) yang mencerminkan karakteristik operasional **210 anggota dan 8 paket resmi Aisyah GYM Muslimah** (`GYM_REGULER`, `PT_TOPUP`, `BUNDLING` A–D) dengan tanggal acuan demo **`2026-12-15`** (`SEED=42`).
- **Audit Otomatis (`scripts/validate_dataset.py`):** Lulus **7/7 kelompok uji (`exit code 0`)** mencakup kesesuaian skema 14 tabel ERD, 0 duplikasi *Primary Key*, 0 *null* kolom wajib, integritas *Foreign Key* & JSON *webhook* 100%, kepatuhan aturan bisnis `BR-01`–`BR-10` (*delivery rate* WA `96,27%`), format tanggal ISO, serta **0 kebocoran PII**.
- **Anti-*Data Leakage*:** Dataset `model_ready.csv` (**1.898 siklus historis**) dipisahkan menggunakan **`StratifiedGroupKFold` berbasis `user_ref`** menjadi `train.csv` (1.338), `val.csv` (291), dan `test.csv` (269) dengan **0 irisan pengguna** antar-partisi.

**Dokumentasi Rujukan:**
- Hasil analisis `BQ-01` s.d. `BQ-05` & pemetaan KPI Web vs EDA: [`docs/business_insight.md`](docs/business_insight.md)
- Kamus data 17 kolom ML, 7 fitur turunan, & 14 tabel ERD: [`docs/data_dictionary.md`](docs/data_dictionary.md)
- Kontrak integrasi Back-End ↔ FastAPI (15 fitur & query SQL): [`docs/api_contract_backend_ai.md`](docs/api_contract_backend_ai.md)

---

## 3. Pemodelan Prediksi Risiko (`TC-06`)

Model klasifikasi biner (`renewed_after_expiry`: `0` = tepat waktu `69,18%`, `1` = terlambat/berhenti `30,82%`) dilatih menggunakan **15 fitur kontrak SSOT** ditambah **7 fitur turunan** (`DomainFeatureBuilder` — total 22 fitur).

- **Perbandingan Model:** Sebanyak **11 konfigurasi eksperimen** dari 3 keluarga algoritma (**Logistic Regression**, **Random Forest**, dan **XGBoost**) dibandingkan pada skenario *Baseline (15 fitur)*, *+FE (22 fitur)*, *+SMOTE*, *+FE + SMOTE*, dan *Tuned (CV)*.
- **Model *Benchmark* Terbaik (Data Science):** **`XGBoost | Tuned (CV)`** dengan capaian pada *validation set* **Macro F1 `0,651`** dan **ROC-AUC `0,723`**, kemudian diserahkan ke tim Gen AI untuk layanan inferensi produksi (`POST /predict-risk`) dengan pemetaan 3 tier risiko terkalibrasi pada *held-out test set*:
  - **`RENDAH`** ($\text{score} < 0,35$) — aktual telat/berhenti `19,44%`
  - **`SEDANG`** ($0,35 \le \text{score} < 0,65$) — aktual telat/berhenti `34,04%`
  - **`TINGGI`** ($\text{score} \ge 0,65$) — aktual telat/berhenti `48,21%`

Detail lengkap eksperimen & evaluasi tersedia di [`reports/modeling_summary_tc06.md`](reports/modeling_summary_tc06.md).

---

## 4. Keterbatasan Data Sintetis & Keterbatasan Model

### A. Keterbatasan Data Sintetis
1. **Berbasis Pola Simulasi:** Karena data historis multi-siklus digital UMKM belum tersedia sebelum sistem dibangun, dataset (`SEED=42`) dihasilkan secara sintetis dengan mengacu pada proporsi operasional 210 anggota dan 8 paket resmi Aisyah Gym. Pola perilaku musiman riil (seperti Ramadan/libur panjang) belum sepenuhnya terekam.
2. **Sifat Analitis Non-Kausal:** Korelasi yang ditemukan pada EDA (seperti riwayat order `EXPIRED`/`CANCELLED` yang berasosiasi $2,72\times$ lebih tinggi dengan keterlambatan) bersifat observasional dan bukan pembuktian sebab-akibat kausal.
3. **Kebutuhan *Retraining*:** Model perlu dilatih dan dikalibrasi ulang setelah data transaksi riil multi-siklus terkumpul di PostgreSQL produksi.

### B. Keterbatasan Model Prediksi
1. ***Trade-off* Precision dan Recall pada Kelas Minoritas:** Dengan proporsi kelas positif `30,82%`, peningkatan *Recall* untuk menangkap sebanyak mungkin member berisiko `TINGGI` berpotensi meningkatkan *false positive*. Dampaknya dimitigasi dengan aturan anti-*spam* `BR-10` yang otomatis membatalkan pengingat begitu pembayaran terkonfirmasi.
2. **Keterbatasan Sinyal Eksternal:** Model hanya memanfaatkan 15 fitur internal aplikasi. Faktor eksternal di luar sistem (perubahan kondisi finansial, pindah domisili, atau kondisi kesehatan member) tidak dapat diamati oleh model.
3. **Ketergantungan Versi Pustaka:** Artefak `models/risk_classifier_pipeline.joblib` dilatih menggunakan **`scikit-learn==1.6.1`**, sehingga lingkungan inferensi wajib mengunci versi tersebut agar tidak terjadi kegagalan deserialisasi (`AttributeError`).

---

## 5. Dasbor Analitik Bisnis & Strategi Integrasi Native

Divisi Data Science merancang prototipe dasbor interaktif pada [`streamlit/dashboard_app.py`](streamlit/dashboard_app.py) (mendukung filter bisnis, unggah CSV/Excel, dan koneksi PostgreSQL) sebagai acuan spesifikasi indikator bisnis (KPI).

Untuk aplikasi produksi UMKM, tim Data Science dan Full-Stack menyepakati **integrasi *native*** ke antarmuka Web Admin (**React.js + Express.js + PostgreSQL**) alih-alih menyematkan *iframe* Streamlit. Pendekatan ini menghilangkan ketergantungan pada *port* Streamlit (`8501`) yang harus selalu menyala terpisah serta risiko *sleep mode / cold-start* pada layanan *hosting* gratis, sehingga admin Aisyah Gym cukup mengakses satu aplikasi terpadu yang stabil 24/7 dan tersinkronisasi *real-time* dengan PostgreSQL.

| Komponen Prototipe DS (`streamlit/dashboard_app.py`) | Implementasi Native Web Admin (`frontend/` & `backend/`) | Interaktivitas & Filter |
| :--- | :--- | :--- |
| **5 Kartu KPI Utama** (Total Member, Aktif, Akan Habis, Pendapatan, Risiko Tinggi) | `DashboardPage` (`AdminPages.jsx`) & `GET /api/v1/admin/dashboard` | Klik kartu KPI / segmen *Donut chart* langsung memfilter daftar member. |
| **Tren Pendapatan, Kategori Paket & Metode Bayar** | `DashboardPage` (14 hari), `ReportsPage` (6 bulan & komposisi kategori), `PaymentsPage` | *Hover tooltip* nominal rupiah, pencarian transaksi, & inspeksi log Midtrans. |
| **Status Membership, Risiko AI & Daftar Follow-up** | `DashboardPage` (Tabel Prioritas ber-*badge* risiko `%`), `MembersPage`, `RemindersPage` | Filter status, *sorting* skor risiko, serta pemicu *pipeline* AI & WA. |
| **Rekap Sesi Private PT per Trainer** | `ReportsPage` (Grafik Batang Bertumpuk per Trainer) & `BookingsPage` | Filter tanggal, trainer, status PT, serta tombol **Unduh CSV**. |

Penjelasan lengkap alasan arsitektur dan matriks keterlacakan tersedia di [`streamlit/README.md`](streamlit/README.md).

---

## 6. Cara Menjalankan Validasi & Prototipe Lokal

1. **Instalasi Dependensi:**
   ```bash
   cd data-science
   pip install -r requirements.txt
   ```
   *(Memasang `scikit-learn==1.6.1` untuk memuat model `.joblib` serta pustaka Streamlit/Plotly/PostgreSQL.)*

2. **Menjalankan Audit Kualitas Dataset (`TC-05`):**
   ```bash
   python scripts/validate_dataset.py
   ```

3. **Menjalankan Prototipe Dasbor Streamlit:**
   ```bash
   streamlit run streamlit/dashboard_app.py
   ```