# Ringkasan Pemodelan & Evaluasi Risiko Keterlambatan (`TC-06`) – Aisyah GYM Muslimah

**Proyek:** Aisyah Gym Management & Smart Reminder System (Tim Capstone A26-CS067)  
**Sumber Eksperimen:** `notebooks/04_feature_eng_split.ipynb` & `notebooks/05_modeling_evaluation.ipynb`  
**Artefak Model Benchmark (DS):** `models/risk_classifier_pipeline.joblib` (`aisyah-gym-risk-v2.0`)

---

## 1. Perumusan Masalah & Skema Partisi Data (Anti-*Data Leakage*)

Pemodelan bertujuan memprediksi probabilitas keterlambatan perpanjangan atau berhenti (*churn*) pada siklus keanggotaan bulanan/bundling (`renewed_after_expiry`: **`0`** = tepat waktu `69,18%`, **`1`** = terlambat $> 0$ hari atau berhenti `30,82%`).

Untuk menjamin **0 kebocoran data (*zero data leakage*)**, sebanyak **1.898 siklus historis** (`data/processed/model_ready.csv`) dipisahkan menggunakan **`StratifiedGroupKFold` berbasis `user_ref`** sehingga tidak ada satu pun pengguna yang muncul di lebih dari satu partisi:

| Partisi Data | Jumlah Baris | Proporsi | Irisan `user_ref` | Peran |
| :--- | :---: | :---: | :---: | :--- |
| `data/splits/train.csv` | **1.338** | 70,50% | 0 | Pelatihan model & *cross-validation* |
| `data/splits/val.csv` | **291** | 15,33% | 0 | Seleksi kandidat model & *hyperparameter tuning* |
| `data/splits/test.csv` | **269** | 14,17% | 0 | Evaluasi akhir (*held-out test set*, `TC-06`) |
| **Total** | **1.898** | **100,00%** | **0** | **Basis pelatihan & pengujian `TC-06`** |

---

## 2. Rekayasa Fitur (*Feature Engineering*) & Ruang Eksperimen

* **Fitur Input Kontrak (15 Fitur):** Seluruh 15 fitur dasar (`days_to_expiry`, `plan_price`, `plan_pt_quota`, `renewal_count`, `previous_late_renewal_count`, `avg_renewal_gap_days`, `failed_or_expired_orders_count`, `pt_topup_count`, `pt_sessions_completed_cycle`, `pt_noshow_or_cancel_count`, `pt_noshow_or_cancel_rate`, `remaining_pt_tokens`, `past_gym_daily_count`, `plan_category`, `payment_method`) telah diverifikasi sinkron 100% dengan `backend/src/` dan `models/model_metadata.json`.
* **Fitur Turunan (7 Fitur — `DomainFeatureBuilder`):** Dihitung otomatis di dalam *pipeline* (`models/feature_transformer.py`) sehingga total fitur latih menjadi **22 fitur**: `late_renewal_rate`, `failed_orders_per_cycle`, `has_failed_order`, `is_new_member`, `pt_utilization_ratio`, `has_pt_engagement`, dan `risk_history_flag`.
* **Komparasi 11 Konfigurasi Model:** Evaluasi mencakup 3 keluarga algoritma (**Logistic Regression**, **Random Forest**, dan **XGBoost**) pada skenario *Baseline (15 fitur)*, *+Feature Engineering (22 fitur)*, *+SMOTE*, *+FE + SMOTE*, dan *Tuned (Cross-Validation)*.

---

## 3. Model Benchmark Terpilih & Evaluasi *Holdout* (`test.csv`)

### 3.1 Model Benchmark Terbaik (Divisi Data Science)
* **Algoritma Pemenang:** **`XGBoost | Tuned (CV)`** (dengan `DomainFeatureBuilder`, tanpa SMOTE saat inferensi).
* **Performa Validasi (`val.csv`):** **Macro F1 = `0,651`** | **ROC-AUC = `0,723`**.
* **Serah Terima ke Layanan Produksi:** Artefak `models/risk_classifier_pipeline.joblib` dan `models/model_metadata.json` diserahkan ke tim Gen AI (FastAPI `POST /predict-risk`) sebagai *benchmark* resmi dengan kontrak 15 fitur input yang identik.

### 3.2 Kalibrasi 3 Tier Risiko pada *Held-Out Test Set* (`test.csv`, $n = 269$)
Probabilitas kelas positif ($p \in [0, 1]$) dipetakan ke tiga tingkat risiko operasional untuk menentukan prioritas *follow-up* admin dan nada pesan *Smart Reminder* WhatsApp:

