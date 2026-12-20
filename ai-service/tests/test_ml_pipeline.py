from __future__ import annotations

import json
import time
import warnings
from pathlib import Path

import pandas as pd
import pytest

from app.schemas import PredictRiskRequest
from app.services.risk_predictor import RiskPredictor
from ml.features import (
    DENOISED_MODEL_INPUT_FEATURES,
    DERIVED_NUMERIC_FEATURES,
    FULL_MODEL_INPUT_FEATURES,
    NOISE_FEATURES,
    GymFeatureEngineer,
)
from ml.validate_data import validate_dataset, validate_splits_integrity


def test_official_v2_datasets_and_splits_pass_validation() -> None:
    mr = validate_dataset("data/processed/model_ready.csv")
    assert mr["valid"] is True
    assert mr["n_rows"] == 1898
    assert mr["n_columns"] == 17
    assert mr["total_nulls"] == 0
    assert mr["duplicate_rows"] == 0

    sample = validate_dataset("data/processed/sample_50_rows.csv")
    assert sample["valid"] is True
    assert sample["n_rows"] == 50
    assert sample["n_columns"] == 17

    splits = validate_splits_integrity("data/splits")
    assert splits["valid"] is True
    assert splits["zero_overlap_verified"] is True
    assert splits["total_rows"] == 1898
    assert splits["user_overlap"] == {"train_val": 0, "train_test": 0, "val_test": 0}


def test_feature_engineer_v2_derived_features() -> None:
    sample = pd.DataFrame(
        [
            {
                "days_to_expiry": 2,
                "plan_price": 645000,
                "plan_pt_quota": 6,
                "renewal_count": 4,
                "previous_late_renewal_count": 2,
                "avg_renewal_gap_days": -1.5,
                "failed_or_expired_orders_count": 2,
                "pt_topup_count": 1,
                "pt_sessions_completed_cycle": 3,
                "pt_noshow_or_cancel_count": 1,
                "pt_noshow_or_cancel_rate": 0.25,
                "remaining_pt_tokens": 3,
                "past_gym_daily_count": 0,
                "plan_category": "BUNDLING",
                "payment_method": "QRIS",
            },
            {
                "days_to_expiry": 7,
                "plan_price": 150000,
                "plan_pt_quota": 0,
                "renewal_count": 0,
                "previous_late_renewal_count": 0,
                "avg_renewal_gap_days": 0.0,
                "failed_or_expired_orders_count": 0,
                "pt_topup_count": 0,
                "pt_sessions_completed_cycle": 0,
                "pt_noshow_or_cancel_count": 0,
                "pt_noshow_or_cancel_rate": 0.0,
                "remaining_pt_tokens": 0,
                "past_gym_daily_count": 1,
                "plan_category": "GYM_REGULER",
                "payment_method": "VA_BCA",
            },
        ]
    )

    fe = GymFeatureEngineer(drop_noise=True)
    transformed = fe.fit_transform(sample)
    assert list(transformed.columns) == DENOISED_MODEL_INPUT_FEATURES
    for noise_col in NOISE_FEATURES:
        assert noise_col not in transformed.columns

    fe_full = GymFeatureEngineer(drop_noise=False)
    transformed_full = fe_full.fit_transform(sample)
    assert list(transformed_full.columns) == FULL_MODEL_INPUT_FEATURES
    for col in DERIVED_NUMERIC_FEATURES:
        assert col in transformed_full.columns

    # Row 0 (v2.0 + v2.1 + v2.2 denoised & full features)
    assert transformed.loc[0, "previous_late_renewal_ratio"] == pytest.approx(0.5)
    assert transformed.loc[0, "has_failed_orders"] == 1
    assert transformed.loc[0, "pt_activity_per_quota"] == pytest.approx(0.5)
    assert transformed.loc[0, "log_tokens_per_day_left"] == pytest.approx(float(pd.Series([3.0 / 3.0]).apply(lambda x: __import__("math").log1p(x)).iloc[0]))
    assert transformed.loc[0, "log_est_total_pt_bookings"] == pytest.approx(__import__("math").log1p(4.0))
    assert transformed.loc[0, "log_est_late_gap_severity"] == pytest.approx(0.0)
    assert transformed.loc[0, "plan_tier"] == "6"

    assert transformed_full.loc[0, "is_new_member"] == 0
    assert transformed_full.loc[0, "failed_orders_per_cycle"] == pytest.approx(0.4)
    assert transformed_full.loc[0, "pt_utilization_ratio"] == pytest.approx(0.5)
    assert transformed_full.loc[0, "has_remaining_pt_tokens"] == 1
    assert transformed_full.loc[0, "has_pt_engagement"] == 1
    assert transformed_full.loc[0, "is_early_renewer"] == 1
    assert transformed_full.loc[0, "is_late_gap"] == 0
    assert transformed_full.loc[0, "friction_index"] == pytest.approx(4.0)

    # Row 1 (new GYM_REGULER member, 0 PT)
    assert transformed.loc[1, "previous_late_renewal_ratio"] == pytest.approx(0.0)
    assert transformed.loc[1, "has_failed_orders"] == 0
    assert transformed.loc[1, "pt_activity_per_quota"] == pytest.approx(0.0)
    assert transformed.loc[1, "log_tokens_per_day_left"] == pytest.approx(0.0)
    assert transformed.loc[1, "log_est_total_pt_bookings"] == pytest.approx(0.0)
    assert transformed.loc[1, "log_est_late_gap_severity"] == pytest.approx(0.0)
    assert transformed.loc[1, "plan_tier"] == "0"

    assert transformed_full.loc[1, "is_new_member"] == 1
    assert transformed_full.loc[1, "failed_orders_per_cycle"] == pytest.approx(0.0)
    assert transformed_full.loc[1, "pt_utilization_ratio"] == pytest.approx(0.0)
    assert transformed_full.loc[1, "has_remaining_pt_tokens"] == 0
    assert transformed_full.loc[1, "has_pt_engagement"] == 0
    assert transformed_full.loc[1, "is_early_renewer"] == 0
    assert transformed_full.loc[1, "is_late_gap"] == 0
    assert transformed_full.loc[1, "friction_index"] == pytest.approx(0.0)


