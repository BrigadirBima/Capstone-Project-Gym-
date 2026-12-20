"""Modular WhatsApp message generation providers (gemini | fallback | slm) for Kontrak v2.0.

Architecture:
- `LLM_PROVIDER=gemini` (default production): Official Google AI Studio SDK (`google-genai`,
  `gemini-2.5-flash`) with structured Indonesian few-shot prompt, timeout, guardrails, and
  automatic fallback on missing key, rate-limit (429), timeout, network error, or guardrail fail.
- `LLM_PROVIDER=fallback`: Deterministic rule-based template engine (fast for CI/unit tests).
- `LLM_PROVIDER=slm`: Optional local CPU GGUF SLM (`Qwen2.5-1.5B-Instruct` via llama-cpp-python).
"""

from __future__ import annotations

import logging
import os
import threading
from abc import ABC, abstractmethod
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from datetime import date
from pathlib import Path
from typing import Any

from app.config import Settings
from app.schemas import DaysToExpiry, PlanCategory, RiskLevel
from app.services.fallback_templates import (
    format_plan_name,
    generate_fallback_message,
    validate_message_output,
)

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """Kamu adalah admin Aisyah Gym yang ramah, hangat, dan profesional.
Tulis 1 pesan pengingat WhatsApp berbahasa Indonesia yang sopan, natural, tidak mengancam, ringkas (tepat 2-3 kalimat singkat, maksimal 380 karakter), dan wajib diakhiri tanda baca (titik atau tanda seru).

ATURAN WAJIB (KONTRAK v2.0 — PREPAID):
1. Sapa dengan placeholder literal tepat seperti ini: {{nama}} (JANGAN diganti nama orang).
2. Sebutkan nama paket persis seperti input (mis. "Gym Reguler" atau "Bundling PT (6 Sesi)").
3. Sebutkan sisa masa aktif (7/5/2 hari lagi atau hari ini) dan tanggal berakhir HANYA jika diberikan di input.
4. Jika remaining_pt_tokens > 0: selipkan pengingat singkat nan sopan bahwa member masih memiliki sejumlah token sesi PT tersebut yang dapat dimanfaatkan.
5. SEMUA transaksi membership sudah lunas di muka. DILARANG KERAS menyebut utang, "belum lunas", "tunggakan", "menunggak", atau "sisa tagihan".
6. DILARANG KERAS mengarang promo, diskon, denda, sanksi, cashback, nomor rekening, atau link/URL.
7. Sesuaikan nada:
   - LOW: ramah, ringan, informatif tanpa tekanan.
   - MEDIUM: sopan dan persuasif agar jadwal latihan tetap lancar.
   - HIGH: tetap hangat dan sopan, namun tegas mendorong perpanjangan sebelum habis agar jadwal latihan tidak terputus.
8. Balas HANYA teks pesan WhatsApp final tanpa tanda kutip dan tanpa penjelasan tambahan."""

FEW_SHOT_MESSAGES: list[dict[str, str]] = [
    {
        "role": "user",
        "content": (
            "Buat pesan pengingat WA Aisyah Gym dengan data berikut:\n"
            "- Sisa Masa Aktif: 7 hari lagi (H-7)\n"
            "- Tanggal Berakhir: tidak diberikan\n"
            "- Paket: Gym Reguler\n"
            "- Sisa Token PT: 0\n"
            "- Tingkat Risiko: LOW"
        ),
    },
    {
        "role": "assistant",
        "content": (
            "Halo {{nama}}, kami ingin mengingatkan lebih awal bahwa masa aktif paket "
            "Gym Reguler Aisyah Gym Anda akan berakhir dalam 7 hari lagi. Terima kasih telah "
            "rutin berlatih bersama kami, silakan hubungi admin Aisyah Gym kapan saja jika ingin "
            "memperpanjang masa aktif lebih awal ya."
        ),
    },
    {
        "role": "user",
        "content": (
            "Buat pesan pengingat WA Aisyah Gym dengan data berikut:\n"
            "- Sisa Masa Aktif: 2 hari lagi (H-2)\n"
            "- Tanggal Berakhir: 2026-12-10\n"
            "- Paket: Bundling PT (6 Sesi)\n"
            "- Sisa Token PT: 3\n"
            "- Tingkat Risiko: HIGH"
        ),
    },
    {
        "role": "assistant",
        "content": (
            "Halo {{nama}}, masa aktif paket Bundling PT (6 Sesi) Aisyah Gym Anda akan berakhir "
            "dalam 2 hari lagi pada 2026-12-10. Anda juga masih memiliki 3 token sesi PT yang dapat "
            "dimanfaatkan untuk latihan. Mohon segera lakukan perpanjangan sebelum habis atau hubungi "
            "admin Aisyah Gym hari ini agar jadwal latihan Anda tidak terputus ya."
        ),
    },
]


