# Panduan Training di Kaggle CLI (`ml/train.py` + `ml/features.py`)

Dokumen ini menjelaskan cara menjalankan training model klasifikasi risiko Aisyah Gym di **Kaggle Kernels** saat dataset resmi dari tim Data Science sudah masuk (Fase 5), tanpa merusak kompatibilitas `joblib` di FastAPI.

---

## 1. Kenapa `ml/features.py` Tidak Boleh Di-inline ke `ml/train.py`?
Pipeline `scikit-learn` yang diekspor ke `model.joblib` menyertakan custom transformer `GymFeatureEngineer`.
* Jika `GymFeatureEngineer` didefinisikan di dalam `ml/train.py` lalu dijalankan sebagai skrip utama (`__main__`), `joblib` akan menyimpannya dengan path `__main__.GymFeatureEngineer` → **akan crash (`AttributeError`)** saat di-load oleh FastAPI (`uvicorn app.main:app`).
* Dengan tetap mengimpor `from ml.features import GymFeatureEngineer`, `joblib` menyimpannya sebagai `ml.features.GymFeatureEngineer` yang 100% portabel ke FastAPI.

---

## 2. Cara Menyertakan `ml/features.py` & Dataset Resmi saat Push ke Kaggle

1. **Unggah Dataset Resmi + Module `ml/` sebagai Private Kaggle Dataset:**
   Siapkan folder sementara (di luar repo atau `/tmp/kaggle_ds`) berisi:
   * `final_aisyah_gym_dataset.csv` (15 kolom dari tim DS)
   * `ml/__init__.py`
   * `ml/features.py`
   * `ml/validate_data.py`
   * `dataset-metadata.json` (`isPrivate: true`, slug mis. `naufaldzihnin/aisyah-gym-dataset-final`)

   Lalu unggah via Kaggle CLI:
   ```bash
   .venv/bin/kaggle datasets create -p /tmp/kaggle_ds --dir-mode zip
   ```

2. **Tautkan di `ml/kernel-metadata.json`:**
   Tambahkan slug dataset pada `dataset_sources`:
   ```json
   "dataset_sources": ["naufaldzihnin/aisyah-gym-dataset-final"]
   ```
   *(Di dalam Kaggle Kernel, folder tersebut otomatis ter-mount di `/kaggle/input/aisyah-gym-dataset-final/` sehingga `sys.path.insert(0, "/kaggle/input/aisyah-gym-dataset-final")` membuat `from ml.features import GymFeatureEngineer` bekerja mulus.)*

3. **Push, Pantau, dan Tarik Artefak:**
   ```bash
   .venv/bin/kaggle kernels push -p ml/
   .venv/bin/kaggle kernels status naufaldzihnin/aisyah-gym-renewal-risk-training
   .venv/bin/kaggle kernels output naufaldzihnin/aisyah-gym-renewal-risk-training -p ./artifacts
   ```

---

## 3. Sinkronisasi Versi `scikit-learn` (Kaggle ↔ Dockerfile ↔ Lokal)
| Environment | Python | `scikit-learn` | Catatan |
| :--- | :---: | :---: | :--- |
| **Kaggle Kernel (default)** | 3.11 | **`1.6.1`** | Sumber artefak `.joblib` produksi |
| **Dockerfile / HF Spaces** | 3.11 | **`1.6.1`** *(di-pin)* | 100% sinkron dengan Kaggle |
| **`.venv` Lokal (dev)** | 3.14 | `1.9.1` | Untuk dry-run lokal & `pytest`; jalankan `python ml/train.py` lokal jika ingin uji `.joblib` di Python 3.14 |

> **Aturan Keamanan:** Jangan pernah menyimpan `~/.kaggle/kaggle.json`, `.env`, atau API key di dalam folder repo atau `kernel-metadata.json`.
