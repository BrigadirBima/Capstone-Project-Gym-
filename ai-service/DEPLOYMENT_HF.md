# Panduan Deployment — Hugging Face Spaces (Aisyah Gym AI & GenAI Service v2.0)

Dokumen ini berisi panduan ringkas untuk mendeploy AI Service **Kontrak Data & API v2.0** (FastAPI + ML `model.joblib` v2.2 + Google AI Studio `GeminiMessageProvider`) ke **Hugging Face Spaces** serta contoh pemanggilan API untuk tim Backend (Express.js).

---

## 1. Secrets & Variables Wajib di Hugging Face Spaces
Buka **Space Settings → Variables and secrets**, lalu atur:

### Secrets (Rahasia — klik *New secret*)
| Nama | Wajib | Deskripsi |
| :--- | :---: | :--- |
| `AI_SERVICE_API_KEY` | Ya | API key rahasia untuk autentikasi header `X-API-Key` pada `POST /predict-risk`. **Jangan pernah hardcode di repo.** |
| `GEMINI_API_KEY` | Ya | API key Google AI Studio untuk `GeminiMessageProvider`. Jika kosong/rate-limit, service otomatis fallback ke template deterministik (`is_fallback: true`, tetap `HTTP 200`). |

### Variables (Non-rahasia — klik *New variable*)
| Nama | Nilai Rekomendasi | Deskripsi |
| :--- | :--- | :--- |
| `LLM_PROVIDER` | `gemini` | Provider utama produksi (`gemini` \| `fallback` \| `slm`). |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model Gemini cepat & ringan yang aktif di Google AI Studio *(catatan: `gemini-2.5-flash` sudah tidak tersedia untuk akun baru)*. |
| `LLM_TIMEOUT_SECONDS` | `15.0` | Batas timeout panggilan API Gemini sebelum auto-fallback. |
| `PROMPT_VERSION` | `wa-reminder-v2.0` | Versi prompt untuk audit log Backend. |

---

## 2. Langkah Build & Push ke Hugging Face Spaces (Port `7860`)
1. Pastikan file berikut **tidak** ter-upload (sudah diblokir di `.gitignore` & `.dockerignore`): `.env`, `.venv/`, `data/v2/`, `ml/kaggle_dataset/`, `models/`, `models_cache/`, `*.gguf`, dan `kaggle.json`.
2. Pastikan `artifacts/model.joblib` dan `artifacts/metrics_final.json` (hasil Kaggle v2.2, `scikit-learn==1.9.1`) sudah berada di folder `artifacts/`.
3. `Dockerfile` produksi sudah ringan (`python:3.11-slim`, non-root `user`, port `7860`, tanpa compile `llama-cpp-python`, tanpa unduh `.gguf` 1,1 GB) dan langsung menjalankan:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 7860
   ```
4. Push repo ke Hugging Face Space (SDK Docker port `7860`, atau SDK Gradio + `hf_app.py`).

---

## 3. Contoh `curl` Kontrak v2.0 (16 Field) untuk Tim Backend (Express.js)

Ganti `<BASE_URL>` dengan URL live Space dan `<AI_SERVICE_API_KEY>` dengan secret yang disepakati.

### A. Health Check (Publik — tanpa API key, untuk monitoring & keep-alive ping)
```bash
curl -s <BASE_URL>/health | jq .
```

### B. Prediksi Risiko + Draf Pesan WA (`POST /predict-risk` — Kontrak v2.0)
```bash
curl -s -X POST <BASE_URL>/predict-risk \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <AI_SERVICE_API_KEY>" \
  -d '{
    "user_ref": "USR-0634",
    "days_to_expiry": 2,
    "plan_price": 645000,
    "plan_pt_quota": 6,
    "renewal_count": 2,
    "previous_late_renewal_count": 2,
    "avg_renewal_gap_days": 9.0,
    "failed_or_expired_orders_count": 2,
    "pt_topup_count": 0,
    "pt_sessions_completed_cycle": 1,
    "pt_noshow_or_cancel_count": 7,
    "pt_noshow_or_cancel_rate": 0.6364,
    "remaining_pt_tokens": 5,
    "past_gym_daily_count": 0,
    "plan_category": "BUNDLING",
    "payment_method": "VA_BRI",
    "end_date": "2026-12-07"
  }' | jq .
```
*(Field `end_date` bersifat opsional; boleh dihilangkan atau diisi `null`.)*

### C. Swagger UI
Buka di browser: `<BASE_URL>/docs`
