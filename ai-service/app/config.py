from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

LLMProviderType = Literal["fallback", "slm", "gemini"]


class Settings(BaseSettings):
    """Application configuration loaded from environment variables or .env file (Kontrak v2.0)."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Security
    ai_service_api_key: str = ""

    # Application metadata
    app_name: str = "Aisyah Gym AI & GenAI Service"
    app_version: str = "2.0.0"
    environment: str = "development"
    port: int = 7860

    # ML risk classification (Kontrak Data v2.0, Model v2.2)
    ml_model_path: str = "artifacts/model.joblib"
    ml_metrics_path: str = "artifacts/metrics_final.json"
    ml_model_version: str = "renewal-risk-gb-denoised-v2.2"
    risk_threshold_low: float = 0.22
    risk_threshold_high: float = 0.42

    # Modular LLM provider ("gemini" | "fallback" | "slm")
    llm_provider: LLMProviderType = "gemini"
    llm_timeout_seconds: float = 15.0

    # Google AI Studio / Gemini API (default production provider)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    # Optional local CPU SLM settings (only used when LLM_PROVIDER=slm)
    slm_enabled: bool = True
    slm_model_name: str = "qwen2.5-1.5b-instruct-q4_k_m"
    slm_model_repo: str = "Qwen/Qwen2.5-1.5B-Instruct-GGUF"
    slm_model_filename: str = "qwen2.5-1.5b-instruct-q4_k_m.gguf"
    slm_model_path: str = "models_cache/qwen2.5-1.5b-instruct-q4_k_m.gguf"
    slm_auto_download: bool = False
    slm_timeout_seconds: float = 25.0
    slm_n_ctx: int = 1536
    slm_n_threads: int = 2
    slm_max_tokens: int = 180

    prompt_version: str = "wa-reminder-v2.0"


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