def test_kaggle_trained_v2_model_loads_zero_warnings_and_predicts() -> None:
    model_path = Path("artifacts/model.joblib")
    metrics_path = Path("artifacts/metrics_final.json")
    assert model_path.is_file(), "Expected Kaggle-trained v2.2 model at artifacts/model.joblib"
    assert metrics_path.is_file(), "Expected Kaggle v2.2 metrics at artifacts/metrics_final.json"

    metadata = json.loads(metrics_path.read_text(encoding="utf-8"))
    assert metadata["dataset_mode"] == "official_ds_v2.0"
    assert metadata["trained_on"] == "kaggle"
    assert metadata["zero_user_overlap_verified"] is True
    assert metadata["model_version"].endswith("-v2.2")
    assert len(metadata["val_comparison"]) == 10
    assert len(metadata["test_comparison"]) == 10
    assert "naive_baselines" in metadata
    assert "full_552_group_cv" in metadata
    assert metadata["risk_thresholds"]["calibrated_on"] == "val.csv"

    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        predictor = RiskPredictor(model_path=model_path, metadata_path=metrics_path)
        assert predictor.load() is True

    version_warnings = [w for w in caught if "InconsistentVersionWarning" in str(w.category)]
    assert version_warnings == [], f"Unexpected sklearn version warnings: {version_warnings}"

    req = PredictRiskRequest(
        user_ref="USR-9001",
        days_to_expiry=5,
        plan_price=150000,
        plan_pt_quota=0,
        renewal_count=2,
        previous_late_renewal_count=0,
        avg_renewal_gap_days=-1.5,
        failed_or_expired_orders_count=0,
        pt_topup_count=0,
        pt_sessions_completed_cycle=0,
        pt_noshow_or_cancel_count=0,
        pt_noshow_or_cancel_rate=0.0,
        remaining_pt_tokens=0,
        past_gym_daily_count=0,
        plan_category="GYM_REGULER",
        payment_method="QRIS",
    )
    start = time.perf_counter()
    prob, risk_level, model_version = predictor.predict(req)
    elapsed_ms = (time.perf_counter() - start) * 1000.0

    assert 0.0 <= prob <= 1.0
    assert risk_level in {"LOW", "MEDIUM", "HIGH"}
    assert model_version == metadata["model_version"]
    assert elapsed_ms < 200.0
