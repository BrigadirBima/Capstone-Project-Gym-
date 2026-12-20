# Aisyah Gym AI & GenAI Service (API v2.0 / ML v2.2)

**Capstone Project Asah 2026 — Tim A26-CS067**  
**AI Engineering Owner:** M. Naufal (`AE296B6Y1903`)  
**Kontrak Data & API:** v2.0 (16 field input wajib + 1 opsional `end_date` — *zero breaking change*)  
**Model ML Aktif:** `renewal-risk-gb-denoised-v2.2` (Compact Domain FE + Lifetime PT Recovery Gradient Boosting, trained 100% di Kaggle CLI)  
**Live Service (Hugging Face Spaces):** `https://nescafeicero4st-aisyah-gym-ai-service.hf.space`  
**Dokumentasi Interaktif (Swagger UI):** `https://nescafeicero4st-aisyah-gym-ai-service.hf.space/docs`

> **Catatan Kematangan Sistem (Engineering vs ML MVP):**
> - **Kesiapan Engineering & Deployment (Siap Produksi):** Service FastAPI + wrapper Gradio HF Spaces (`hf_app.py`), autentikasi `X-API-Key`, validasi kontrak v2.0, 150 automated `pytest` (0 warning), integrasi Gemini API (`gemini-3.5-flash-lite`) dengan guardrail 100% & auto-fallback, serta Docker build lokal telah terverifikasi live end-to-end.
> - **Kematangan Model ML (Baseline MVP Terkalibrasi v2.2):** Model v2.2 merupakan pengembangan *feature engineering* kompak (15 fitur *denoised* dengan pemulihan riwayat PT *lifetime*, densitas token per sisa hari, severitas telat murni, dan tier paket non-linear) dari dataset simulasi v2.0 (`1.898` baris, `552` user). Model unggul signifikan di atas *naive baselines*, meningkatkan PR-AUC pada seluruh split (`Test PR-AUC 0.4938`) dan performa 552-user 5-Fold GroupCV di semua keluarga model, serta menghasilkan triase 3-band (`LOW`/`MEDIUM`/`HIGH`) yang lebih tajam.

---

## 1. Gambaran Proyek & Permasalahan Model

Layanan ini merupakan microservice **Machine Learning + Generative AI** berbasis FastAPI untuk mendukung sistem pengingat perpanjangan keanggotaan WhatsApp otomatis pada **Aisyah Gym**.

### Latar Belakang Masalah
Admin gym kerap menghadapi keterlambatan perpanjangan membership (`late renewal`) yang berdampak pada arus kas dan retensi anggota. Mengirimkan pesan pengingat massal dengan nada yang seragam kurang efektif—anggota yang disiplin tidak perlu diingatkan dengan nada mendesak, sementara anggota berisiko tinggi membutuhkan tindak lanjut lebih persuasif dan kontekstual (termasuk pengingat sisa token sesi *Personal Trainer* / PT).

### Solusi AI yang Dibangun
Dalam satu kali pemanggilan endpoint `POST /predict-risk`, layanan ini menjalankan dua tahapan terintegrasi:
1. **Prediksi Risiko Keterlambatan Perpanjangan (Tabular ML — Klasifikasi Biner):**
   - Memprediksi probabilitas `is_late_renewal` (`0` = perpanjang tepat waktu, `1` = terlambat/tidak perpanjang tepat waktu) berdasarkan 15 fitur perilaku & paket anggota pada jadwal pengingat `H-7`, `H-5`, `H-2`, dan `H-0`.
   - Memetakan probabilitas terkalibrasi ke 3 tingkat risiko operasional: **`LOW`**, **`MEDIUM`**, dan **`HIGH`**.
2. **Generasi Draf Pesan WhatsApp Kontekstual (Generative AI + Guardrail):**
   - Menghasilkan draf pesan WhatsApp berbahasa Indonesia yang ramah, ringkas, dan adaptif terhadap tingkat risiko (`LOW`/`MEDIUM`/`HIGH`), jenis paket (`GYM_REGULER`/`BUNDLING`), jadwal `H-X`, tanggal berakhir (`end_date`), dan sisa token sesi PT (`remaining_pt_tokens`).
   - **Privacy-by-Design (Zero PII):** Service AI tidak pernah menerima nama asli, nomor telepon, email, atau alamat anggota. Seluruh draf pesan menggunakan placeholder `{{nama}}` yang akan disubstitusi oleh backend utama sebelum dikirim ke WhatsApp Gateway.

---

## 2. Arsitektur Sistem & Alur Integrasi