def _build_user_prompt(
    *,
    days_to_expiry: DaysToExpiry,
    plan_category: PlanCategory,
    plan_pt_quota: int,
    remaining_pt_tokens: int,
    risk_level: RiskLevel,
    end_date_str: str | None = None,
) -> str:
    plan_label = format_plan_name(plan_category, plan_pt_quota)
    day_info = "hari ini (H-0)" if days_to_expiry == 0 else f"{days_to_expiry} hari lagi (H-{days_to_expiry})"
    date_line = end_date_str if end_date_str else "tidak diberikan"
    return (
        "Buat pesan pengingat WA Aisyah Gym dengan data berikut:\n"
        f"- Sisa Masa Aktif: {day_info}\n"
        f"- Tanggal Berakhir: {date_line}\n"
        f"- Paket: {plan_label}\n"
        f"- Sisa Token PT: {int(remaining_pt_tokens)}\n"
        f"- Tingkat Risiko: {risk_level}"
    )


def _build_gemini_prompt(user_prompt: str) -> str:
    """Build few-shot structured prompt string for Gemini generate_content."""
    examples: list[str] = []
    for i in range(0, len(FEW_SHOT_MESSAGES), 2):
        u_msg = FEW_SHOT_MESSAGES[i]["content"]
        a_msg = FEW_SHOT_MESSAGES[i + 1]["content"]
        examples.append(f"Contoh Input:\n{u_msg}\nContoh Output:\n{a_msg}")
    return "\n\n".join(examples) + f"\n\nInput Sekarang:\n{user_prompt}\nOutput:"


def _clean_generated_text(raw: str) -> str:
    text = raw.strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in {'"', "'"}:
        text = text[1:-1].strip()
    return " ".join(text.split())


class BaseMessageProvider(ABC):
    """Abstract interface implemented by Gemini, Fallback, and optional Local SLM providers."""

    provider_name: str = "fallback"
    model_name: str = "rule-based-template-v2.0"

    @property
    @abstractmethod
    def is_ready(self) -> bool:
        """Whether the provider is initialized and ready to generate messages."""

    def load(self) -> bool:
        """Initialize provider resources on startup."""
        return self.is_ready

    @abstractmethod
    def generate(
        self,
        *,
        days_to_expiry: DaysToExpiry,
        plan_category: PlanCategory,
        plan_pt_quota: int,
        remaining_pt_tokens: int,
        risk_level: RiskLevel,
        end_date: date | str | None = None,
    ) -> tuple[str, bool]:
        """Generate (draft_message, is_fallback)."""

    def close(self) -> None:
        """Clean up resources on shutdown."""


class FallbackMessageProvider(BaseMessageProvider):
    """Deterministic template-only provider (LLM_PROVIDER=fallback)."""

    provider_name = "fallback"
    model_name = "rule-based-template-v2.0"

    @property
    def is_ready(self) -> bool:
        return True

    def generate(
        self,
        *,
        days_to_expiry: DaysToExpiry,
        plan_category: PlanCategory,
        plan_pt_quota: int,
        remaining_pt_tokens: int,
        risk_level: RiskLevel,
        end_date: date | str | None = None,
    ) -> tuple[str, bool]:
        msg = generate_fallback_message(
            days_to_expiry=days_to_expiry,
            plan_category=plan_category,
            plan_pt_quota=plan_pt_quota,
            remaining_pt_tokens=remaining_pt_tokens,
            risk_level=risk_level,
            end_date=end_date,
        )
        return msg, True


