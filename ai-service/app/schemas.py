from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator

DaysToExpiry = Literal[7, 5, 2, 0]
PlanCategory = Literal["GYM_REGULER", "BUNDLING"]
PaymentMethod = Literal[
    "QRIS",
    "VA_BCA",
    "VA_BRI",
    "VA_MANDIRI",
    "EWALLET_GOPAY",
    "EWALLET_OVO",
]
RiskLevel = Literal["LOW", "MEDIUM", "HIGH"]
LLMProviderName = Literal["fallback", "slm", "gemini"]


class HealthResponse(BaseModel):
    status: str = Field(..., examples=["ok"])
    ml_model_loaded: bool
    ml_model_version: str
    llm_provider: LLMProviderName
    llm_model: str
    llm_ready: bool
    prompt_version: str


class PredictRiskRequest(BaseModel):
    """Kontrak Data & API AI v2.0: 16 required input fields + 1 optional end_date for WA context."""

    user_ref: str = Field(..., min_length=1, examples=["USR-0056"])
    days_to_expiry: DaysToExpiry = Field(..., examples=[5])
    plan_price: int = Field(..., gt=0, examples=[150000])
    plan_pt_quota: int = Field(..., ge=0, examples=[0])
    renewal_count: int = Field(..., ge=0, examples=[1])
    previous_late_renewal_count: int = Field(..., ge=0, examples=[0])
    avg_renewal_gap_days: float = Field(..., examples=[-2.0])
    failed_or_expired_orders_count: int = Field(..., ge=0, examples=[0])
    pt_topup_count: int = Field(..., ge=0, examples=[0])
    pt_sessions_completed_cycle: int = Field(..., ge=0, examples=[0])
    pt_noshow_or_cancel_count: int = Field(..., ge=0, examples=[0])
    pt_noshow_or_cancel_rate: float = Field(..., ge=0.0, le=1.0, examples=[0.0])
    remaining_pt_tokens: int = Field(..., ge=0, examples=[0])
    past_gym_daily_count: int = Field(..., ge=0, examples=[0])
    plan_category: PlanCategory = Field(..., examples=["GYM_REGULER"])
    payment_method: PaymentMethod = Field(..., examples=["QRIS"])
    end_date: Optional[date] = Field(default=None, examples=["2026-12-10"])

    @model_validator(mode="after")
    def validate_contract_v2_rules(self) -> "PredictRiskRequest":
        if self.previous_late_renewal_count > self.renewal_count:
            raise ValueError("previous_late_renewal_count must be <= renewal_count")

        if self.renewal_count == 0 and self.avg_renewal_gap_days != 0.0:
            raise ValueError("avg_renewal_gap_days must be 0.0 when renewal_count == 0")

        if self.plan_category == "GYM_REGULER" and self.plan_pt_quota != 0:
            raise ValueError("plan_pt_quota must be 0 when plan_category == 'GYM_REGULER'")

        if self.plan_category == "BUNDLING" and self.plan_pt_quota <= 0:
            raise ValueError("plan_pt_quota must be > 0 when plan_category == 'BUNDLING'")

        if self.pt_noshow_or_cancel_count == 0 and self.pt_noshow_or_cancel_rate != 0.0:
            raise ValueError("pt_noshow_or_cancel_rate must be 0.0 when pt_noshow_or_cancel_count == 0")

        return self


class PredictRiskResponse(BaseModel):
    user_ref: str
    risk_level: RiskLevel
    late_renewal_probability: float = Field(..., ge=0.0, le=1.0)
    model_version: str
    prompt_version: str
    draft_message: str
    is_fallback: bool