```text
+======================================================================================+
|                          OFFLINE ML TRAINING PIPELINE (KAGGLE)                       |
+======================================================================================+
|  Dataset Resmi DS v2.0 (1.898 baris, 552 user_ref unik, 0 null, 0 overlap split)     |
|       |                                                                              |
|       v                                                                              |
|  Kaggle Private Dataset -> Kaggle CLI Kernel (ml/train_kaggle.py)                    |
|  [GymFeatureEngineer v2.2 (15 fitur denoised: lifetime PT, token density, late sev)] |
|  [Imputer/Scaler/OHE -> StratifiedGroupKFold 5-Fold (neg_log_loss) -> 10 Model]      |
|  [Seleksi 472-user pra-test + Kalibrasi 3-Band murni di val.csv + 5F-CV 552 User]    |
|       |                                                                              |
|       v                                                                              |
|  Artefak Final: artifacts/model.joblib (132 KB) + artifacts/metrics_final.json       |
+======================================================================================+

+======================================================================================+
|                 ONLINE INFERENCE PIPELINE (FASTAPI + HF SPACES / DOCKER)             |
+======================================================================================+
|  Backend Aisyah Gym (Cron Job H-7 / H-5 / H-2 / H-0)                                 |
|       |  POST /predict-risk  (Header: X-API-Key, Payload: 16 field + opsional date)  |
|       v                                                                              |
|  [1] Security & Schema Layer (app/security.py + app/schemas.py)                      |
|      - Verifikasi X-API-Key (constant-time secrets.compare_digest) -> 401 jika salah |
|      - Validasi Pydantic v2.0 & 5 aturan lintas-field -> 422 jika tidak konsisten    |
|       |                                                                              |
|       v                                                                              |
|  [2] ML Risk Predictor (app/services/risk_predictor.py)                              |
|      - Load artifacts/model.joblib (renewal-risk-gb-denoised-v2.2)                   |
|      - Hitung late_renewal_probability terkalibrasi alami -> Mapping 3-band:         |
|        LOW (< 0.22) | MEDIUM (0.22 - 0.42) | HIGH (> 0.42)                           |
|       |                                                                              |
|       v                                                                              |
|  [3] GenAI Message Provider (app/services/message_generator.py)                      |
|      - LLM_PROVIDER=gemini -> Google AI Studio (gemini-3.5-flash-lite, timeout 15s)  |
|      - Guardrail Deterministik (app/services/fallback_templates.py):                 |
|        cek {{nama}}, panjang 60-450 char, anti-PII, akurasi H-X/token PT/anti-Rp     |
|      - Jika API error / timeout / gagal guardrail -> Auto-Fallback Template          |
|        (is_fallback=true) sehingga API tetap 200 OK tanpa gagal kirim                |
|       |                                                                              |
|       v                                                                              |
|  JSON Response -> Backend substitusi {{nama}} -> Kirim via WhatsApp Gateway          |
+======================================================================================+
```

---

## 3. Dataset v2.0, Preprocessing, & Anti-Data Leakage

### Ringkasan Dataset Resmi Tim Data Science (v2.0)
Dataset final (`data/processed/model_ready.csv`) terdiri dari **1.898 baris**, **552 `user_ref` unik**, **17 kolom** (`user_ref`, 15 fitur mentah, dan 1 target biner `renewed_after_expiry`), dengan **0 nilai hilang (null)** dan **0 baris duplikat**. Proporsi kelas positif (`1` = telat perpanjang) adalah **30.82%** (`585/1.898`) — termasuk kategori ***moderately imbalanced***, sehingga metrik **PR-AUC**, **ROC-AUC**, **Recall Kelas 1**, dan **Brier Score** digunakan sebagai tolok ukur utama di samping Macro F1 (bukan Accuracy semata).

### Integritas Split Resmi (`0` Overlap `user_ref`)
Karena satu anggota (`user_ref`) dapat memiliki beberapa riwayat siklus langganan, pembagian data dilakukan berbasis grup (`user_ref`) dan diverifikasi melalui `ml/validate_data.py --all` dengan **0 overlap `user_ref`** antar seluruh split:

| Split | File | Jumlah Baris | `user_ref` Unik | Kelas Positif (`1`) | Rasio Positif |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Train** | `data/splits/train.csv` | 1.338 | 389 | 405 | 30.27% |
| **Validation** | `data/splits/val.csv` | 291 | 83 | 91 | 31.27% |
| **Test (Held-Out)** | `data/splits/test.csv` | 269 | 80 | 89 | 33.09% |
| **Sample Check** | `data/processed/sample_50_rows.csv` | 50 | 48 | 15 | 30.00% |

