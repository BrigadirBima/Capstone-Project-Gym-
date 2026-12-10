"""Portable Domain Feature Engineering Transformer for Aisyah GYM Risk Classifier.
Disimpan sebagai modul terpisah agar joblib.load() di FastAPI / Hugging Face Spaces
tidak mengalami error AttributeError pada __main__.
"""
import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin

NUM_BASE_COLS = [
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

CAT_BASE_COLS = ["plan_category", "payment_method"]

INPUT_CONTRACT_COLS = NUM_BASE_COLS + CAT_BASE_COLS

DERIVED_NUM_COLS = [
    "late_renewal_rate",
    "failed_orders_per_cycle",
    "has_failed_order",
    "is_new_member",
    "pt_utilization_ratio",
    "has_pt_engagement",
    "risk_history_flag",
]

ALL_NUM_AFTER_FE = NUM_BASE_COLS + DERIVED_NUM_COLS


class DomainFeatureBuilder(BaseEstimator, TransformerMixin):
    """Membentuk 7 fitur domain turunan secara deterministik dari 15 fitur kontrak input API."""

    def fit(self, X, y=None):
        return self

    def transform(self, X):
        df = X.copy() if isinstance(X, pd.DataFrame) else pd.DataFrame(X, columns=INPUT_CONTRACT_COLS)
        denom_ren = df["renewal_count"].replace(0, np.nan)
        df["late_renewal_rate"] = (df["previous_late_renewal_count"] / denom_ren).fillna(0.0)
        df["failed_orders_per_cycle"] = df["failed_or_expired_orders_count"] / (df["renewal_count"] + 1.0)
        df["has_failed_order"] = (df["failed_or_expired_orders_count"] > 0).astype(int)
        df["is_new_member"] = (df["renewal_count"] == 0).astype(int)
        df["pt_utilization_ratio"] = (
            df["pt_sessions_completed_cycle"]
            / (df["plan_pt_quota"] + df["remaining_pt_tokens"] + 1.0)
        )
        df["has_pt_engagement"] = (
            (df["pt_sessions_completed_cycle"] > 0) | (df["pt_topup_count"] > 0)
        ).astype(int)
        df["risk_history_flag"] = (
            (df["previous_late_renewal_count"] > 0) | (df["avg_renewal_gap_days"] > 0)
        ).astype(int)
        return df
