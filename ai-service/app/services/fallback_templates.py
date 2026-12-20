"""Deterministic WhatsApp fallback templates & anti-hallucination guardrails (Kontrak v2.0).

Kontrak v2.0 rules (all memberships are prepaid upfront — ZERO unpaid debt wording):
- Plan name: "Gym Reguler" (GYM_REGULER) or "Bundling PT ({plan_pt_quota} Sesi)" (BUNDLING).
- Expiry timing: mentions days_to_expiry ("7/5/2 hari lagi" or "hari ini" for 0) and optional end_date.
- PT token reminder: if remaining_pt_tokens > 0, politely reminds member of remaining PT tokens.
- Tone: LOW = friendly/light; MEDIUM = polite persuasive; HIGH = warm yet firm priority reminder.
- Guardrails: mandatory {{nama}}, < 500 chars, clean ending, blocks promo/diskon/denda/sanksi/cashback,
  AND strictly blocks false debt claims (belum lunas, tunggakan, menunggak, sisa tagihan).
"""

from __future__ import annotations

import re
from datetime import date
from typing import Any, Mapping

from app.schemas import DaysToExpiry, PlanCategory, RiskLevel

MAX_MESSAGE_LENGTH = 500
MIN_MESSAGE_LENGTH = 20

FORBIDDEN_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("diskon", re.compile(r"\bdiskon\b", re.IGNORECASE)),
    ("promo", re.compile(r"\bpromo(?:si)?\b", re.IGNORECASE)),
    ("denda", re.compile(r"\bdenda\b", re.IGNORECASE)),
    ("sanksi", re.compile(r"\bsanksi\b", re.IGNORECASE)),
    ("cashback", re.compile(r"\bcashback\b", re.IGNORECASE)),
    ("url", re.compile(r"(?:https?://|www\.)", re.IGNORECASE)),
    ("rekening", re.compile(r"\b(?:rekening|no\.?\s*rek|norek)\b", re.IGNORECASE)),
    # Strictly forbidden debt/unpaid claims in prepaid Kontrak v2.0
    ("belum_lunas", re.compile(r"\bbelum\s+(?:lunas|dilunasi|dibayar)\b", re.IGNORECASE)),
    ("tunggakan", re.compile(r"\btunggakan\b", re.IGNORECASE)),
    ("menunggak", re.compile(r"\bmenunggak\b", re.IGNORECASE)),
    ("sisa_tagihan", re.compile(r"\bsisa\s+tagihan\b", re.IGNORECASE)),
)


def format_plan_name(plan_category: PlanCategory | str, plan_pt_quota: int = 0) -> str:
    """Format v2.0 plan_category into polite Indonesian display label."""
    cat = str(plan_category).strip().upper()
    if cat == "BUNDLING":
        return f"Bundling PT ({int(plan_pt_quota)} Sesi)" if plan_pt_quota > 0 else "Bundling PT"
    return "Gym Reguler"


