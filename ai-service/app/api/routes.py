from fastapi import APIRouter, Depends, Request

from app.config import Settings, get_settings
from app.schemas import (
    HealthResponse,
    PredictRiskRequest,
    PredictRiskResponse,
    RiskLevel,
)
from app.security import verify_api_key
from app.services.fallback_templates import generate_fallback_message
from app.services.message_generator import BaseMessageProvider
from app.services.risk_predictor import RiskPredictor

router = APIRouter()


def _map_probability_to_risk(probability: float, settings: Settings) -> RiskLevel:
    if probability < settings.risk_threshold_low:
        return "LOW"
    if probability <= settings.risk_threshold_high:
        return "MEDIUM"
    return "HIGH"


def _mock_predict_risk(
    payload: PredictRiskRequest,
    settings: Settings,
) -> tuple[float, RiskLevel, str]:
    """Deterministic fallback score used only if no .joblib model artifact is loaded."""
    score = 0.20
    if payload.previous_late_renewal_count > 0:
        score += 0.25
    if payload.failed_or_expired_orders_count > 0:
        score += 0.20
    if payload.avg_renewal_gap_days > 0:
        score += 0.15
    if payload.days_to_expiry <= 2:
        score += 0.10
    probability = round(min(max(score, 0.0), 0.99), 4)
    return probability, _map_probability_to_risk(probability, settings), settings.ml_model_version


def _predict_with_service(
    request: Request,
    payload: PredictRiskRequest,
    settings: Settings,
) -> tuple[float, RiskLevel, str]:
    predictor: RiskPredictor | None = getattr(request.app.state, "risk_predictor", None)
    if predictor is not None and predictor.is_loaded:
        return predictor.predict(payload)
    return _mock_predict_risk(payload, settings)


def _generate_message_with_provider(
    request: Request,
    payload: PredictRiskRequest,
    risk_level: RiskLevel,
) -> tuple[str, bool]:
    provider: BaseMessageProvider | None = getattr(request.app.state, "message_provider", None)
    if provider is not None:
        return provider.generate(
            days_to_expiry=payload.days_to_expiry,
            plan_category=payload.plan_category,
            plan_pt_quota=payload.plan_pt_quota,
            remaining_pt_tokens=payload.remaining_pt_tokens,
            risk_level=risk_level,
            end_date=payload.end_date,
        )
    return (
        generate_fallback_message(
            days_to_expiry=payload.days_to_expiry,
            plan_category=payload.plan_category,
            plan_pt_quota=payload.plan_pt_quota,
            remaining_pt_tokens=payload.remaining_pt_tokens,
            risk_level=risk_level,
            end_date=payload.end_date,
        ),
        True,
    )


@router.get("/health", response_model=HealthResponse, tags=["System"])
def health_check(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    ml_loaded = bool(getattr(request.app.state, "ml_model_loaded", False))
    ml_version = str(getattr(request.app.state, "ml_model_version", settings.ml_model_version))
    provider: BaseMessageProvider | None = getattr(request.app.state, "message_provider", None)
    llm_provider = getattr(request.app.state, "llm_provider", settings.llm_provider)
    llm_model = provider.model_name if provider is not None else settings.gemini_model
    llm_ready = bool(provider.is_ready) if provider is not None else False
    return HealthResponse(
        status="ok",
        ml_model_loaded=ml_loaded,
        ml_model_version=ml_version,
        llm_provider=llm_provider,
        llm_model=llm_model,
        llm_ready=llm_ready,
        prompt_version=settings.prompt_version,
    )


@router.post(
    "/predict-risk",
    response_model=PredictRiskResponse,
    dependencies=[Depends(verify_api_key)],
    tags=["Inference"],
)
def predict_risk(
    request: Request,
    payload: PredictRiskRequest,
    settings: Settings = Depends(get_settings),
) -> PredictRiskResponse:
    """Primary Kontrak v2.0 endpoint: ML risk prediction + contextual WhatsApp draft."""
    probability, risk_level, model_version = _predict_with_service(request, payload, settings)
    draft_message, is_fallback = _generate_message_with_provider(request, payload, risk_level)
    return PredictRiskResponse(
        user_ref=payload.user_ref,
        risk_level=risk_level,
        late_renewal_probability=probability,
        model_version=model_version,
        prompt_version=settings.prompt_version,
        draft_message=draft_message,
        is_fallback=is_fallback,
    )
