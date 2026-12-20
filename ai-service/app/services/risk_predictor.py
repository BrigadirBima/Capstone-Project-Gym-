"""Inference wrapper for Aisyah Gym renewal risk classification model (.joblib, Kontrak v2.0).

Loads `artifacts/model.joblib` (with embedded `ml.features.GymFeatureEngineer`) and
`artifacts/metrics_final.json` (model_version and val-calibrated risk thresholds).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

from app.schemas import PredictRiskRequest, RiskLevel


class RiskPredictor:
    """Loads the exported scikit-learn pipeline and predicts late renewal risk."""

    def __init__(
        self,
        model_path: str | Path,
        metadata_path: str | Path | None = None,
        default_model_version: str = "renewal-risk-gb-denoised-v2.2",
        low_threshold: float = 0.22,
        high_threshold: float = 0.42,
    ) -> None:
        self.model_path = Path(model_path)
        self.metadata_path = (
            Path(metadata_path)
            if metadata_path is not None
            else self.model_path.parent / "metrics_final.json"
        )
        self.model_version = default_model_version
        self.low_threshold = low_threshold
        self.high_threshold = high_threshold
        self._model: Any = None

    @property
    def is_loaded(self) -> bool:
        return self._model is not None

    def load(self) -> bool:
        """Load the .joblib pipeline artifact and metrics_final.json metadata."""
        if not self.model_path.is_file():
            self._model = None
            return False

        self._model = joblib.load(self.model_path)

        if self.metadata_path.is_file():
            try:
                meta = json.loads(self.metadata_path.read_text(encoding="utf-8"))
                if meta.get("model_version"):
                    self.model_version = str(meta["model_version"])
                thresholds = meta.get("risk_thresholds")
                if isinstance(thresholds, dict):
                    if "low_max" in thresholds:
                        self.low_threshold = float(thresholds["low_max"])
                    if "high_min" in thresholds:
                        self.high_threshold = float(thresholds["high_min"])
            except (OSError, json.JSONDecodeError, ValueError, TypeError):
                pass

        return True

    def map_probability_to_risk(self, probability: float) -> RiskLevel:
        """Map probability to LOW (< low_threshold), MEDIUM (low..high), HIGH (> high_threshold)."""
        if probability < self.low_threshold:
            return "LOW"
        if probability <= self.high_threshold:
            return "MEDIUM"
        return "HIGH"

    def predict(self, payload: PredictRiskRequest) -> tuple[float, RiskLevel, str]:
        """Run end-to-end Kontrak v2.0 pipeline prediction on a validated API request."""
        if self._model is None:
            raise RuntimeError("ML model is not loaded.")

        row = {
            "days_to_expiry": payload.days_to_expiry,
            "plan_price": payload.plan_price,
            "plan_pt_quota": payload.plan_pt_quota,
            "renewal_count": payload.renewal_count,
            "previous_late_renewal_count": payload.previous_late_renewal_count,
            "avg_renewal_gap_days": payload.avg_renewal_gap_days,
            "failed_or_expired_orders_count": payload.failed_or_expired_orders_count,
            "pt_topup_count": payload.pt_topup_count,
            "pt_sessions_completed_cycle": payload.pt_sessions_completed_cycle,
            "pt_noshow_or_cancel_count": payload.pt_noshow_or_cancel_count,
            "pt_noshow_or_cancel_rate": payload.pt_noshow_or_cancel_rate,
            "remaining_pt_tokens": payload.remaining_pt_tokens,
            "past_gym_daily_count": payload.past_gym_daily_count,
            "plan_category": payload.plan_category,
            "payment_method": payload.payment_method,
        }
        input_df = pd.DataFrame([row])

        raw_prob = float(self._model.predict_proba(input_df)[0, 1])
        probability = round(min(max(raw_prob, 0.0), 1.0), 4)
        risk_level = self.map_probability_to_risk(probability)
        return probability, risk_level, self.model_version