class GeminiMessageProvider(BaseMessageProvider):
    """Google AI Studio (Gemini API) provider via official `google-genai` SDK.

    Safely handles missing API key, HTTP 429 rate-limits, timeouts, network errors,
    and post-generation guardrail violations by falling back to deterministic templates
    (`is_fallback=True`, HTTP 200 OK) without ever logging the API key.
    """

    provider_name = "gemini"

    def __init__(
        self,
        api_key: str = "",
        model_name: str = "gemini-3.5-flash-lite",
        timeout_seconds: float = 15.0,
        client: Any = None,
    ) -> None:
        self._api_key = api_key.strip()
        self.model_name = model_name
        self.timeout_seconds = timeout_seconds
        self._client: Any = client
        self._executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="gemini-worker")

    @property
    def is_ready(self) -> bool:
        return self._client is not None

    def load(self) -> bool:
        if self._client is not None:
            return True
        if not self._api_key:
            logger.info("GEMINI_API_KEY not set; GeminiMessageProvider will use fallback templates.")
            return False
        try:
            from google import genai
            from google.genai import types

            self._client = genai.Client(
                api_key=self._api_key,
                http_options=types.HttpOptions(timeout=int(self.timeout_seconds * 1000)),
            )
            return True
        except Exception as exc:
            logger.warning("Failed to initialize Google GenAI client (%s); using fallback.", type(exc).__name__)
            self._client = None
            return False

    def _call_gemini(self, prompt_text: str) -> str:
        from google.genai import types

        response = self._client.models.generate_content(
            model=self.model_name,
            contents=prompt_text,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                temperature=0.4,
                max_output_tokens=220,
            ),
        )
        return _clean_generated_text(str(getattr(response, "text", "") or ""))

    def generate(
        self,
        *,
        days_to_expiry: DaysToExpiry,
        plan_category: PlanCategory,
        plan_pt_quota: int,
        remaining_pt_tokens: int,
        risk_level: RiskLevel,
        end_date: date | str | None = None,
    ) -> tuple[str, bool]:
        end_date_str = (
            end_date.isoformat() if isinstance(end_date, date) else (str(end_date) if end_date else None)
        )
        fallback_kwargs = dict(
            days_to_expiry=days_to_expiry,
            plan_category=plan_category,
            plan_pt_quota=plan_pt_quota,
            remaining_pt_tokens=remaining_pt_tokens,
            risk_level=risk_level,
            end_date=end_date,
        )

        if self._client is None:
            return generate_fallback_message(**fallback_kwargs), True

        user_prompt = _build_user_prompt(
            days_to_expiry=days_to_expiry,
            plan_category=plan_category,
            plan_pt_quota=plan_pt_quota,
            remaining_pt_tokens=remaining_pt_tokens,
            risk_level=risk_level,
            end_date_str=end_date_str,
        )
        full_prompt = _build_gemini_prompt(user_prompt)

        future = self._executor.submit(self._call_gemini, full_prompt)
        try:
            candidate = future.result(timeout=self.timeout_seconds)
        except FuturesTimeoutError:
            logger.warning("Gemini API timed out after %.1fs; using fallback.", self.timeout_seconds)
            return generate_fallback_message(**fallback_kwargs), True
        except Exception as exc:
            # Never log raw exception if it could echo secrets; log type + status code if present
            status_code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
            logger.warning(
                "Gemini API error (%s, status=%s); using fallback.",
                type(exc).__name__,
                status_code,
            )
            return generate_fallback_message(**fallback_kwargs), True

        is_valid, reasons = validate_message_output(candidate, {"end_date": end_date_str})
        if not is_valid:
            logger.info("Gemini output failed guardrails (%s); using fallback.", ", ".join(reasons))
            return generate_fallback_message(**fallback_kwargs), True

        return candidate, False

    def close(self) -> None:
        self._executor.shutdown(wait=False, cancel_futures=True)


