# Laporan Evaluasi Model ML v2.2 — Aisyah Gym (Compact Domain FE + Lifetime PT Recovery)

- **Dataset Mode:** `official_ds_v2.0`
- **Trained On:** `kaggle` (Kaggle CPU Kernel)
- **Model Version:** `renewal-risk-gb-denoised-v2.2`
- **Model Pemenang (berdasarkan Val ROC-AUC + PR-AUC + Brier Score, Recall C1 >= 0.60):** `gradient_boosting_denoised`
- **Environment:** `scikit-learn==1.9.1`, `xgboost==3.4.1`, `numpy==2.1.3`, `joblib==1.6.0`
- **Trained At (UTC):** `2026-12-13T09:59:06.945625+00:00`

## 1. Integritas Dataset & Distribusi Kelas Target (`30.82%` Telat — Moderately Imbalanced)

| Split | Baris | `user_ref` Unik | Kelas Positif (`1`) | Rasio Positif |
| :--- | :---: | :---: | :---: | :---: |
| **Train** | 1338 | 389 | 405 | 30.27% |
| **Val** | 291 | 83 | 91 | 31.27% |
| **Test** | 269 | 80 | 89 | 33.09% |

## 2. Naive Baselines pada Held-Out `test.csv`

| Baseline | Test ROC-AUC | Test PR-AUC | Test Brier | Test Macro F1 | Test Rec C1 | Test Acc | Confusion Matrix |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `dummy_majority_class` | 0.5000 | 0.3309 | 0.3309 | 0.4009 | 0.0000 | 0.6691 | `[[180, 0], [89, 0]]` |
| `dummy_stratified_random` | 0.5437 | 0.3539 | 0.3941 | 0.5442 | 0.3596 | 0.6059 | `[[131, 49], [57, 32]]` |

## 3. Perbandingan Lengkap Model ML v2.2 (Train 5F-GroupCV, Val, & Held-Out Test)

| Model | Train CV AUC | Train CV PR-AUC | Val AUC | Val PR-AUC | Val Brier | Val F1 (t) | Val Rec C1 | Test AUC | Test PR-AUC | Test Brier | Test F1 | Test Prec C1 | Test Rec C1 | Test Acc | CM (Test) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `logistic_regression_baseline` | 0.7318 | 0.5370 | **0.6982** | **0.4981** | 0.2183 | 0.6261 (0.52) | 0.6154 | **0.6487** | **0.4459** | 0.2422 | 0.5984 | 0.4426 | **0.6067** | 0.6171 | `[[112, 68], [35, 54]]` |
| `logistic_regression_tuned_denoised` | 0.7371 | 0.5466 | **0.7231** | **0.5147** | 0.1883 | 0.6740 (0.31) | 0.6374 | **0.6477** | **0.4667** | 0.2120 | 0.5810 | 0.4240 | **0.5955** | 0.5985 | `[[108, 72], [36, 53]]` |
| `random_forest_baseline` | 0.6704 | 0.4509 | **0.7034** | **0.4801** | 0.2050 | 0.6708 (0.48) | 0.6154 | **0.6112** | **0.4189** | 0.2459 | 0.5784 | 0.4224 | **0.5506** | 0.6022 | `[[113, 67], [40, 49]]` |
| `random_forest_tuned_denoised` | 0.7268 | 0.5291 | **0.7229** | **0.5727** | 0.1834 | 0.6303 (0.29) | 0.7363 | **0.6573** | **0.4926** | 0.2074 | 0.5621 | 0.4114 | **0.7303** | 0.5651 | `[[87, 93], [24, 65]]` |
| `extra_trees_tuned_denoised` | 0.7239 | 0.5262 | **0.7215** | **0.5673** | 0.1835 | 0.6127 (0.27) | 0.7473 | **0.6230** | **0.4373** | 0.2161 | 0.5278 | 0.3920 | **0.7753** | 0.5279 | `[[73, 107], [20, 69]]` |
| `xgboost_baseline` | 0.6858 | 0.5009 | **0.6626** | **0.4708** | 0.2397 | 0.5932 (0.33) | 0.6374 | **0.6142** | **0.4454** | 0.2579 | 0.5700 | 0.4127 | **0.5843** | 0.5874 | `[[106, 74], [37, 52]]` |
| `xgboost_tuned_denoised` | 0.7227 | 0.5371 | **0.7293** | **0.5720** | 0.1831 | 0.6498 (0.30) | 0.7473 | **0.6498** | **0.4745** | 0.2101 | 0.5575 | 0.4065 | **0.7079** | 0.5613 | `[[88, 92], [26, 63]]` |
| `gradient_boosting_denoised` **(Pemenang)** | 0.7266 | 0.5420 | **0.7373** | **0.5810** | 0.1818 | 0.6529 (0.30) | 0.7473 | **0.6595** | **0.4938** | 0.2069 | 0.5616 | 0.4103 | **0.7191** | 0.5651 | `[[88, 92], [25, 64]]` |
| `mlp_tuned_denoised` | 0.7378 | 0.5432 | **0.7298** | **0.5364** | 0.1854 | 0.6334 (0.30) | 0.7363 | **0.6555** | **0.4627** | 0.2079 | 0.5644 | 0.4118 | **0.7079** | 0.5688 | `[[90, 90], [26, 63]]` |
| `soft_voting_ensemble_calibrated` | 0.7340 | 0.5433 | **0.7277** | **0.5580** | 0.1835 | 0.6365 (0.30) | 0.7363 | **0.6572** | **0.4737** | 0.2083 | 0.5644 | 0.4118 | **0.7079** | 0.5688 | `[[90, 90], [26, 63]]` |

