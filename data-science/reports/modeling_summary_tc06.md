# Ringkasan Pemodelan & Evaluasi Klasifikasi Risiko (TC-06)

**Proyek:** Aisyah GYM Muslimah (Tim A26-CS067) — Arsitektur 14 Tabel ERD FS  
**Versi Model:** `aisyah-gym-risk-v2.0` | **Model Pemenang:** `XGBoost | Tuned (CV)` | **Threshold Biner:** `0.50`

## 1. Ablation Before vs After Feature Engineering (`val.csv`)
| Algorithm | Base Macro F1 | +FE Macro F1 | Delta Macro F1 | Base ROC-AUC | +FE ROC-AUC | Delta ROC-AUC |
|---|---|---|---|---|---|---|
| LogisticRegression | 0.6462 | 0.6275 | -0.0187 | 0.7259 | 0.6887 | -0.0372 |
| RandomForest | 0.6285 | 0.6444 | 0.0159 | 0.7207 | 0.7233 | 0.0026 |
| XGBoost | 0.6334 | 0.6364 | 0.003 | 0.7052 | 0.7105 | 0.0053 |

## 2. Perbandingan Eksperimen pada Validation Set (`val.csv`)
| experiment | macro_f1 | pos_f1 | precision_pos | recall_pos | roc_auc | pr_auc |
|---|---|---|---|---|---|---|
| XGBoost | Tuned (CV) | 0.6513 | 0.5566 | 0.4876 | 0.6484 | 0.723 | 0.5396 |
| XGBoost | +FE + SMOTE | 0.6493 | 0.4938 | 0.5634 | 0.4396 | 0.7097 | 0.4981 |
| LogisticRegression | Baseline (15 fitur) | 0.6462 | 0.5611 | 0.4769 | 0.6813 | 0.7259 | 0.5314 |
| LogisticRegression | Tuned (CV) | 0.6462 | 0.5611 | 0.4769 | 0.6813 | 0.7252 | 0.5289 |
| RandomForest | +FE (22 fitur) | 0.6444 | 0.5161 | 0.5053 | 0.5275 | 0.7233 | 0.5594 |
| XGBoost | +FE (22 fitur) | 0.6364 | 0.5377 | 0.4711 | 0.6264 | 0.7105 | 0.5072 |
| RandomForest | +FE + SMOTE | 0.6337 | 0.5128 | 0.4808 | 0.5495 | 0.7162 | 0.5329 |
| XGBoost | Baseline (15 fitur) | 0.6334 | 0.5288 | 0.4701 | 0.6044 | 0.7052 | 0.4893 |
| LogisticRegression | + SMOTE | 0.6299 | 0.5446 | 0.4586 | 0.6703 | 0.7207 | 0.5153 |
| RandomForest | Baseline (15 fitur) | 0.6285 | 0.5149 | 0.4685 | 0.5714 | 0.7207 | 0.5486 |
| LogisticRegression | +FE (22 fitur) | 0.6275 | 0.5302 | 0.4597 | 0.6264 | 0.6887 | 0.4941 |

## 3. Evaluasi Akhir Holdout Test Set (`test.csv` — TC-06)
| experiment | threshold | macro_f1 | pos_f1 | precision_pos | recall_pos | roc_auc | pr_auc | accuracy |
|---|---|---|---|---|---|---|---|---|
| RandomForest | +FE (22 fitur) | 0.5 | 0.6067 | 0.5146 | 0.453 | 0.5955 | 0.6418 | 0.4301 | 0.6283 |
| LogisticRegression | Baseline (15 fitur) | 0.5 | 0.5651 | 0.4956 | 0.4088 | 0.6292 | 0.6436 | 0.4577 | 0.5762 |
| XGBoost | Tuned (CV) | 0.5 | 0.5575 | 0.4867 | 0.4015 | 0.618 | 0.6258 | 0.4386 | 0.5688 |

## 4. Kalibrasi Kategori Risiko Baku FS (`RENDAH` / `SEDANG` / `TINGGI`) pada `test.csv`
- **RENDAH:** `score < 0.35`
- **SEDANG:** `0.35 <= score < 0.65`
- **TINGGI:** `score >= 0.65`

| risk_level | n | late_count | actual_late_rate_pct |
|---|---|---|---|
| RENDAH | 72 | 14 | 19.44 |
| SEDANG | 141 | 48 | 34.04 |
| TINGGI | 56 | 27 | 48.21 |

## 5. Panduan Integrasi FastAPI (Tim Gen AI)
1. Salin folder `models/` (`__init__.py`, `feature_transformer.py`, `risk_classifier_pipeline.joblib`, `model_metadata.json`) ke root repositori FastAPI.
2. Muat pipeline dengan `joblib.load('models/risk_classifier_pipeline.joblib')` — pastikan `models/feature_transformer.py` dapat diimpor agar bebas error pickle.
3. Kirim tepat **15 fitur kontrak** (`input_features` di `model_metadata.json`), **tanpa `user_ref`** dan **tanpa PII** (`name`, `phone`).
4. Petakan probabilitas `score` ke ENUM FS `RENDAH` / `SEDANG` / `TINGGI` sesuai `risk_tier_thresholds` di `model_metadata.json`.