class SLMMessageGenerator(BaseMessageProvider):
    """Optional local CPU GGUF SLM provider (LLM_PROVIDER=slm) with guardrails & auto-fallback."""

    provider_name = "slm"

    def __init__(
        self,
        model_path: str | Path,
        model_name: str = "qwen2.5-1.5b-instruct-q4_k_m",
        model_repo: str = "Qwen/Qwen2.5-1.5B-Instruct-GGUF",
        model_filename: str = "qwen2.5-1.5b-instruct-q4_k_m.gguf",
        enabled: bool = True,
        auto_download: bool = False,
        timeout_seconds: float = 25.0,
        n_ctx: int = 1536,
        n_threads: int = 2,
        max_tokens: int = 180,
        temperature: float = 0.3,
        llm_client: Any = None,
    ) -> None:
        self.model_path = Path(model_path)
        self.model_name = model_name
        self.model_repo = model_repo
        self.model_filename = model_filename
        self.enabled = enabled
        self.auto_download = auto_download
        self.timeout_seconds = timeout_seconds
        self.n_ctx = n_ctx
        self.n_threads = max(1, min(n_threads, os.cpu_count() or 2))
        self.max_tokens = max_tokens
        self.temperature = temperature
        self._llm: Any = llm_client
        self._lock = threading.Lock()
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="slm-worker")

    @property
    def is_loaded(self) -> bool:
        return self._llm is not None

    @property
    def is_ready(self) -> bool:
        return self.is_loaded

    def _ensure_model_file(self) -> bool:
        if self.model_path.is_file():
            return True
        alt_cache = Path("models_cache") / self.model_filename
        if alt_cache.is_file():
            self.model_path = alt_cache
            return True
        alt_models = Path("models") / self.model_filename
        if alt_models.is_file():
            self.model_path = alt_models
            return True
        if not self.auto_download:
            return False
        try:
            from huggingface_hub import hf_hub_download

            self.model_path.parent.mkdir(parents=True, exist_ok=True)
            downloaded = hf_hub_download(
                repo_id=self.model_repo,
                filename=self.model_filename,
                local_dir=str(self.model_path.parent),
            )
            downloaded_path = Path(downloaded)
            if downloaded_path != self.model_path and downloaded_path.is_file():
                downloaded_path.replace(self.model_path)
            return self.model_path.is_file()
        except Exception as exc:
            logger.warning("Failed to auto-download SLM model: %s", exc)
            return False

    def load(self) -> bool:
        if not self.enabled:
            self._llm = None
            return False
        if self._llm is not None:
            return True
        if not self._ensure_model_file():
            return False
        try:
            from llama_cpp import Llama

            self._llm = Llama(
                model_path=str(self.model_path),
                n_gpu_layers=0,
                n_ctx=self.n_ctx,
                n_threads=self.n_threads,
                verbose=False,
            )
            return True
        except Exception as exc:
            logger.warning("Failed to initialize llama-cpp-python SLM: %s", exc)
            self._llm = None
            return False

    def _run_completion(self, messages: list[dict[str, str]]) -> str:
        with self._lock:
            result = self._llm.create_chat_completion(
                messages=messages,
                max_tokens=self.max_tokens,
                temperature=self.temperature,
                top_p=0.9,
                repeat_penalty=1.1,
            )
        content = result["choices"][0]["message"]["content"]
        return _clean_generated_text(str(content or ""))

    def generate(
        self,
        *,
        days_to_expiry: DaysToExpiry,
        plan_category: PlanCategory,
        plan_pt_quota: int,
        remaining_pt_tokens: int,
        risk_level: RiskLevel,
        end_date: date | str | None = None,
    ) -> tuple[str, bool]:
        end_date_str = (
            end_date.isoformat() if isinstance(end_date, date) else (str(end_date) if end_date else None)
        )
        fallback_kwargs = dict(
            days_to_expiry=days_to_expiry,
            plan_category=plan_category,
            plan_pt_quota=plan_pt_quota,
            remaining_pt_tokens=remaining_pt_tokens,
            risk_level=risk_level,
            end_date=end_date,
        )

        if not self.enabled or self._llm is None:
            return generate_fallback_message(**fallback_kwargs), True

        messages: list[dict[str, str]] = [
            {"role": "system", "content": SYSTEM_PROMPT},
            *FEW_SHOT_MESSAGES,
            {
                "role": "user",
                "content": _build_user_prompt(
                    days_to_expiry=days_to_expiry,
                    plan_category=plan_category,
                    plan_pt_quota=plan_pt_quota,
                    remaining_pt_tokens=remaining_pt_tokens,
                    risk_level=risk_level,
                    end_date_str=end_date_str,
                ),
            },
        ]

        future = self._executor.submit(self._run_completion, messages)
        try:
            candidate = future.result(timeout=self.timeout_seconds)
        except FuturesTimeoutError:
            logger.warning("SLM generation timed out after %.1fs; using fallback.", self.timeout_seconds)
            return generate_fallback_message(**fallback_kwargs), True
        except Exception as exc:
            logger.warning("SLM generation error (%s); using fallback.", type(exc).__name__)
            return generate_fallback_message(**fallback_kwargs), True

        is_valid, reasons = validate_message_output(candidate, {"end_date": end_date_str})
        if not is_valid:
            logger.info("SLM output failed guardrails (%s); using fallback.", ", ".join(reasons))
            return generate_fallback_message(**fallback_kwargs), True

        return candidate, False

    def close(self) -> None:
        self._executor.shutdown(wait=False, cancel_futures=True)


def create_message_provider(settings: Settings) -> BaseMessageProvider:
    """Factory that builds the configured LLM_PROVIDER instance."""
    provider = settings.llm_provider
    if provider == "fallback":
        return FallbackMessageProvider()
    if provider == "gemini":
        return GeminiMessageProvider(
            api_key=settings.gemini_api_key,
            model_name=settings.gemini_model,
            timeout_seconds=settings.llm_timeout_seconds,
        )
    return SLMMessageGenerator(
        model_path=settings.slm_model_path,
        model_name=settings.slm_model_name,
        model_repo=settings.slm_model_repo,
        model_filename=settings.slm_model_filename,
        enabled=settings.slm_enabled,
        auto_download=settings.slm_auto_download,
        timeout_seconds=settings.slm_timeout_seconds,
        n_ctx=settings.slm_n_ctx,
        n_threads=settings.slm_n_threads,
        max_tokens=settings.slm_max_tokens,
    )
