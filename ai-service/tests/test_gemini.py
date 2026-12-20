from __future__ import annotations

import time
from datetime import date
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.services.message_generator import GeminiMessageProvider, create_message_provider

TEST_API_KEY = "test-secret-api-key-gemini-v2"


class _FakeGeminiModels:
    def __init__(self, text: str = "", delay: float = 0.0, exc: Exception | None = None) -> None:
        self.text = text
        self.delay = delay
        self.exc = exc

    def generate_content(self, **kwargs: Any) -> Any:
        if self.delay > 0:
            time.sleep(self.delay)
        if self.exc is not None:
            raise self.exc
        return SimpleNamespace(text=self.text)


class _FakeGeminiClient:
    def __init__(self, text: str = "", delay: float = 0.0, exc: Exception | None = None) -> None:
        self.models = _FakeGeminiModels(text=text, delay=delay, exc=exc)


class _RateLimit429Error(RuntimeError):
    code = 429


def _sample_v2_payload() -> dict[str, Any]:
    return {
        "user_ref": "USR-0096",
        "days_to_expiry": 2,
        "plan_price": 645000,
        "plan_pt_quota": 6,
        "renewal_count": 1,
        "previous_late_renewal_count": 0,
        "avg_renewal_gap_days": -1.0,
        "failed_or_expired_orders_count": 0,
        "pt_topup_count": 1,
        "pt_sessions_completed_cycle": 4,
        "pt_noshow_or_cancel_count": 1,
        "pt_noshow_or_cancel_rate": 0.1429,
        "remaining_pt_tokens": 5,
        "past_gym_daily_count": 0,
        "plan_category": "BUNDLING",
        "payment_method": "QRIS",
        "end_date": "2026-12-10",
    }


def test_gemini_valid_output_returns_200_and_is_fallback_false() -> None:
    valid_text = (
        "Halo {{nama}}, masa aktif paket Bundling PT (6 Sesi) Aisyah Gym Anda akan berakhir "
        "dalam 2 hari lagi pada 2026-12-10. Anda masih memiliki 5 token sesi PT yang bisa dimanfaatkan. "
        "Yuk segera perpanjang paket Anda bersama admin Aisyah Gym ya!"
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        ai_service_api_key=TEST_API_KEY,
        llm_provider="fallback",
    )

    provider = GeminiMessageProvider(
        api_key="fake-test-key",
        model_name="gemini-2.5-flash",
        timeout_seconds=5.0,
        client=_FakeGeminiClient(text=valid_text),
    )
    try:
        with TestClient(app) as client:
            app.state.message_provider = provider
            app.state.llm_provider = "gemini"

            health = client.get("/health")
            assert health.status_code == 200
            h = health.json()
            assert h["llm_provider"] == "gemini"
            assert h["llm_model"] == "gemini-2.5-flash"
            assert h["llm_ready"] is True

            res = client.post(
                "/predict-risk",
                headers={"X-API-Key": TEST_API_KEY},
                json=_sample_v2_payload(),
            )
            assert res.status_code == 200
            body = res.json()
            assert body["is_fallback"] is False
            assert body["draft_message"] == valid_text
    finally:
        provider.close()


@pytest.mark.parametrize(
    "bad_output",
    [
        "Halo {{nama}}, paket Bundling PT (6 Sesi) berakhir pada 2026-12-10. Ada promo spesial hari ini!",
        "Halo {{nama}}, paket Bundling PT (6 Sesi) berakhir pada 2026-12-10. Pembayaran Anda belum lunas!",
        "Halo {{nama}}, paket Bundling PT (6 Sesi) berakhir pada 2026-12-10. Hindari denda keterlambatan!",
        "Halo Kak Sari, paket Bundling PT (6 Sesi) berakhir pada 2026-12-10. Yuk perpanjang ya.",
    ],
)
def test_gemini_guardrail_violation_triggers_auto_fallback_200_ok(bad_output: str) -> None:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        ai_service_api_key=TEST_API_KEY,
        llm_provider="fallback",
    )

    provider = GeminiMessageProvider(
        api_key="fake-test-key",
        model_name="gemini-2.5-flash",
        timeout_seconds=5.0,
        client=_FakeGeminiClient(text=bad_output),
    )
    try:
        with TestClient(app) as client:
            app.state.message_provider = provider
            app.state.llm_provider = "gemini"

            res = client.post(
                "/predict-risk",
                headers={"X-API-Key": TEST_API_KEY},
                json=_sample_v2_payload(),
            )
            assert res.status_code == 200
            body = res.json()
            assert body["is_fallback"] is True
            assert "{{nama}}" in body["draft_message"]
            assert "promo" not in body["draft_message"].lower()
            assert "belum lunas" not in body["draft_message"].lower()
            assert "denda" not in body["draft_message"].lower()
    finally:
        provider.close()


@pytest.mark.parametrize(
    "fake_client, timeout_s",
    [
        (_FakeGeminiClient(exc=_RateLimit429Error("429 Resource Exhausted")), 5.0),
        (_FakeGeminiClient(exc=ConnectionError("Network unreachable")), 5.0),
        (_FakeGeminiClient(text="Halo {{nama}}", delay=0.5), 0.05),
    ],
)
def test_gemini_rate_limit_error_or_timeout_triggers_fallback_200_ok(
    fake_client: _FakeGeminiClient,
    timeout_s: float,
) -> None:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        ai_service_api_key=TEST_API_KEY,
        llm_provider="fallback",
    )

    provider = GeminiMessageProvider(
        api_key="fake-test-key",
        model_name="gemini-2.5-flash",
        timeout_seconds=timeout_s,
        client=fake_client,
    )
    try:
        with TestClient(app) as client:
            app.state.message_provider = provider
            app.state.llm_provider = "gemini"

            res = client.post(
                "/predict-risk",
                headers={"X-API-Key": TEST_API_KEY},
                json=_sample_v2_payload(),
            )
            assert res.status_code == 200
            body = res.json()
            assert body["is_fallback"] is True
            assert "{{nama}}" in body["draft_message"]
            assert "5 token sesi PT" in body["draft_message"]
    finally:
        provider.close()


def test_gemini_empty_api_key_reports_not_ready_and_uses_fallback() -> None:
    provider = create_message_provider(
        Settings(llm_provider="gemini", gemini_api_key="", gemini_model="gemini-2.5-flash")
    )
    assert isinstance(provider, GeminiMessageProvider)
    assert provider.load() is False
    assert provider.is_ready is False
    try:
        msg, is_fallback = provider.generate(
            days_to_expiry=7,
            plan_category="GYM_REGULER",
            plan_pt_quota=0,
            remaining_pt_tokens=0,
            risk_level="LOW",
            end_date=date(2026, 12, 12),
        )
        assert is_fallback is True
        assert "{{nama}}" in msg
        assert "Gym Reguler" in msg
    finally:
        provider.close()
