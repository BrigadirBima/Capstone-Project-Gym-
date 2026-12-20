from copy import deepcopy
from typing import Any

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app

TEST_API_KEY = "test-secret-api-key-aisyah-gym-v2"


def _get_test_settings() -> Settings:
    return Settings(
        ai_service_api_key=TEST_API_KEY,
        ml_model_path="artifacts/model.joblib",
        ml_metrics_path="artifacts/metrics_final.json",
        llm_provider="fallback",
        prompt_version="wa-reminder-v2.0",
    )


@pytest.fixture()
def client() -> TestClient:
    app = create_app()
    app.dependency_overrides[get_settings] = _get_test_settings
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def valid_reguler_payload() -> dict[str, Any]:
    return {
        "user_ref": "USR-0056",
        "days_to_expiry": 7,
        "plan_price": 150000,
        "plan_pt_quota": 0,
        "renewal_count": 1,
        "previous_late_renewal_count": 0,
        "avg_renewal_gap_days": -2.0,
        "failed_or_expired_orders_count": 0,
        "pt_topup_count": 0,
        "pt_sessions_completed_cycle": 0,
        "pt_noshow_or_cancel_count": 0,
        "pt_noshow_or_cancel_rate": 0.0,
        "remaining_pt_tokens": 0,
        "past_gym_daily_count": 0,
        "plan_category": "GYM_REGULER",
        "payment_method": "QRIS",
        "end_date": "2026-12-12",
    }


@pytest.fixture()
def valid_bundling_payload() -> dict[str, Any]:
    return {
        "user_ref": "USR-0634",
        "days_to_expiry": 2,
        "plan_price": 645000,
        "plan_pt_quota": 6,
        "renewal_count": 1,
        "previous_late_renewal_count": 1,
        "avg_renewal_gap_days": 9.0,
        "failed_or_expired_orders_count": 1,
        "pt_topup_count": 0,
        "pt_sessions_completed_cycle": 1,
        "pt_noshow_or_cancel_count": 7,
        "pt_noshow_or_cancel_rate": 0.6364,
        "remaining_pt_tokens": 5,
        "past_gym_daily_count": 0,
        "plan_category": "BUNDLING",
        "payment_method": "VA_BRI",
    }


def test_health_endpoint_is_public_and_matches_v2_contract(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert set(body.keys()) == {
        "status",
        "ml_model_loaded",
        "ml_model_version",
        "llm_provider",
        "llm_model",
        "llm_ready",
        "prompt_version",
    }
    assert body["status"] == "ok"
    assert body["ml_model_loaded"] is True
    assert body["ml_model_version"].endswith("-v2.2")
    assert body["llm_provider"] == "fallback"
    assert body["llm_ready"] is True
    assert body["prompt_version"] == "wa-reminder-v2.0"


def test_swagger_docs_available(client: TestClient) -> None:
    response = client.get("/docs")
    assert response.status_code == 200
    assert "Swagger UI" in response.text


def test_predict_risk_200_ok_gym_reguler(
    client: TestClient,
    valid_reguler_payload: dict[str, Any],
) -> None:
    response = client.post(
        "/predict-risk",
        json=valid_reguler_payload,
        headers={"X-API-Key": TEST_API_KEY},
    )
    assert response.status_code == 200
    body = response.json()
    assert set(body.keys()) == {
        "user_ref",
        "risk_level",
        "late_renewal_probability",
        "model_version",
        "prompt_version",
        "draft_message",
        "is_fallback",
    }
    assert body["user_ref"] == "USR-0056"
    assert body["risk_level"] in {"LOW", "MEDIUM", "HIGH"}
    assert 0.0 <= body["late_renewal_probability"] <= 1.0
    assert "{{nama}}" in body["draft_message"]
    assert "Gym Reguler" in body["draft_message"]
    assert "2026-12-12" in body["draft_message"]
    assert "belum lunas" not in body["draft_message"].lower()


def test_predict_risk_200_ok_bundling_with_remaining_pt_tokens(
    client: TestClient,
    valid_bundling_payload: dict[str, Any],
) -> None:
    response = client.post(
        "/predict-risk",
        json=valid_bundling_payload,
        headers={"X-API-Key": TEST_API_KEY},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["user_ref"] == "USR-0634"
    assert "{{nama}}" in body["draft_message"]
    assert "Bundling PT (6 Sesi)" in body["draft_message"]
    assert "5 token sesi PT" in body["draft_message"]
    assert "dalam 2 hari lagi" in body["draft_message"]


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"X-API-Key": ""},
        {"X-API-Key": "wrong-api-key"},
    ],
)
def test_predict_risk_401_unauthorized(
    client: TestClient,
    valid_reguler_payload: dict[str, Any],
    headers: dict[str, str],
) -> None:
    response = client.post(
        "/predict-risk",
        json=valid_reguler_payload,
        headers=headers,
    )
    assert response.status_code == 401


