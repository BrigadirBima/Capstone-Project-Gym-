from datetime import date

import pytest

from app.schemas import DaysToExpiry, PlanCategory, RiskLevel
from app.services.fallback_templates import (
    MAX_MESSAGE_LENGTH,
    format_plan_name,
    generate_fallback_message,
    validate_message_output,
)

DAYS_OPTIONS: tuple[DaysToExpiry, ...] = (7, 5, 2, 0)
RISK_LEVELS: tuple[RiskLevel, ...] = ("LOW", "MEDIUM", "HIGH")
PLAN_CASES: tuple[tuple[PlanCategory, int, int], ...] = (
    ("GYM_REGULER", 0, 0),
    ("GYM_REGULER", 0, 2),
    ("BUNDLING", 6, 0),
    ("BUNDLING", 6, 4),
)


@pytest.mark.parametrize(
    ("category", "quota", "expected"),
    [
        ("GYM_REGULER", 0, "Gym Reguler"),
        ("BUNDLING", 3, "Bundling PT (3 Sesi)"),
        ("BUNDLING", 6, "Bundling PT (6 Sesi)"),
        ("BUNDLING", 12, "Bundling PT (12 Sesi)"),
    ],
)
def test_format_plan_name(category: PlanCategory, quota: int, expected: str) -> None:
    assert format_plan_name(category, quota) == expected


@pytest.mark.parametrize("days_to_expiry", DAYS_OPTIONS)
@pytest.mark.parametrize("risk_level", RISK_LEVELS)
@pytest.mark.parametrize(("plan_category", "plan_pt_quota", "remaining_pt_tokens"), PLAN_CASES)
@pytest.mark.parametrize("end_date", [date(2026, 12, 10), None])
def test_all_v2_matrix_combinations_valid_and_zero_pii(
    days_to_expiry: DaysToExpiry,
    risk_level: RiskLevel,
    plan_category: PlanCategory,
    plan_pt_quota: int,
    remaining_pt_tokens: int,
    end_date: date | None,
) -> None:
    message = generate_fallback_message(
        days_to_expiry=days_to_expiry,
        plan_category=plan_category,
        plan_pt_quota=plan_pt_quota,
        remaining_pt_tokens=remaining_pt_tokens,
        risk_level=risk_level,
        end_date=end_date,
    )

    is_valid, reasons = validate_message_output(message, {"end_date": end_date})
    assert is_valid, f"Validation failed: {reasons}"
    assert "{{nama}}" in message
    assert format_plan_name(plan_category, plan_pt_quota) in message
    assert len(message) <= MAX_MESSAGE_LENGTH

    # Prepaid v2.0: NEVER mention unpaid debt/tagihan
    lower = message.lower()
    for forbidden in ("belum lunas", "tunggakan", "menunggak", "sisa tagihan", "cicilan"):
        assert forbidden not in lower

    if end_date is not None:
        assert end_date.isoformat() in message

    if remaining_pt_tokens > 0:
        assert f"{remaining_pt_tokens} token sesi PT" in message
    else:
        assert "token sesi PT" not in message


def test_tone_differentiation_across_risk_levels() -> None:
    common = dict(
        days_to_expiry=5,
        plan_category="GYM_REGULER",
        plan_pt_quota=0,
        remaining_pt_tokens=0,
        end_date=date(2026, 12, 10),
    )
    msg_low = generate_fallback_message(risk_level="LOW", **common)
    msg_med = generate_fallback_message(risk_level="MEDIUM", **common)
    msg_high = generate_fallback_message(risk_level="HIGH", **common)

    assert msg_low != msg_med
    assert msg_med != msg_high
    assert "tidak terputus" in msg_high.lower()


@pytest.mark.parametrize(
    ("forbidden_snippet", "expected_reason"),
    [
        ("Dapatkan diskon 20% hari ini!", "forbidden_content:diskon"),
        ("Ada promo spesial akhir bulan!", "forbidden_content:promo"),
        ("Jika telat akan dikenakan denda!", "forbidden_content:denda"),
        ("Hindari sanksi keterlambatan sekarang!", "forbidden_content:sanksi"),
        ("Tersedia cashback menarik!", "forbidden_content:cashback"),
        ("Pembayaran Anda belum lunas harap segera bayar.", "forbidden_content:belum_lunas"),
        ("Terdapat tunggakan di akun Anda.", "forbidden_content:tunggakan"),
        ("Status akun Anda sedang menunggak.", "forbidden_content:menunggak"),
        ("Mohon lunasi sisa tagihan Anda segera.", "forbidden_content:sisa_tagihan"),
        ("Klik https://aisyahgym.example.com untuk perpanjang.", "forbidden_content:url"),
        ("Transfer ke rekening BCA 1234567890.", "forbidden_content:rekening"),
    ],
)
def test_validate_message_output_rejects_hallucinations_and_false_debt(
    forbidden_snippet: str,
    expected_reason: str,
) -> None:
    text = f"Halo {{{{nama}}}}, masa aktif paket Gym Reguler berakhir pada 2026-12-10. {forbidden_snippet}"
    is_valid, reasons = validate_message_output(text, {"end_date": "2026-12-10"})
    assert not is_valid
    assert expected_reason in reasons


def test_validate_message_output_rejects_missing_nama_and_truncation() -> None:
    no_nama = "Halo Kak Budi, paket Gym Reguler berakhir dalam 5 hari lagi. Yuk perpanjang ya."
    ok, reasons = validate_message_output(no_nama, {"end_date": None})
    assert not ok
    assert "missing_nama_placeholder" in reasons

    truncated = "Halo {{nama}}, paket Gym Reguler berakhir dalam 2 hari lagi. Silakan hub"
    ok2, reasons2 = validate_message_output(truncated, {"end_date": None})
    assert not ok2
    assert "truncated_sentence" in reasons2