## 4. Diagnostik 5-Fold `StratifiedGroupKFold` Seluruh 552 User (`model_ready.csv`, 1.898 Baris)

| Model | ROC-AUC (mean ± std) | PR-AUC (mean ± std) | Brier Score (mean ± std) | Macro F1 (mean ± std) | Recall C1 (mean ± std) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `logistic_regression_baseline` | 0.7216 ± 0.0251 | 0.5160 ± 0.0321 | 0.2132 ± 0.0101 | 0.6511 ± 0.0089 | 0.6274 ± 0.0343 |
| `logistic_regression_tuned_denoised` | 0.7222 ± 0.0256 | 0.5184 ± 0.0381 | 0.1856 ± 0.0074 | 0.6478 ± 0.0099 | 0.6033 ± 0.0273 |
| `random_forest_tuned_denoised` | 0.7152 ± 0.0226 | 0.5293 ± 0.0280 | 0.1860 ± 0.0057 | 0.6346 ± 0.0134 | 0.5915 ± 0.0752 |
| `extra_trees_tuned_denoised` | 0.7082 ± 0.0244 | 0.5194 ± 0.0279 | 0.1885 ± 0.0057 | 0.6450 ± 0.0194 | 0.5589 ± 0.0277 |
| `xgboost_tuned_denoised` | 0.7179 ± 0.0239 | 0.5307 ± 0.0279 | 0.1857 ± 0.0067 | 0.6294 ± 0.0204 | 0.6222 ± 0.0873 |
| `gradient_boosting_denoised` **(Pemenang)** | 0.7149 ± 0.0254 | 0.5256 ± 0.0335 | 0.1862 ± 0.0067 | 0.6311 ± 0.0285 | 0.6337 ± 0.0976 |
| `mlp_tuned_denoised` | 0.7247 ± 0.0228 | 0.5232 ± 0.0298 | 0.1849 ± 0.0065 | 0.6322 ± 0.0152 | 0.6426 ± 0.0808 |
| `soft_voting_ensemble_calibrated` | 0.7223 ± 0.0238 | 0.5282 ± 0.0267 | 0.1849 ± 0.0066 | 0.6449 ± 0.0193 | 0.5724 ± 0.0503 |

## 5. Kalibrasi 3-Band Risiko (`LOW / MEDIUM / HIGH`) Murni pada `val.csv`

- **Aturan Threshold Final v2.2:** `LOW (< 0.22)`, `MEDIUM (0.22 – 0.42)`, `HIGH (> 0.42)`
- **Optimal Binary Threshold (`val.csv`, Recall C1 >= 0.60):** `0.3` (Val Macro F1 = `0.6529`, Val Recall C1 = `0.7473`)

### Sebaran Band Risiko pada `val.csv` (Kalibrasi)
- **Recall Member Telat `HIGH` saja:** `42.86%` | **Recall Gabungan `MEDIUM + HIGH`:** `87.91%`

