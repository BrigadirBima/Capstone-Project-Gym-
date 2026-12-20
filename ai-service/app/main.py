from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI

from app.api.routes import router
from app.config import get_settings
from app.services.message_generator import create_message_provider
from app.services.risk_predictor import RiskPredictor


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Load ML model artifact and configured modular LLM_PROVIDER on startup."""
    settings_provider = app.dependency_overrides.get(get_settings, get_settings)
    settings = settings_provider()

    predictor = RiskPredictor(
        model_path=settings.ml_model_path,
        metadata_path=settings.ml_metrics_path,
        default_model_version=settings.ml_model_version,
        low_threshold=settings.risk_threshold_low,
        high_threshold=settings.risk_threshold_high,
    )
    ml_loaded = predictor.load()
    app.state.risk_predictor = predictor if ml_loaded else None
    app.state.ml_model_loaded = ml_loaded
    app.state.ml_model_version = predictor.model_version if ml_loaded else settings.ml_model_version

    message_provider = create_message_provider(settings)
    llm_ready = message_provider.load()
    app.state.message_provider = message_provider
    app.state.llm_provider = settings.llm_provider
    app.state.llm_model = message_provider.model_name
    app.state.llm_ready = llm_ready

    try:
        yield
    finally:
        message_provider.close()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "AI & Generative AI Microservice for Aisyah Gym Management & Smart Reminder System "
            "(Capstone A26-CS067 — Kontrak Data & API v2.0)."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )
    app.include_router(router)
    return app


app = create_app()