| Kategori Risiko (`risk_level`) | Ambang Batas Skor (`score`) | Jumlah Siklus (`test.csv`) | Laju Aktual Telat/Berhenti | Rekomendasi Tindak Lanjut |
| :--- | :---: | :---: | :---: | :--- |
| **`RENDAH`** | $\text{score} < 0,35$ | $n = 72$ | **19,44%** | Pengingat rutin yang ramah dan ringkas. |
| **`SEDANG`** | $0,35 \le \text{score} < 0,65$ | $n = 141$ | **34,04%** | Pengingat proaktif dengan penekanan kemudahan bayar via QRIS/VA. |
| **`TINGGI`** | $\text{score} \ge 0,65$ | $n = 56$ | **48,21%** | Prioritas *follow-up* lebih awal (`H-7`/`H-5`) dengan nada empatik & bantuan admin. |

Hasil kalibrasi menunjukkan pemisahan risiko yang **monotonik** (*RENDAH* `19,44%` $\to$ *SEDANG* `34,04%` $\to$ *TINGGI* `48,21%`), membuktikan bahwa skor probabilitas model dapat diandalkan untuk mengurutkan prioritas tindak lanjut member di Web Admin React.js.

---

## 4. Daftar Visualisasi Evaluasi Model

Seluruh grafik hasil notebook `05_modeling_evaluation.ipynb` tersimpan di direktori `reports/figures modeling/`:

| No. | Nama Visualisasi | Lokasi File |
| :---: | :--- | :--- |
| 1 | Perbandingan 11 Konfigurasi Model pada *Validation Set* | `figures modeling/model_comparison_val.png` |
| 2 | Kurva ROC & *Precision-Recall* pada *Test Set* | `figures modeling/roc_pr_curves_test.png` |
| 3 | *Confusion Matrix* pada *Test Set* | `figures modeling/confusion_matrix_test.png` |
| 4 | Kalibrasi 3 Tier Risiko (`RENDAH`/`SEDANG`/`TINGGI`) | `figures modeling/risk_tier_calibration_test.png` |
| 5 | Top 10 *Feature Importance* Model Pemenang | `figures modeling/feature_importance_top10.png` |

---

## 5. Keterbatasan Model & Rekomendasi Pengembangan

Untuk menjaga transparansi teknis sesuai standar evaluasi, berikut adalah batasan utama model saat ini beserta langkah mitigasinya:

1. **Ketergantungan pada Data Sintetis Terkalibrasi:** Model dilatih pada dataset sintetis (`SEED=42`) yang meniru karakteristik operasional 210 anggota dan 8 paket resmi Aisyah Gym karena histori transaksi digital multi-siklus belum tersedia sebelum sistem dibangun. Pola musiman riil (seperti Ramadan, libur sekolah, atau promo lokal) belum sepenuhnya terekam sehingga **pelatihan ulang (*retraining*) wajib dilakukan** setelah data produksi riil terkumpul minimal 2–3 siklus bulanan.
2. ***Trade-off* Precision dan Recall pada Kelas Minoritas (`30,82%`):** Upaya menangkap sebanyak mungkin member yang berpotensi terlambat/berhenti (*Recall* tinggi) secara alami meningkatkan *false positive* (member yang sebenarnya akan memperpanjang tepat waktu tetap masuk daftar prioritas). Dampaknya dimitigasi dengan memetakan skor ke 3 tier risiko dan menerapkan aturan anti-*spam* **`BR-10`** yang otomatis membatalkan pengingat begitu pembayaran terkonfirmasi.
3. **Keterbatasan Sinyal Eksternal (*Unobserved Factors*):** Model hanya mengamati 15 fitur perilaku internal aplikasi (paket, riwayat keterlambatan, order gagal, token, sesi PT, dan akses harian). Faktor eksternal seperti perubahan kondisi finansial, pindah domisili, jadwal kerja, atau kondisi kesehatan member berada di luar jangkauan prediksi model.
4. **Kompatibilitas Versi Lingkungan Inferensi:** Artefak `models/risk_classifier_pipeline.joblib` diserialisasi menggunakan **`scikit-learn==1.6.1`** bersama modul kustom `models/feature_transformer.py`. Lingkungan *deployment* wajib mengunci versi `scikit-learn==1.6.1` (tercantum di `data-science/requirements.txt`) agar tidak terjadi kegagalan deserialisasi (`AttributeError`).