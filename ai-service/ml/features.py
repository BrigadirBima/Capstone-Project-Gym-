"""Custom scikit-learn feature engineering & denoising transformer for Aisyah Gym (v2.2).

Accepts the exact 15 raw Kontrak Data v2.0 input features (zero API breaking changes),
engineers domain-grounded behavioral, lifetime PT recovery, token-urgency, late-gap
severity, and non-linear plan-tier features, and optionally prunes proven low-signal /
collinear columns inside the pipeline (`drop_noise=True`).
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin

RAW_NUMERIC_FEATURES: list[str] = [
    "days_to_expiry",
    "plan_price",
    "plan_pt_quota",
    "renewal_count",
    "previous_late_renewal_count",
    "avg_renewal_gap_days",
    "failed_or_expired_orders_count",
    "pt_topup_count",
    "pt_sessions_completed_cycle",
    "pt_noshow_or_cancel_count",
    "pt_noshow_or_cancel_rate",
    "remaining_pt_tokens",
    "past_gym_daily_count",
]

RAW_CATEGORICAL_FEATURES: list[str] = [
    "plan_category",
    "payment_method",
]

# Backward-compatible derived features (v2.0)
DERIVED_V20_FEATURES: list[str] = [
    "previous_late_renewal_ratio",
    "is_new_member",
    "has_failed_orders",
    "failed_orders_per_cycle",
    "pt_utilization_ratio",
    "has_remaining_pt_tokens",
    "has_pt_engagement",
    "is_early_renewer",
]

# Backward-compatible derived features (v2.1)
DERIVED_V21_FEATURES: list[str] = [
    "is_late_gap",
    "log_failed_orders",
    "log_pt_completed",
    "log_pos_gap_days",
    "log_remaining_tokens",
    "friction_index",
    "pt_activity_per_quota",
]

# New high-signal domain features (v2.2) discovered via 5x5 StratifiedGroupKFold ablation
DERIVED_V22_NUMERIC_FEATURES: list[str] = [
    "log_tokens_per_day_left",
    "log_est_lifetime_pt_completed",
    "log_est_total_pt_bookings",
    "log_est_late_gap_severity",
]

DERIVED_V22_CATEGORICAL_FEATURES: list[str] = [
    "plan_tier",
]

DERIVED_NUMERIC_FEATURES: list[str] = (
    DERIVED_V20_FEATURES + DERIVED_V21_FEATURES + DERIVED_V22_NUMERIC_FEATURES
)

NUMERIC_FEATURES: list[str] = RAW_NUMERIC_FEATURES + DERIVED_NUMERIC_FEATURES
CATEGORICAL_FEATURES: list[str] = RAW_CATEGORICAL_FEATURES + DERIVED_V22_CATEGORICAL_FEATURES

# Compact v2.2 denoised feature set (13 numeric + 2 categorical = 15 high-signal features).
# Prunes proven low-signal, non-generalizing, or collinear raw/derived columns internally
# while preserving the exact 15-feature Kontrak Data v2.0 input contract.
DENOISED_NUMERIC_FEATURES: list[str] = [
    "plan_pt_quota",
    "renewal_count",
    "avg_renewal_gap_days",
    "pt_topup_count",
    "pt_noshow_or_cancel_count",
    "pt_noshow_or_cancel_rate",
    "remaining_pt_tokens",
    "previous_late_renewal_ratio",
    "has_failed_orders",
    "pt_activity_per_quota",
    "log_tokens_per_day_left",
    "log_est_total_pt_bookings",
    "log_est_late_gap_severity",
]

DENOISED_CATEGORICAL_FEATURES: list[str] = [
    "plan_category",
    "plan_tier",
]

NOISE_NUMERIC_FEATURES: list[str] = [
    col for col in NUMERIC_FEATURES if col not in DENOISED_NUMERIC_FEATURES
]
NOISE_CATEGORICAL_FEATURES: list[str] = [
    col for col in CATEGORICAL_FEATURES if col not in DENOISED_CATEGORICAL_FEATURES
]
NOISE_FEATURES: list[str] = NOISE_CATEGORICAL_FEATURES + NOISE_NUMERIC_FEATURES

RAW_INPUT_FEATURES: list[str] = RAW_NUMERIC_FEATURES + RAW_CATEGORICAL_FEATURES
FULL_MODEL_INPUT_FEATURES: list[str] = NUMERIC_FEATURES + CATEGORICAL_FEATURES
DENOISED_MODEL_INPUT_FEATURES: list[str] = DENOISED_NUMERIC_FEATURES + DENOISED_CATEGORICAL_FEATURES
MODEL_INPUT_FEATURES: list[str] = DENOISED_MODEL_INPUT_FEATURES


def get_feature_groups(drop_noise: bool = True) -> tuple[list[str], list[str]]:
    """Return (numeric_features, categorical_features) matching GymFeatureEngineer(drop_noise)."""
    if drop_noise:
        return list(DENOISED_NUMERIC_FEATURES), list(DENOISED_CATEGORICAL_FEATURES)
    return list(NUMERIC_FEATURES), list(CATEGORICAL_FEATURES)


def engineer_features(df: pd.DataFrame, drop_noise: bool = True) -> pd.DataFrame:
    """Stateless v2.2 feature engineering & denoising used in training and FastAPI inference."""
    out = df.copy()

    out["plan_category"] = out["plan_category"].astype(str).str.strip()
    out["payment_method"] = out["payment_method"].astype(str).str.strip()

    dte_arr = out["days_to_expiry"].to_numpy(dtype=float)
    renewal_arr = out["renewal_count"].to_numpy(dtype=float)
    late_ren_arr = out["previous_late_renewal_count"].to_numpy(dtype=float)
    gap_arr = out["avg_renewal_gap_days"].to_numpy(dtype=float)
    failed_arr = out["failed_or_expired_orders_count"].to_numpy(dtype=float)
    quota_arr = out["plan_pt_quota"].to_numpy(dtype=float)
    completed_pt_arr = out["pt_sessions_completed_cycle"].to_numpy(dtype=float)
    noshow_cnt_arr = out["pt_noshow_or_cancel_count"].to_numpy(dtype=float)
    noshow_rate_arr = out["pt_noshow_or_cancel_rate"].to_numpy(dtype=float)
    remaining_pt_arr = out["remaining_pt_tokens"].to_numpy(dtype=float)

    # 8 derived features (Kontrak Data v2.0)
    out["previous_late_renewal_ratio"] = np.where(
        renewal_arr > 0, late_ren_arr / np.maximum(renewal_arr, 1.0), 0.0
    )
    out["is_new_member"] = (out["renewal_count"] == 0).astype(int)
    out["has_failed_orders"] = (out["failed_or_expired_orders_count"] > 0).astype(int)
    out["failed_orders_per_cycle"] = failed_arr / (renewal_arr + 1.0)

    pt_total = completed_pt_arr + remaining_pt_arr
    out["pt_utilization_ratio"] = np.where(
        pt_total > 0, completed_pt_arr / np.maximum(pt_total, 1.0), 0.0
    )
    out["has_remaining_pt_tokens"] = (out["remaining_pt_tokens"] > 0).astype(int)
    out["has_pt_engagement"] = (
        (out["plan_pt_quota"] > 0)
        | (out["pt_topup_count"] > 0)
        | (out["pt_sessions_completed_cycle"] > 0)
        | (out["remaining_pt_tokens"] > 0)
    ).astype(int)
    out["is_early_renewer"] = (gap_arr < 0).astype(int)

    # 7 interaction & skewed-signal log features (v2.1)
    out["is_late_gap"] = (gap_arr > 0).astype(int)
    out["log_failed_orders"] = np.log1p(np.maximum(failed_arr, 0.0))
    out["log_pt_completed"] = np.log1p(np.maximum(completed_pt_arr, 0.0))
    out["log_pos_gap_days"] = np.log1p(np.maximum(gap_arr, 0.0))
    out["log_remaining_tokens"] = np.log1p(np.maximum(remaining_pt_arr, 0.0))
    out["friction_index"] = late_ren_arr + failed_arr
    out["pt_activity_per_quota"] = np.where(
        quota_arr > 0, completed_pt_arr / np.maximum(quota_arr, 1.0), 0.0
    )

    # 5 high-signal domain features (v2.2)
    # 1) Token sunk-cost density per remaining day before expiry
    out["log_tokens_per_day_left"] = np.log1p(
        np.maximum(remaining_pt_arr, 0.0) / (np.maximum(dte_arr, 0.0) + 1.0)
    )

    # 2-3) Exact mathematical recovery of lifetime PT bookings & completed sessions
    # from cumulative pt_noshow_or_cancel_count / pt_noshow_or_cancel_rate
    est_total_pt_bookings = np.where(
        noshow_rate_arr > 0.0,
        np.round(noshow_cnt_arr / np.maximum(noshow_rate_arr, 1e-9)),
        np.maximum(completed_pt_arr, 0.0),
    )
    est_lifetime_pt_completed = np.maximum(0.0, est_total_pt_bookings - noshow_cnt_arr)
    out["log_est_lifetime_pt_completed"] = np.log1p(est_lifetime_pt_completed)
    out["log_est_total_pt_bookings"] = np.log1p(np.maximum(est_total_pt_bookings, 0.0))

    # 4) True late-renewal delay severity undiluted by prior early/on-time cycles
    on_time_renewals = np.maximum(0.0, renewal_arr - late_ren_arr)
    total_renewal_gap_days = gap_arr * renewal_arr
    est_late_gap_severity = np.where(
        late_ren_arr > 0.0,
        np.maximum(0.0, total_renewal_gap_days + on_time_renewals)
        / np.maximum(late_ren_arr, 1.0),
        0.0,
    )
    out["log_est_late_gap_severity"] = np.log1p(est_late_gap_severity)

    # 5) Discrete plan tier to capture non-monotonic risk across PT quotas (0/3/6/9/12)
    out["plan_tier"] = np.rint(np.maximum(quota_arr, 0.0)).astype(int).astype(str)

    if drop_noise:
        return out[DENOISED_MODEL_INPUT_FEATURES]
    return out[FULL_MODEL_INPUT_FEATURES]


class GymFeatureEngineer(BaseEstimator, TransformerMixin):
    """Scikit-learn compatible stateless transformer wrapping engineer_features."""

    def __init__(self, drop_noise: bool = True) -> None:
        self.drop_noise = drop_noise

    def fit(self, X: pd.DataFrame, y: object = None) -> "GymFeatureEngineer":
        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:
        return engineer_features(X, drop_noise=self.drop_noise)