def generate_fallback_message(
    *,
    days_to_expiry: DaysToExpiry,
    plan_category: PlanCategory,
    plan_pt_quota: int,
    remaining_pt_tokens: int,
    risk_level: RiskLevel,
    end_date: date | str | None = None,
) -> str:
    """Generate a deterministic, polite Indonesian WhatsApp reminder message (Kontrak v2.0)."""
    plan_label = format_plan_name(plan_category, plan_pt_quota)
    end_date_str = (
        end_date.isoformat() if isinstance(end_date, date) else (str(end_date) if end_date else None)
    )

    # Opening tailored to days_to_expiry and optional end_date
    if days_to_expiry == 0:
        time_clause = f"berakhir hari ini ({end_date_str})" if end_date_str else "berakhir hari ini"
        opening = f"Halo {{{{nama}}}}, masa aktif paket {plan_label} Aisyah Gym Anda {time_clause}."
    elif days_to_expiry == 2:
        time_clause = (
            f"akan berakhir dalam 2 hari lagi pada {end_date_str}"
            if end_date_str
            else "akan berakhir dalam 2 hari lagi"
        )
        opening = f"Halo {{{{nama}}}}, masa aktif paket {plan_label} Aisyah Gym Anda {time_clause}."
    elif days_to_expiry == 5:
        time_clause = (
            f"akan berakhir pada {end_date_str} (5 hari lagi)"
            if end_date_str
            else "akan berakhir dalam 5 hari lagi"
        )
        opening = (
            f"Halo {{{{nama}}}}, sekadar mengingatkan bahwa masa aktif paket "
            f"{plan_label} Aisyah Gym Anda {time_clause}."
        )
    else:  # 7 days
        time_clause = (
            f"akan berakhir pada {end_date_str} (7 hari lagi)"
            if end_date_str
            else "akan berakhir dalam 7 hari lagi"
        )
        opening = (
            f"Halo {{{{nama}}}}, kami ingin mengingatkan lebih awal bahwa masa aktif "
            f"paket {plan_label} Aisyah Gym Anda {time_clause}."
        )

    # Optional PT token reminder when remaining_pt_tokens > 0
    pt_sentence = ""
    if remaining_pt_tokens > 0:
        pt_sentence = (
            f" Anda juga masih memiliki {int(remaining_pt_tokens)} token sesi PT "
            f"yang dapat dimanfaatkan untuk latihan."
        )

    # Closing CTA tailored to risk_level
    if risk_level == "LOW":
        closing = (
            " Terima kasih telah rutin berlatih bersama kami, silakan hubungi admin Aisyah Gym "
            "kapan saja jika ingin memperpanjang masa aktif lebih awal ya."
        )
    elif risk_level == "MEDIUM":
        closing = (
            " Agar rutinitas latihan Anda tetap lancar tanpa terhenti, yuk segera lakukan "
            "perpanjangan paket atau hubungi admin Aisyah Gym ya."
        )
    else:  # HIGH
        closing = (
            " Mohon segera lakukan perpanjangan sebelum masa aktif berakhir agar jadwal "
            "latihan Anda tidak terputus, atau hubungi admin Aisyah Gym hari ini ya."
        )

    return f"{opening}{pt_sentence}{closing}"


def _extract_field(payload: Any, field: str, default: Any = None) -> Any:
    if isinstance(payload, Mapping):
        return payload.get(field, default)
    return getattr(payload, field, default)


def validate_message_output(text: str, payload: Any) -> tuple[bool, list[str]]:
    """Validate generated WhatsApp draft message against Kontrak v2.0 guardrails."""
    reasons: list[str] = []

    if not isinstance(text, str) or not text.strip():
        return False, ["empty_message"]

    stripped = text.strip()

    if len(stripped) < MIN_MESSAGE_LENGTH:
        reasons.append("message_too_short")
    if len(stripped) > MAX_MESSAGE_LENGTH:
        reasons.append("message_too_long")

    # Clean sentence ending (avoids false positives on valid Indonesian closings)
    last_char = stripped[-1]
    ends_cleanly = (
        last_char in {".", "!", "?"}
        or ord(last_char) > 0x2000
        or re.search(r"\b(?:ya|kak|terima kasih|lancar|nyaman)$", stripped, re.IGNORECASE) is not None
    )
    if not ends_cleanly:
        reasons.append("truncated_sentence")

    if "{{nama}}" not in stripped:
        reasons.append("missing_nama_placeholder")

    end_date_val = _extract_field(payload, "end_date")
    if end_date_val is not None:
        end_date_str = (
            end_date_val.isoformat() if isinstance(end_date_val, date) else str(end_date_val)
        )
        if end_date_str and end_date_str not in stripped:
            reasons.append("missing_end_date")

    for rule_name, pattern in FORBIDDEN_PATTERNS:
        if pattern.search(stripped):
            reasons.append(f"forbidden_content:{rule_name}")

    return len(reasons) == 0, reasons