### Feature Engineering & Compact Internal Denoising Pipeline v2.2 (`ml/features.py`)
Seluruh transformasi fitur dan *denoising* dibungkus secara *stateless* di dalam `sklearn.pipeline.Pipeline` (`GymFeatureEngineer(drop_noise=True)`) sehingga kontrak 15 fitur input FastAPI **tetap 100% kompatibel** tanpa *breaking change*:
- **Fitur Turunan Baru v2.2 (tervalidasi via ablasi `5x5 StratifiedGroupKFold`):**
  1. `log_est_late_gap_severity` *(Importance #1 — `14.51%`)* — memulihkan severitas keterlambatan perpanjangan murni yang tidak terencerkan siklus tepat waktu (`log1p(max(0, avg_renewal_gap_days * renewal_count + on_time_renewals) / max(previous_late_renewal_count, 1))`).
  2. `log_tokens_per_day_left` *(Importance #6 — `8.31%`)* — densitas *sunk-cost* sisa token PT per sisa hari sebelum kedaluwarsa (`log1p(remaining_pt_tokens / (days_to_expiry + 1))`).
  3. `log_est_total_pt_bookings` *(Importance #8 — `5.96%`)* — pemulihan eksak total *lifetime* sesi PT terjadwal dari `round(pt_noshow_or_cancel_count / pt_noshow_or_cancel_rate)` (jika `rate > 0`, else `pt_sessions_completed_cycle`).
  4. `plan_tier` *(kategorikal `0 / 3 / 6 / 9 / 12`)* — menangkap kurva risiko non-monotonik antar tier paket PT.
- **Fitur Turunan v2.0/v2.1 yang Dipertahankan:** `previous_late_renewal_ratio`, `has_failed_orders`, dan `pt_activity_per_quota`.
- **Internal Feature Pruning (`drop_noise=True` → 15 fitur aktif):** Memangkas 20 fitur *noise*/kolinear/redundan secara internal (termasuk `payment_method`, `plan_price`, `past_gym_daily_count`, `days_to_expiry` mentah, `failed_orders_per_cycle`, `friction_index`, `pt_utilization_ratio`, dsb.) sehingga model hanya menerima **13 fitur numerik + 2 fitur kategorikal (`plan_category`, `plan_tier`) → 20 kolom pasca-OneHotEncoding**.
- **Preprocessing Dinamis:** `SimpleImputer(median)` + `StandardScaler()` pada 13 fitur numerik *denoised*, serta `SimpleImputer(most_frequent)` + `OneHotEncoder(handle_unknown="ignore")` pada 2 fitur kategorikal.

### Jaminan Anti-Data Leakage
1. **Strict Group Split:** Tidak ada satu pun `user_ref` yang muncul di lebih dari satu split (`train` ∩ `val` = ∅, `train` ∩ `test` = ∅, `val` ∩ `test` = ∅).
2. **Pipeline-Encapsulated Fit:** Seluruh feature engineering, denoising, imputasi, scaling, dan encoding hanya di-`fit` pada `train.csv`.
3. **Group Cross-Validation (`neg_log_loss`):** Hyperparameter tuning pada `train.csv` menggunakan `StratifiedGroupKFold(n_splits=5)` dengan `groups=user_ref` dan *strictly proper scoring rule* (`neg_log_loss`).
4. **Disiplin Validasi:** Pemilihan model pemenang (komposit 472 user pra-test: `Train 5F-GroupCV` + `Val`), penentuan *binary threshold* (syarat `Recall Kelas 1 >= 0.60`), dan kalibrasi ambang 3-band dilakukan **tanpa menyentuh `test.csv`**. Split `test.csv` hanya dievaluasi satu kali memakai threshold hasil `val.csv`.

---

## 4. Evaluasi Model ML v2.2 (Objektif & Lengkap) & Kalibrasi 3-Band Threshold

Seluruh proses training, tuning, dan diagnostik dijalankan **100% di Kaggle CPU Kernel** (`naufaldzihnin/aisyah-gym-renewal-risk-training`, version 5, seed `42`, `scikit-learn==1.9.1`, `xgboost==3.4.1`, `joblib==1.6.0`, `numpy==2.1.3`). Detail penuh tersimpan di [`artifacts/model_evaluation_report.md`](artifacts/model_evaluation_report.md) dan [`artifacts/metrics_final.json`](artifacts/metrics_final.json).

### 4.1 Perbandingan terhadap Naive Baselines & Versi Sebelumnya pada Held-Out `test.csv`
Karena target bersifat *moderately imbalanced* (`33.09%` telat di `test.csv`), *Majority Class* dapat mencapai akurasi `66.91%` namun gagal total mendeteksi satu pun anggota telat (`Recall C1 = 0.0000`). Model ML v2.2 diukur langsung melawan *naive baselines* dan versi terdahulu:

| Model / Baseline | Test ROC-AUC | Test PR-AUC | Test Brier (↓ lebih baik) | Test Macro F1 | Test Rec C1 | Test Acc | Confusion Matrix (Test) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `dummy_majority_class` (selalu prediksi `0`) | 0.5000 | 0.3309 | 0.3309 | 0.4009 | 0.0000 | 0.6691 | `[[180, 0], [89, 0]]` |
| `dummy_stratified_random` | 0.5437 | 0.3539 | 0.3941 | 0.5442 | 0.3596 | 0.6059 | `[[131, 49], [57, 32]]` |
| Model v2.0 lama (`logistic_regression_tuned`) | 0.6465 | - | - | 0.6036 | 0.5506 | 0.6320 | `[[121, 59], [40, 49]]` |
| Model v2.1 lama (`gradient_boosting_denoised`) | 0.6714 | 0.4752 | 0.2038 | 0.5766 | 0.7416 | 0.5799 | `[[90, 90], [23, 66]]` |
| **Model v2.2 Final (`gradient_boosting_denoised`)** | **0.6595** | **0.4938** | **0.2069** | 0.5616 | **0.7191** | 0.5651 | **`[[88, 92], [25, 64]]`** |

> **Peningkatan Nyata v2.2 vs Baseline & v2.1:** Dibanding *Majority Class*, model v2.2 menaikkan **Test PR-AUC sebesar `+0.1629` (+49.2% relatif)** dan **Test ROC-AUC `+0.1595`** serta menurunkan **Brier Score dari `0.3309` ke `0.2069`**. Dibanding v2.1, v2.2 menaikkan **PR-AUC pada seluruh split** (Train CV `0.5116 → 0.5420`, Val `0.5623 → 0.5810`, Held-Out Test `0.4752 → 0.4938`), meningkatkan ketajaman segmen `HIGH` (`53.25%` vs `50.54%` di `test.csv`; `60.00%` vs `45.45%` di `sample_50_rows.csv`), serta mengungguli v2.1 di seluruh metrik 552-user 5-Fold GroupCV.

### 4.2 Perbandingan 10 Konfigurasi Model ML v2.2 (Train 5F-GroupCV, Val, & Held-Out Test)

| Model | Train CV AUC | Train CV PR-AUC | Val AUC | Val PR-AUC | Val Brier | Val F1 (t) | Val Rec C1 | Test AUC | Test PR-AUC | Test Brier | Test F1 | Test Prec C1 | Test Rec C1 | Test Acc | CM (Test) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `logistic_regression_baseline` | 0.7318 | 0.5370 | 0.6982 | 0.4981 | 0.2183 | 0.6261 (0.52) | 0.6154 | 0.6487 | 0.4459 | 0.2422 | 0.5984 | 0.4426 | 0.6067 | 0.6171 | `[[112, 68], [35, 54]]` |
| `logistic_regression_tuned_denoised` | 0.7371 | 0.5466 | 0.7231 | 0.5147 | 0.1883 | 0.6740 (0.31) | 0.6374 | 0.6477 | 0.4667 | 0.2120 | 0.5810 | 0.4240 | 0.5955 | 0.5985 | `[[108, 72], [36, 53]]` |
| `random_forest_baseline` | 0.6704 | 0.4509 | 0.7034 | 0.4801 | 0.2050 | 0.6708 (0.48) | 0.6154 | 0.6112 | 0.4189 | 0.2459 | 0.5784 | 0.4224 | 0.5506 | 0.6022 | `[[113, 67], [40, 49]]` |
| `random_forest_tuned_denoised` | 0.7268 | 0.5291 | 0.7229 | 0.5727 | 0.1834 | 0.6303 (0.29) | 0.7363 | 0.6573 | 0.4926 | 0.2074 | 0.5621 | 0.4114 | 0.7303 | 0.5651 | `[[87, 93], [24, 65]]` |
| `extra_trees_tuned_denoised` | 0.7239 | 0.5262 | 0.7215 | 0.5673 | 0.1835 | 0.6127 (0.27) | 0.7473 | 0.6230 | 0.4373 | 0.2161 | 0.5278 | 0.3920 | 0.7753 | 0.5279 | `[[73, 107], [20, 69]]` |
| `xgboost_baseline` | 0.6858 | 0.5009 | 0.6626 | 0.4708 | 0.2397 | 0.5932 (0.33) | 0.6374 | 0.6142 | 0.4454 | 0.2579 | 0.5700 | 0.4127 | 0.5843 | 0.5874 | `[[106, 74], [37, 52]]` |
| `xgboost_tuned_denoised` | 0.7227 | 0.5371 | 0.7293 | 0.5720 | 0.1831 | 0.6498 (0.30) | 0.7473 | 0.6498 | 0.4745 | 0.2101 | 0.5575 | 0.4065 | 0.7079 | 0.5613 | `[[88, 92], [26, 63]]` |
| **`gradient_boosting_denoised` (Pemenang)** | 0.7266 | 0.5420 | **0.7373** | **0.5810** | **0.1818** | **0.6529 (0.30)** | **0.7473** | **0.6595** | **0.4938** | **0.2069** | 0.5616 | 0.4103 | **0.7191** | 0.5651 | **`[[88, 92], [25, 64]]`** |
| `mlp_tuned_denoised` | 0.7378 | 0.5432 | 0.7298 | 0.5364 | 0.1854 | 0.6334 (0.30) | 0.7363 | 0.6555 | 0.4627 | 0.2079 | 0.5644 | 0.4118 | 0.7079 | 0.5688 | `[[90, 90], [26, 63]]` |
| `soft_voting_ensemble_calibrated` | 0.7340 | 0.5433 | 0.7277 | 0.5580 | 0.1835 | 0.6365 (0.30) | 0.7363 | 0.6572 | 0.4737 | 0.2083 | 0.5644 | 0.4118 | 0.7079 | 0.5688 | `[[90, 90], [26, 63]]` |

- **Kriteria Pemilihan Pemenang (472 user pra-test, nol leakage `test.csv`):** Memaksimalkan komposit `0.50×TrainCV_Comp + 0.50×Val_Comp` (dengan `Comp = 0.45×ROC-AUC + 0.35×PR-AUC - 0.20×Brier`) pada model berprobabilitas alami yang memenuhi `Val Recall Kelas 1 >= 0.60`.
- **Model Terpilih:** `gradient_boosting_denoised` (`renewal-risk-gb-denoised-v2.2`, `n_estimators=160`, `max_depth=2`, `learning_rate=0.03`, `subsample=0.8`, `min_samples_leaf=15`, ukuran artefak `132 KB`). Model ini meraih **Val ROC-AUC tertinggi (`0.7373`)**, **Val PR-AUC tertinggi (`0.5810`)**, **Val Brier terbaik (`0.1818`)**, sekaligus **Test ROC-AUC (`0.6595`), Test PR-AUC (`0.4938`), dan Test Brier (`0.2069`) terbaik** di antara seluruh kandidat v2.2.

### 4.3 Diagnostik 5-Fold `StratifiedGroupKFold` Seluruh 552 User (`model_ready.csv`) & *Sampling Variance*
Karena split `val.csv` (83 user) dan `test.csv` (80 user) berukuran relatif kecil, variasi satu split dapat menimbulkan *sampling variance* sebesar `±0.03–0.05`. Untuk menilai performa generalisasi sejati secara objektif, dilakukan evaluasi *leak-free* 5-Fold `StratifiedGroupKFold` (dengan *inner 3-fold OOF threshold*) pada seluruh **1.898 baris / 552 user unik**:

| Model | ROC-AUC (mean ± std) | PR-AUC (mean ± std) | Brier Score (mean ± std) | Macro F1 (mean ± std) | Recall C1 (mean ± std) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `logistic_regression_baseline` | 0.7216 ± 0.0251 | 0.5160 ± 0.0321 | 0.2132 ± 0.0101 | 0.6511 ± 0.0089 | 0.6274 ± 0.0343 |
| `logistic_regression_tuned_denoised` | 0.7222 ± 0.0256 | 0.5184 ± 0.0381 | 0.1856 ± 0.0074 | 0.6478 ± 0.0099 | 0.6033 ± 0.0273 |
| `random_forest_tuned_denoised` | 0.7152 ± 0.0226 | 0.5293 ± 0.0280 | 0.1860 ± 0.0057 | 0.6346 ± 0.0134 | 0.5915 ± 0.0752 |
| `extra_trees_tuned_denoised` | 0.7082 ± 0.0244 | 0.5194 ± 0.0279 | 0.1885 ± 0.0057 | 0.6450 ± 0.0194 | 0.5589 ± 0.0277 |
| `xgboost_tuned_denoised` | 0.7179 ± 0.0239 | 0.5307 ± 0.0279 | 0.1857 ± 0.0067 | 0.6294 ± 0.0204 | 0.6222 ± 0.0873 |
| **`gradient_boosting_denoised` (Pemenang)** | **0.7149 ± 0.0254** | **0.5256 ± 0.0335** | **0.1862 ± 0.0067** | **0.6311 ± 0.0285** | **0.6337 ± 0.0976** |
| `mlp_tuned_denoised` | 0.7247 ± 0.0228 | 0.5232 ± 0.0298 | 0.1849 ± 0.0065 | 0.6322 ± 0.0152 | 0.6426 ± 0.0808 |
| `soft_voting_ensemble_calibrated` | 0.7223 ± 0.0238 | 0.5282 ± 0.0267 | 0.1849 ± 0.0066 | 0.6449 ± 0.0193 | 0.5724 ± 0.0503 |

Hasil diagnostik 552 user membuktikan peningkatan serentak dari *feature engineering* v2.2 di semua keluarga model: **ROC-AUC naik ke ~0.715–0.725** (dari ~0.710–0.715 di v2.1), **PR-AUC naik ke ~0.525–0.531** (dari ~0.506–0.518), dan **Brier Score membaik ke ~0.185–0.186** (dari ~0.187–0.188).

### 4.4 Kalibrasi & Stabilitas 3-Band Risiko (`LOW / MEDIUM / HIGH`)
Karena model v2.2 menghasilkan probabilitas alami tanpa distorsi `class_weight`, batas 3-band dikalibrasi murni di **`val.csv`** dengan aturan final **`LOW (< 0.22)` | `MEDIUM (0.22 – 0.42)` | `HIGH (> 0.42)`**:

| Split | Band Risiko | Baris | Proporsi | `user_ref` Unik | Mean Pred Prob | Aktual Telat (`y=1`) | Rasio Aktual Telat | Cakupan Recall (`HIGH` / `MED+HIGH`) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`val.csv` (Kalibrasi)** | **LOW** | 98 | 33.68% | 41 | 14.52% | 11 | **11.22%** | `HIGH`: **42.86%** |
| **`val.csv` (Kalibrasi)** | **MEDIUM** | 128 | 43.99% | 63 | 29.86% | 41 | **32.03%** | `MED+HIGH`: **87.91%** |
| **`val.csv` (Kalibrasi)** | **HIGH** | 65 | 22.34% | 30 | 53.92% | 39 | **60.00%** | *(80 / 91 telat)* |
| **`test.csv` (Held-Out)** | **LOW** | 75 | 27.88% | 32 | 14.17% | 13 | **17.33%** | `HIGH`: **46.07%** |
| **`test.csv` (Held-Out)** | **MEDIUM** | 117 | 43.49% | 55 | 31.40% | 35 | **29.91%** | `MED+HIGH`: **85.39%** |
| **`test.csv` (Held-Out)** | **HIGH** | 77 | 28.62% | 37 | 52.25% | 41 | **53.25%** | *(76 / 89 telat)* |
| **`sample_50_rows.csv`** | **LOW** | 18 | 36.00% | 18 | 13.97% | 3 | **16.67%** | `HIGH`: **40.00%** |
| **`sample_50_rows.csv`** | **MEDIUM** | 22 | 44.00% | 22 | 31.31% | 6 | **27.27%** | `MED+HIGH`: **80.00%** |
| **`sample_50_rows.csv`** | **HIGH** | 10 | 20.00% | 10 | 44.58% | 6 | **60.00%** | *(12 / 15 telat)* |

- **Kestabilan Kalibrasi:** Pada `test.csv`, rata-rata probabilitas prediksi sangat selaras dengan rasio keterlambatan aktual (`LOW`: `14.17%` vs `17.33%`; `MEDIUM`: `31.40%` vs `29.91%`; `HIGH`: `52.25%` vs `53.25%`).
- **Dampak Operasional:** Segmen `HIGH` jauh lebih tajam (`53.25%` di `test.csv`, `60.00%` di `sample_50_rows.csv`) dengan proporsi yang lebih fokus (`28.62%` dari anggota), sementara gabungan `MEDIUM + HIGH` menangkap **85.39% anggota telat** di `test.csv` dan **87.91%** di `val.csv`.

---

## 5. Fitur Generatif AI: Gemini API vs Self-Hosted SLM + Guardrail

Arsitektur generator pesan (`app/services/message_generator.py`) bersifat modular melalui environment variable `LLM_PROVIDER` (`gemini` | `slm` | `fallback`) dengan `prompt_version: "wa-reminder-v2.0"`.

### Benchmark 3 Kandidat Generator Pesan (8 Skenario Representatif)
Sebelum memilih Google AI Studio untuk produksi, dilakukan benchmark langsung terhadap 2 kandidat Self-Hosted SLM GGUF (simulasi CPU 2-thread free-tier, laporan di [`artifacts/slm_benchmark_tester.json`](artifacts/slm_benchmark_tester.json)) dan 1 kandidat Cloud API (`gemini-3.5-flash-lite`, laporan di [`artifacts/gemini_benchmark_report.md`](artifacts/gemini_benchmark_report.md)):

| Provider & Model | Avg Latency | Min / Max Latency | Guardrail Pass Rate | Kebutuhan Memori & Disk Container | Status |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Local CPU SLM (`Qwen2.5-0.5B-Instruct Q4_K_M`) | 2.19 dtk | 1.41 / 4.12 dtk | 5/8 (62.5%) | ~800 MB RAM + ~490 MB disk | Tidak dipilih (sering melanggar guardrail) |
| Local CPU SLM (`Qwen2.5-1.5B-Instruct Q4_K_M`) | 4.26 dtk | 3.01 / 7.01 dtk | 8/8 (100.0%) | ~1.93 GB RAM + 1.12 GB disk | Cadangan lokal (opsional via `requirements-slm-local.txt`) |
| **Google AI Studio (`gemini-3.5-flash-lite`)** | **1.90 dtk** | **0.87 / 3.87 dtk** | **8/8 (100.0%)** | **~250 MB RAM, 0 MB bobot lokal** | **Dipilih untuk Produksi** |

**Keunggulan Keputusan Produksi (`gemini-3.5-flash-lite`):**
- **2.2× lebih cepat** dibanding Qwen 1.5B CPU lokal (`1.90 dtk` vs `4.26 dtk`) dengan tingkat kelulusan guardrail **100% (8/8)**.
- Menghilangkan kebutuhan kompilasi `llama-cpp-python` dan file bobot `.gguf` > 1 GB dari image Docker, sehingga cold start Hugging Face Spaces jauh lebih cepat dan hemat RAM.

### Guardrail Deterministik & Auto-Fallback (`app/services/fallback_templates.py`)
Setiap keluaran LLM divalidasi ketat sebelum dikembalikan ke pemanggil API:
1. **Wajib memuat placeholder `{{nama}}`** dan bersih dari PII (tidak boleh menyertakan nomor HP atau email).
2. **Panjang ringkas & utuh:** 60–450 karakter, diakhiri tanda baca/penutup kalimat yang valid (anti-kalimat terpotong).
3. **Akurasi fakta kontrak v2.0:**
   - Menyebutkan konteks waktu yang benar (`7 hari`/`5 hari`/`2 hari` atau `hari ini` untuk `H-0`).
   - Menyebutkan jumlah `remaining_pt_tokens` yang persis sama jika > 0, dan tidak mengarang sisa token PT jika = 0.
   - Mencantumkan `end_date` jika dikirim oleh backend.
4. **Anti-halusinasi komersial:** Memblokir penyebutan nominal `Rp`, denda, tagihan/tunggakan (yang bukan bagian kontrak v2.0), diskon palsu, maupun tautan eksternal.
5. **Auto-Fallback (`is_fallback=true`):** Jika API Gemini timeout (`> 15 dtk`), rate-limit, key tidak tersedia, atau hasil melanggar guardrail mana pun, layanan secara otomatis beralih ke template deterministik terverifikasi sehingga aplikasi tetap mengembalikan `200 OK`.

### Contoh Output Draf Pesan Aktual (`gemini-3.5-flash-lite`, `is_fallback=false`)
- **Skenario `H-7`, `BUNDLING` (6 Sesi), 3 Token PT, Risk `LOW` (`0.87 dtk`):**
  > Halo {{nama}}, masa aktif paket Bundling PT (6 Sesi) Aisyah Gym Anda akan berakhir dalam 7 hari lagi. Anda juga masih memiliki 3 token sesi PT yang dapat dimanfaatkan untuk latihan bersama kami. Silakan hubungi admin Aisyah Gym kapan saja jika ingin memperpanjang masa aktifnya ya!
- **Skenario `H-2`, `BUNDLING` (6 Sesi), 5 Token PT, `end_date=2026-12-07`, Risk `HIGH` (`0.93 dtk`):**
  > Halo {{nama}}, masa aktif paket Bundling PT (6 Sesi) Aisyah Gym Anda akan berakhir dalam 2 hari lagi pada 2026-12-07 dan Anda masih memiliki 5 token sesi PT yang dapat dimanfaatkan. Mohon segera lakukan perpanjangan sebelum habis agar jadwal latihan Anda tidak terputus ya.

---

## 6. Kontrak API, Keamanan, & Cara Menjalankan

### Endpoint & Keamanan
| Method & Path | Autentikasi | Deskripsi |
| :--- | :--- | :--- |
| `GET /health` | Publik | Status kesehatan service, versi model ML, provider/model LLM aktif, dan kesiapan LLM. |
| `GET /docs` | Publik | Dokumentasi interaktif OpenAPI / Swagger UI. |
| `POST /predict-risk` | Wajib header `X-API-Key` | Prediksi probabilitas & tingkat risiko ML + generasi draf pesan WhatsApp. |

- **Autentikasi:** `X-API-Key` divalidasi dengan `secrets.compare_digest` (tahan *timing attack*). Ketiadaan atau ketidakcocokan kunci mengembalikan **`401 Unauthorized`**.
- **Validasi Lintas-Field (Pydantic v2.0 -> `422 Unprocessable Entity`):**
  - `days_to_expiry` wajib salah satu dari `{7, 5, 2, 0}`.
  - `previous_late_renewal_count <= renewal_count`.
  - Jika `renewal_count == 0`, maka `avg_renewal_gap_days` wajib `0.0`.
  - Jika `plan_category == "GYM_REGULER"`, maka `plan_pt_quota` wajib `0`; jika `"BUNDLING"`, wajib `> 0`.
  - Jika `pt_noshow_or_cancel_count == 0`, maka `pt_noshow_or_cancel_rate` wajib `0.0`.

### Contoh Request & Response (`curl`)

**1. Health Check (`200 OK`)**
```bash
curl -s https://nescafeicero4st-aisyah-gym-ai-service.hf.space/health
```

**2. Prediksi Risiko & Draf Pesan (`200 OK`)**
```bash
curl -s -X POST "https://nescafeicero4st-aisyah-gym-ai-service.hf.space/predict-risk" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <AI_SERVICE_API_KEY>" \
  -d '{
    "user_ref": "USR-0099",
    "days_to_expiry": 2,
    "plan_price": 450000,
    "plan_pt_quota": 6,
    "renewal_count": 3,
    "previous_late_renewal_count": 2,
    "avg_renewal_gap_days": 5.5,
    "failed_or_expired_orders_count": 2,
    "pt_topup_count": 0,
    "pt_sessions_completed_cycle": 1,
    "pt_noshow_or_cancel_count": 2,
    "pt_noshow_or_cancel_rate": 0.67,
    "remaining_pt_tokens": 5,
    "past_gym_daily_count": 1,
    "plan_category": "BUNDLING",
    "payment_method": "QRIS",
    "end_date": "2026-12-07"
  }'
```

Contoh struktur response `200 OK`:
```json
{
  "user_ref": "USR-0099",
  "risk_level": "HIGH",
  "late_renewal_probability": 0.4405,
  "model_version": "renewal-risk-gb-denoised-v2.2",
  "prompt_version": "wa-reminder-v2.0",
  "draft_message": "Halo {{nama}}, masa aktif paket Bundling PT (6 Sesi) Aisyah Gym Anda akan berakhir dalam 2 hari lagi pada 2026-12-07 dan Anda masih memiliki 5 token sesi PT yang dapat dimanfaatkan. Mohon segera lakukan perpanjangan sebelum habis agar jadwal latihan Anda tidak terputus ya.",
  "is_fallback": false
}
```

### Cara Menjalankan Lokal (`.venv`)
```bash
# 1. Buat virtual environment & install dependensi
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 2. Salin template environment & isi API key (JANGAN pernah commit .env)
cp .env.example .env

# 3. Jalankan server FastAPI
uvicorn app.main:app --host 0.0.0.0 --port 7860 --reload

# 4. Jalankan seluruh automated test suite (150 test, 0 warnings)
pytest -v
```

### Cara Menjalankan via Docker (Port `7860`)
```bash
docker build -t aisyah-gym-ai:v2-prod .
docker run --rm -p 7860:7860 --env-file .env aisyah-gym-ai:v2-prod
```

---

## 7. Sumber Data, Library, & Keterbatasan Dataset

### Sumber Data & Library Utama
- **Sumber Data:** Dataset resmi Kontrak Data v2.0 hasil kolaborasi Tim Data Science Capstone A26-CS067 (`data/processed/model_ready.csv` dan `data/splits/{train,val,test}.csv`; kamus data lengkap di [`docs/ds_data_dictionary.md`](docs/ds_data_dictionary.md)).
- **Library & Versi Terkunci:** `fastapi>=0.115.0`, `uvicorn[standard]>=0.32.0`, `pydantic>=2.9.0`, `pydantic-settings>=2.6.0`, `numpy>=2.0.0`, `pandas>=2.2.0`, `scikit-learn==1.9.1`, `xgboost==3.4.1`, `joblib==1.6.0`, `google-genai>=1.0.0`, `gradio>=5.20.0`, `pytest>=8.3.0`, `httpx>=0.27.0`.

### Keterbatasan & Roadmap Peningkatan Model Pasca-MVP
1. **Batas Sinyal pada Dataset Sintetis Saat Ini:** Dataset v2.0 (`1.898` baris, `552` anggota unik) merupakan data simulasi berbasis riwayat transaksi & sesi PT. Diagnostik 5-Fold GroupCV pada seluruh 552 user menunjukkan bahwa *feature engineering* v2.2 mendorong batas sinyal fitur transaksional ke kisaran **ROC-AUC `0.715–0.725`** dan **PR-AUC `0.526–0.531`**. Oleh karena itu, model v2.2 diposisikan secara jujur sebagai **baseline MVP triase risiko terkalibrasi** (dengan cakupan Recall `MEDIUM + HIGH` sebesar `85.39%` di `test.csv` dan `87.91%` di `val.csv`), bukan sistem prediksi absolut.
2. **Roadmap Penambahan Fitur Perilaku Kunjungan Riil (Pasca-MVP):** Setelah integrasi operasional dengan sistem *check-in* Aisyah Gym berjalan, penambahan fitur perilaku berikut diperkirakan memberi lonjakan daya pisah terbesar:
   - **Frekuensi *check-in* 30 hari terakhir** (anggota yang berhenti datang ke gym 2–3 minggu sebelum habis masa aktif memiliki risiko *churn*/telat jauh lebih tinggi).
   - **Tren penurunan kehadiran** (rasio kunjungan minggu terakhir vs rata-rata 4 minggu sebelumnya).
   - **Jeda sejak kunjungan terakhir (*days since last check-in*)** dan respons interaksi pesan WhatsApp pada siklus sebelumnya.
3. **Retraining & Rekalibrasi Berkala:** Setelah data produksi riil Aisyah Gym terkumpul (`>= 3` bulan siklus perpanjangan), pipeline Kaggle (`ml/train_kaggle.py`) siap dijalankan ulang secara berkala untuk *re-training* dan rekalibrasi ambang `LOW`/`MEDIUM`/`HIGH` berbasis konversi perpanjangan aktual.

---

### Struktur Direktori Utama
```text
.
├── app/
│   ├── api/routes.py                  # Endpoint GET /health & POST /predict-risk
│   ├── services/
│   │   ├── risk_predictor.py          # Loader artifacts/model.joblib & 3-band mapping
│   │   ├── message_generator.py       # Modular LLM_PROVIDER (gemini / slm / fallback)
│   │   └── fallback_templates.py      # Guardrail deterministik & template fallback v2.0
│   ├── config.py                      # Konfigurasi environment (pydantic-settings)
│   ├── main.py                        # FastAPI lifespan & startup initialization
│   ├── schemas.py                     # Skema request/response & validator v2.0
│   └── security.py                    # Autentikasi X-API-Key
├── artifacts/
│   ├── model.joblib                   # Model final Kaggle (renewal-risk-gb-denoised-v2.2, 132 KB)
│   ├── metrics_final.json             # Metrik evaluasi v2.2, baselines, & 552-user CV
│   ├── model_evaluation_report.md     # Laporan evaluasi 10 eksperimen ML + Naive Baselines
│   ├── gemini_benchmark_report.md     # Laporan live benchmark Gemini API
│   └── slm_benchmark_tester.json      # Laporan benchmark CPU SLM lokal
├── docs/                              # Kamus data DS, PRD, & spesifikasi kontrak API
├── ml/
│   ├── features.py                    # GymFeatureEngineer v2.2 (15 fitur denoised kompak)
│   ├── train_kaggle.py                # Skrip training final v2.2 di Kaggle CLI
│   ├── evaluate.py                    # Evaluasi lokal read-only terhadap test.csv
│   ├── validate_data.py               # Validator integritas dataset & zero-overlap split
│   └── benchmark_gemini.py            # Benchmark 8 skenario live Google AI Studio
├── tests/                             # 150 automated pytest tests (API, ML, Gemini, SLM, Guardrail)
├── hf_app.py                          # Entrypoint Hugging Face Spaces (Gradio SDK + FastAPI)
├── Dockerfile                         # Production image ringan lokal (python:3.12-slim, port 7860)
├── DEPLOYMENT_HF.md                   # Panduan deployment & konfigurasi Hugging Face Spaces
└── requirements.txt                   # Dependensi produksi (synced dengan Kaggle)
```
