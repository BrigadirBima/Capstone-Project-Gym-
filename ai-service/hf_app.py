"""Hugging Face Spaces (Gradio / ZeroGPU SDK) entrypoint mounting the FastAPI v2.0 application.

Exposes:
- Gradio status page at `/`
- FastAPI endpoints at `/health`, `/docs`, `/openapi.json`, and `POST /predict-risk`
"""

from __future__ import annotations

import json
import os

# Disable Gradio 6 Node SSR front-proxy so Uvicorn owns port 7860 cleanly for FastAPI + Gradio.
os.environ["GRADIO_SSR_MODE"] = "False"

try:
    import spaces
except ImportError:  # pragma: no cover - local dev without HF ZeroGPU spaces package
    spaces = None

import gradio as gr
import uvicorn

from app.config import get_settings
from app.main import app as fastapi_app


def _gpu_decorator():
    if spaces is not None:
        return spaces.GPU
    return lambda fn: fn


def _build_status_json() -> str:
    settings = get_settings()
    provider = getattr(fastapi_app.state, "message_provider", None)
    status_payload = {
        "status": "ok",
        "ml_model_loaded": bool(getattr(fastapi_app.state, "ml_model_loaded", False)),
        "ml_model_version": str(
            getattr(fastapi_app.state, "ml_model_version", settings.ml_model_version)
        ),
        "llm_provider": str(getattr(fastapi_app.state, "llm_provider", settings.llm_provider)),
        "llm_model": provider.model_name if provider is not None else settings.gemini_model,
        "llm_ready": bool(provider.is_ready) if provider is not None else False,
        "prompt_version": settings.prompt_version,
    }
    return json.dumps(status_payload, indent=2)


@_gpu_decorator()
def check_service_status() -> str:
    """ZeroGPU-compatible status callback for the Gradio landing page."""
    return _build_status_json()


with gr.Blocks(title="Aisyah Gym AI Service v2.0") as demo:
    gr.Markdown(
        """
# 🏋️ Aisyah Gym AI & GenAI Service (v2.0)

**Capstone Project Asah 2026 — Tim A26-CS067**  
Microservice FastAPI untuk prediksi risiko keterlambatan perpanjangan membership (`LOW` / `MEDIUM` / `HIGH`)
dan generasi draf pesan pengingat WhatsApp kontekstual (Zero PII dengan placeholder `{{nama}}`).

### Tautan Cepat
- **Dokumentasi Interaktif (Swagger UI):** [`/docs`](/docs)
- **Health Check JSON (Publik):** [`/health`](/health)
- **OpenAPI Schema:** [`/openapi.json`](/openapi.json)

### Endpoint Utama (Kontrak v2.0)
| Method & Path | Autentikasi | Keterangan |
| :--- | :--- | :--- |
| `GET /health` | Publik | Status kesiapan model ML (`renewal-risk-gb-denoised-v2.2`) & provider LLM |
| `GET /docs` | Publik | Swagger UI untuk pengujian interaktif |
| `POST /predict-risk` | Header `X-API-Key` | Prediksi probabilitas keterlambatan + draf pesan WA (`is_fallback` auto-guardrail) |
        """
    )

    with gr.Row():
        refresh_btn = gr.Button("Cek Status Service", variant="primary")
    status_box = gr.Code(
        value=_build_status_json,
        language="json",
        label="Live Service Status (/health)",
        interactive=False,
    )
    refresh_btn.click(fn=check_service_status, inputs=None, outputs=status_box)


app = gr.mount_gradio_app(fastapi_app, demo, path="/", ssr_mode=False)


if __name__ == "__main__":
    # On HF ZeroGPU Spaces, ZeroGPU binds its proxy on 7860 and passes the app port via GRADIO_SERVER_PORT.
    port = int(os.environ.get("GRADIO_SERVER_PORT") or os.environ.get("PORT") or "7860")
    uvicorn.run(app, host="0.0.0.0", port=port)