@pytest.mark.parametrize(
    "mutation",
    [
        {"days_to_expiry": 3},
        {"plan_price": 0},
        {"plan_category": "bulanan_reguler"},
        {"payment_method": "transfer"},
        {"previous_late_renewal_count": 3, "renewal_count": 1},
        {"renewal_count": 0, "previous_late_renewal_count": 0, "avg_renewal_gap_days": -1.0},
        {"plan_category": "GYM_REGULER", "plan_pt_quota": 3},
        {"plan_category": "BUNDLING", "plan_pt_quota": 0},
        {"pt_noshow_or_cancel_rate": 1.2},
        {"pt_noshow_or_cancel_count": 0, "pt_noshow_or_cancel_rate": 0.25},
    ],
)
def test_predict_risk_422_validation_errors(
    client: TestClient,
    valid_reguler_payload: dict[str, Any],
    mutation: dict[str, Any],
) -> None:
    payload = deepcopy(valid_reguler_payload)
    payload.update(mutation)
    response = client.post(
        "/predict-risk",
        json=payload,
        headers={"X-API-Key": TEST_API_KEY},
    )
    assert response.status_code == 422


def test_predict_risk_50_rows_official_v2_sample_integration(client: TestClient) -> None:
    """Integration test looping all 50 rows of v2.0 data/processed/sample_50_rows.csv."""
    df = pd.read_csv("data/processed/sample_50_rows.csv", keep_default_na=True)
    assert len(df) == 50

    risk_counts = {"LOW": 0, "MEDIUM": 0, "HIGH": 0}
    for _, row in df.iterrows():
        payload = {
            "user_ref": str(row["user_ref"]),
            "days_to_expiry": int(row["days_to_expiry"]),
            "plan_price": int(row["plan_price"]),
            "plan_pt_quota": int(row["plan_pt_quota"]),
            "renewal_count": int(row["renewal_count"]),
            "previous_late_renewal_count": int(row["previous_late_renewal_count"]),
            "avg_renewal_gap_days": float(row["avg_renewal_gap_days"]),
            "failed_or_expired_orders_count": int(row["failed_or_expired_orders_count"]),
            "pt_topup_count": int(row["pt_topup_count"]),
            "pt_sessions_completed_cycle": int(row["pt_sessions_completed_cycle"]),
            "pt_noshow_or_cancel_count": int(row["pt_noshow_or_cancel_count"]),
            "pt_noshow_or_cancel_rate": float(row["pt_noshow_or_cancel_rate"]),
            "remaining_pt_tokens": int(row["remaining_pt_tokens"]),
            "past_gym_daily_count": int(row["past_gym_daily_count"]),
            "plan_category": str(row["plan_category"]),
            "payment_method": str(row["payment_method"]),
        }
        res = client.post(
            "/predict-risk",
            json=payload,
            headers={"X-API-Key": TEST_API_KEY},
        )
        assert res.status_code == 200, f"Row {row['user_ref']} failed: {res.text}"
        body = res.json()
        assert body["risk_level"] in risk_counts
        assert 0.0 <= body["late_renewal_probability"] <= 1.0
        assert "{{nama}}" in body["draft_message"]
        risk_counts[body["risk_level"]] += 1

    assert sum(risk_counts.values()) == 50
    assert any(count > 0 for count in risk_counts.values())
