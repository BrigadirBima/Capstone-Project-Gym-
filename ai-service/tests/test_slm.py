from __future__ import annotations

import time
from datetime import date
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.services.message_generator import (
    FallbackMessageProvider,
    SLMMessageGenerator,
    create_message_provider,
)

TEST_API_KEY = "test-secret-api-key-slm-v2"


class _FakeLLM:
    def __init__(self, response_text: str = "", delay: float = 0.0, raise_exc: Exception | None = None) -> None:
        self.response_text = response_text
        self.delay = delay
        self.raise_exc = raise_exc

    def create_chat_completion(self, **kwargs: Any) -> dict[str, Any]:
        if self.delay > 0:
            time.sleep(self.delay)
        if self.raise_exc is not None:
            raise self.raise_exc
        return {"choices": [{"message": {"content": self.response_text}}]}


def test_slm_returns_valid_v2_output_without_fallback() -> None:
    valid_text = (
        "Halo {{nama}}, masa aktif paket Bundling PT (6 Sesi) Aisyah Gym Anda akan berakhir "
        "dalam 2 hari lagi pada 2026-12-10. Anda masih memiliki 3 token sesi PT yang dapat dimanfaatkan. "
        "Mohon segera perpanjang paket Anda hari ini ya."
    )
    gen = SLMMessageGenerator(
        model_path="models_cache/nonexistent.gguf",
        llm_client=_FakeLLM(response_text=valid_text),
        timeout_seconds=5.0,
    )
    try:
        msg, is_fallback = gen.generate(
            days_to_expiry=2,
            plan_category="BUNDLING",
            plan_pt_quota=6,
            remaining_pt_tokens=3,
            risk_level="HIGH",
            end_date=date(2026, 12, 10),
        )
        assert is_fallback is False
        assert msg == valid_text
    finally:
        gen.close()


@pytest.mark.parametrize(
    "bad_output",
    [
        "Halo {{nama}}, paket Gym Reguler berakhir dalam 5 hari lagi. Ada promo menarik!",
        "Halo {{nama}}, paket Gym Reguler berakhir dalam 5 hari lagi. Jika telat kena denda!",
        "Halo {{nama}}, paket Gym Reguler berakhir dalam 5 hari lagi. Tagihan Anda belum lunas.",
        "Halo Kak Budi, paket Gym Reguler berakhir dalam 5 hari lagi. Yuk perpanjang ya.",
    ],
)
def test_slm_hallucination_or_missing_nama_triggers_automatic_fallback(bad_output: str) -> None:
    gen = SLMMessageGenerator(
        model_path="models_cache/nonexistent.gguf",
        llm_client=_FakeLLM(response_text=bad_output),
        timeout_seconds=5.0,
    )
    try:
        msg, is_fallback = gen.generate(
            days_to_expiry=5,
            plan_category="GYM_REGULER",
            plan_pt_quota=0,
            remaining_pt_tokens=0,
            risk_level="MEDIUM",
            end_date=None,
        )
        assert is_fallback is True
        assert "{{nama}}" in msg
        for forbidden in ("promo", "denda", "belum lunas"):
            assert forbidden not in msg.lower()
    finally:
        gen.close()


def test_slm_timeout_triggers_automatic_fallback_via_api_200_ok() -> None:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        ai_service_api_key=TEST_API_KEY,
        llm_provider="fallback",
    )

    slow_slm = SLMMessageGenerator(
        model_path="models_cache/nonexistent.gguf",
        llm_client=_FakeLLM(response_text="Halo {{nama}}", delay=0.5),
        timeout_seconds=0.05,
    )
    try:
        with TestClient(app) as client:
            app.state.message_provider = slow_slm
            app.state.llm_provider = "slm"

            res = client.post(
                "/predict-risk",
                headers={"X-API-Key": TEST_API_KEY},
                json={
                    "user_ref": "USR-0056",
                    "days_to_expiry": 2,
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
                },
            )
            assert res.status_code == 200
            body = res.json()
            assert body["is_fallback"] is True
            assert "{{nama}}" in body["draft_message"]
    finally:
        slow_slm.close()


def test_fallback_provider_factory() -> None:
    provider = create_message_provider(Settings(llm_provider="fallback"))
    assert isinstance(provider, FallbackMessageProvider)
    assert provider.is_ready is True