| Band Risiko | Baris | Proporsi | `user_ref` Unik | Mean Pred Prob | Aktual Telat (`y=1`) | Rasio Aktual Telat |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **LOW** | 98 | 33.68% | 41 | 14.52% | 11 | 11.22% |
| **MEDIUM** | 128 | 43.99% | 63 | 29.86% | 41 | 32.03% |
| **HIGH** | 65 | 22.34% | 30 | 53.92% | 39 | 60.00% |

### Sebaran Band Risiko pada `test.csv` (Evaluasi Held-Out Sekali)
- **Recall Member Telat `HIGH` saja:** `46.07%` | **Recall Gabungan `MEDIUM + HIGH`:** `85.39%`

| Band Risiko | Baris | Proporsi | `user_ref` Unik | Mean Pred Prob | Aktual Telat (`y=1`) | Rasio Aktual Telat |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **LOW** | 75 | 27.88% | 32 | 14.17% | 13 | 17.33% |
| **MEDIUM** | 117 | 43.49% | 55 | 31.40% | 35 | 29.91% |
| **HIGH** | 77 | 28.62% | 37 | 52.25% | 41 | 53.25% |

### Sebaran Band Risiko pada `sample_50_rows.csv` (Integration Check)
- **Recall Member Telat `HIGH` saja:** `40.00%` | **Recall Gabungan `MEDIUM + HIGH`:** `80.00%`

| Band Risiko | Baris | Proporsi | `user_ref` Unik | Mean Pred Prob | Aktual Telat (`y=1`) | Rasio Aktual Telat |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **LOW** | 18 | 36.00% | 18 | 13.97% | 3 | 16.67% |
| **MEDIUM** | 22 | 44.00% | 22 | 31.31% | 6 | 27.27% |
| **HIGH** | 10 | 20.00% | 10 | 44.58% | 6 | 60.00% |

## 6. Parameter & Fitur Model Pemenang v2.2
- **Fitur Aktif Denoised (15 fitur):** `['plan_pt_quota', 'renewal_count', 'avg_renewal_gap_days', 'pt_topup_count', 'pt_noshow_or_cancel_count', 'pt_noshow_or_cancel_rate', 'remaining_pt_tokens', 'previous_late_renewal_ratio', 'has_failed_orders', 'pt_activity_per_quota', 'log_tokens_per_day_left', 'log_est_total_pt_bookings', 'log_est_late_gap_severity', 'plan_category', 'plan_tier']`
- **Fitur Noise/Kolinear yang Di-drop Internal (`drop_noise=True`):** `['payment_method', 'days_to_expiry', 'plan_price', 'previous_late_renewal_count', 'failed_or_expired_orders_count', 'pt_sessions_completed_cycle', 'past_gym_daily_count', 'is_new_member', 'failed_orders_per_cycle', 'pt_utilization_ratio', 'has_remaining_pt_tokens', 'has_pt_engagement', 'is_early_renewer', 'is_late_gap', 'log_failed_orders', 'log_pt_completed', 'log_pos_gap_days', 'log_remaining_tokens', 'friction_index', 'log_est_lifetime_pt_completed']`
```json
{
  "classifier__learning_rate": 0.03,
  "classifier__max_depth": 2,
  "classifier__min_samples_leaf": 15,
  "classifier__n_estimators": 160,
  "classifier__subsample": 0.8,
  "drop_noise": true
}
```

## 7. Catatan Kejujuran Evaluasi & Anti-Leakage
- Dataset berasal dari simulasi/sintetis final tim Data Science v2.0 (`1.898` baris, `552` user unik, `0` null, `0` overlap user antar split).
- Seluruh feature engineering v2.2 (pemulihan riwayat PT *lifetime*, densitas token per sisa hari, severitas keterlambatan murni, tier paket non-linear, dan *pruning* fitur kolinear), imputasi, scaling, dan encoding dibungkus di dalam Pipeline dan di-fit murni pada `train.csv`.
- Pemilihan model pemenang, binary threshold (syarat Recall C1 >= 0.60), dan ambang 3-band dilakukan murni pada `val.csv`; `test.csv` hanya dievaluasi satu kali.
- Diagnostik 5-Fold GroupCV pada seluruh 552 user (`mean ± std`) disertakan sebagai acuan performa generalisasi sejati.
