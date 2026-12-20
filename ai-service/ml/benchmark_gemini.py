"""Live 8-scenario benchmark for Google AI Studio (GeminiMessageProvider) on Kontrak v2.0.

Reads GEMINI_API_KEY and AI_SERVICE_API_KEY from local `.env` via Pydantic Settings
(NEVER prints or logs any secret) and saves results to artifacts/gemini_benchmark_report.md.
"""

from __future__ import annotations

import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.services.fallback_templates import validate_message_output

OUTPUT_REPORT = Path("artifacts/gemini_benchmark_report.md")

SCENARIOS: list[dict[str, Any]] = [
    {
        "id": "G1_H7_REGULER_LOW_with_date",
        "payload": {
            "user_ref": "USR-0102",
            "days_to_expiry": 7,
            "plan_price": 150000,
            "plan_pt_quota": 0,
            "renewal_count": 3,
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
        },
    },
    {
        "id": "G2_H7_BUNDLING_LOW_pt_tokens_nodate",
        "payload": {
            "user_ref": "USR-0148",
            "days_to_expiry": 7,
            "plan_price": 645000,
            "plan_pt_quota": 6,
            "renewal_count": 5,
            "previous_late_renewal_count": 0,
            "avg_renewal_gap_days": -1.5,
            "failed_or_expired_orders_count": 0,
            "pt_topup_count": 1,
            "pt_sessions_completed_cycle": 4,
            "pt_noshow_or_cancel_count": 0,
            "pt_noshow_or_cancel_rate": 0.0,
            "remaining_pt_tokens": 3,
            "past_gym_daily_count": 0,
            "plan_category": "BUNDLING",
            "payment_method": "VA_BCA",
            "end_date": None,
        },
    },
    {
        "id": "G3_H5_REGULER_MEDIUM_nodate",
        "payload": {
            "user_ref": "USR-0526",
            "days_to_expiry": 5,
            "plan_price": 150000,
            "plan_pt_quota": 0,
            "renewal_count": 2,
            "previous_late_renewal_count": 1,
            "avg_renewal_gap_days": 1.0,
            "failed_or_expired_orders_count": 1,
            "pt_topup_count": 0,
            "pt_sessions_completed_cycle": 0,
            "pt_noshow_or_cancel_count": 0,
            "pt_noshow_or_cancel_rate": 0.0,
            "remaining_pt_tokens": 0,
            "past_gym_daily_count": 0,
            "plan_category": "GYM_REGULER",
            "payment_method": "VA_BRI",
            "end_date": None,
        },
    },
    {
        "id": "G4_H5_BUNDLING_MEDIUM_pt_tokens_date",
        "payload": {
            "user_ref": "USR-0096",
            "days_to_expiry": 5,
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
            "payment_method": "EWALLET_GOPAY",
            "end_date": "2026-12-10",
        },
    },
    {
        "id": "G5_H2_REGULER_HIGH_date",
        "payload": {
            "user_ref": "USR-0571",
            "days_to_expiry": 2,
            "plan_price": 150000,
            "plan_pt_quota": 0,
            "renewal_count": 2,
            "previous_late_renewal_count": 2,
            "avg_renewal_gap_days": 6.0,
            "failed_or_expired_orders_count": 3,
            "pt_topup_count": 0,
            "pt_sessions_completed_cycle": 0,
            "pt_noshow_or_cancel_count": 0,
            "pt_noshow_or_cancel_rate": 0.0,
            "remaining_pt_tokens": 0,
            "past_gym_daily_count": 1,
            "plan_category": "GYM_REGULER",
            "payment_method": "EWALLET_OVO",
            "end_date": "2026-12-07",
        },
    },
    {
        "id": "G6_H2_BUNDLING_HIGH_pt_tokens_date",
        "payload": {
            "user_ref": "USR-0634",
            "days_to_expiry": 2,
            "plan_price": 645000,
            "plan_pt_quota": 6,
            "renewal_count": 2,
            "previous_late_renewal_count": 2,
            "avg_renewal_gap_days": 9.0,
            "failed_or_expired_orders_count": 2,
            "pt_topup_count": 0,
            "pt_sessions_completed_cycle": 1,
            "pt_noshow_or_cancel_count": 7,
            "pt_noshow_or_cancel_rate": 0.6364,
            "remaining_pt_tokens": 5,
            "past_gym_daily_count": 0,
            "plan_category": "BUNDLING",
            "payment_method": "VA_BRI",
            "end_date": "2026-12-07",
        },
    },
    {
        "id": "G7_H0_REGULER_pt_topup_nodate",
        "payload": {
            "user_ref": "USR-0368",
            "days_to_expiry": 0,
            "plan_price": 150000,
            "plan_pt_quota": 0,
            "renewal_count": 1,
            "previous_late_renewal_count": 1,
            "avg_renewal_gap_days": 5.0,
            "failed_or_expired_orders_count": 2,
            "pt_topup_count": 1,
            "pt_sessions_completed_cycle": 0,
            "pt_noshow_or_cancel_count": 1,
            "pt_noshow_or_cancel_rate": 0.1667,
            "remaining_pt_tokens": 2,
            "past_gym_daily_count": 0,
            "plan_category": "GYM_REGULER",
            "payment_method": "EWALLET_GOPAY",
            "end_date": None,
        },
    },
    {
        "id": "G8_H0_BUNDLING_0_tokens_date",
        "payload": {
            "user_ref": "USR-0360",
            "days_to_expiry": 0,
            "plan_price": 1100000,
            "plan_pt_quota": 12,
            "renewal_count": 2,
            "previous_late_renewal_count": 2,
            "avg_renewal_gap_days": 5.5,
            "failed_or_expired_orders_count": 4,
            "pt_topup_count": 0,
            "pt_sessions_completed_cycle": 12,
            "pt_noshow_or_cancel_count": 2,
            "pt_noshow_or_cancel_rate": 0.1429,
            "remaining_pt_tokens": 0,
            "past_gym_daily_count": 0,
            "plan_category": "BUNDLING",
            "payment_method": "VA_MANDIRI",
            "end_date": "2026-12-05",
        },
    },
]


def main() -> None:
    env_settings = Settings()
    if not env_settings.gemini_api_key.strip():
        print("ERROR: GEMINI_API_KEY is empty in .env", file=sys.stderr)
        sys.exit(1)

    api_key = env_settings.ai_service_api_key.strip() or "benchmark-internal-key"
    bench_settings = Settings(
        ai_service_api_key=api_key,
        ml_model_path="artifacts/model.joblib",
        ml_metrics_path="artifacts/metrics_final.json",
        llm_provider="gemini",
        gemini_api_key=env_settings.gemini_api_key,
        gemini_model=env_settings.gemini_model,
        llm_timeout_seconds=env_settings.llm_timeout_seconds,
        prompt_version="wa-reminder-v2.0",
    )

    app = create_app()
    app.dependency_overrides[get_settings] = lambda: bench_settings

    rows: list[dict[str, Any]] = []
    latencies: list[float] = []

    with TestClient(app) as client:
        h = client.get("/health").json()
        print("Health:", h)

        for sc in SCENARIOS:
            sc_id = sc["id"]
            payload = sc["payload"]
            t0 = time.perf_counter()
            res = client.post(
                "/predict-risk",
                headers={"X-API-Key": api_key},
                json=payload,
            )
            dt = round(time.perf_counter() - t0, 3)
            assert res.status_code == 200, f"{sc_id} HTTP {res.status_code}: {res.text}"
            body = res.json()
            is_valid, reasons = validate_message_output(
                body["draft_message"], {"end_date": payload.get("end_date")}
            )
            latencies.append(dt)
            rows.append(
                {
                    "id": sc_id,
                    "plan_category": payload["plan_category"],
                    "days_to_expiry": payload["days_to_expiry"],
                    "remaining_pt_tokens": payload["remaining_pt_tokens"],
                    "end_date": payload.get("end_date"),
                    "risk_level": body["risk_level"],
                    "probability": body["late_renewal_probability"],
                    "is_fallback": body["is_fallback"],
                    "guardrail_ok": is_valid,
                    "guardrail_reasons": reasons,
                    "latency_s": dt,
                    "char_len": len(body["draft_message"]),
                    "draft_message": body["draft_message"],
                }
            )
            print(
                f"[{sc_id}] {dt:.2f}s | risk={body['risk_level']} ({body['late_renewal_probability']}) "
                f"| fallback={body['is_fallback']} | len={len(body['draft_message'])}"
            )
            print(f"  -> {body['draft_message']}")

    passed = sum(1 for r in rows if not r["is_fallback"])
    avg_lat = round(sum(latencies) / len(latencies), 3)
    min_lat = round(min(latencies), 3)
    max_lat = round(max(latencies), 3)

    print(
        f"\n=== SUMMARY ({bench_settings.gemini_model}) ===\n"
        f"Gemini Pass (is_fallback=False): {passed}/{len(rows)} ({passed/len(rows)*100:.1f}%)\n"
        f"Latency: avg={avg_lat:.2f}s | min={min_lat:.2f}s | max={max_lat:.2f}s"
    )

    # Write markdown report
    md_lines = [
        "# Live Benchmark Report — Google AI Studio (`GeminiMessageProvider`, Kontrak v2.0)",
        "",
        f"- **Model:** `{bench_settings.gemini_model}` (`LLM_PROVIDER=gemini` via `google-genai`)",
        f"- **Prompt Version:** `{bench_settings.prompt_version}`",
        f"- **Tested At (UTC):** `{datetime.now(timezone.utc).isoformat()}`",
        f"- **Total Skenario:** `{len(rows)}`",
        f"- **Guardrail Pass Rate (`is_fallback=False`):** **{passed}/{len(rows)} ({passed/len(rows)*100:.1f}%)**",
        f"- **Latensi End-to-End (ML + Gemini):** Rata-rata **{avg_lat:.2f} dtk** | Min **{min_lat:.2f} dtk** | Max **{max_lat:.2f} dtk**",
        "",
        "## 1. Perbandingan Ringkas vs Local CPU SLM (`Qwen2.5-1.5B-Instruct`, 2-Thread)",
        "",
        "| Provider & Model | Avg Latency | Min / Max Latency | Guardrail Pass Rate | Kebutuhan RAM Container |",
        "| :--- | :---: | :---: | :---: | :---: |",
        f"| **Google AI Studio (`{bench_settings.gemini_model}`)** | **{avg_lat:.2f} dtk** | {min_lat:.2f} / {max_lat:.2f} dtk | **{passed}/{len(rows)} ({passed/len(rows)*100:.1f}%)** | Sangat rendah (~250 MB) |",
        "| Local CPU SLM (`Qwen2.5-1.5B-Instruct Q4_K_M`, 2-thread) | 4.26 dtk | 3.01 / 7.01 dtk | 8/8 (100.0%) | Tinggi (~1.9 GB + 1.1 GB disk) |",
        "",
        "## 2. Detail Hasil 8 Skenario Representatif v2.0",
        "",
        "| Skenario | Paket | H-X | Token PT | `end_date` | Risk (Prob) | Latensi | Fallback | Karakter |",
        "| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
    ]
    for r in rows:
        md_lines.append(
            f"| `{r['id']}` | `{r['plan_category']}` | H-{r['days_to_expiry']} | {r['remaining_pt_tokens']} | "
            f"{r['end_date'] or '-'} | **{r['risk_level']}** ({r['probability']}) | {r['latency_s']:.2f} dtk | "
            f"`{r['is_fallback']}` | {r['char_len']} |"
        )

    md_lines.extend(["", "## 3. Sampel Output Draf Pesan WhatsApp", ""])
    for r in rows:
        md_lines.extend(
            [
                f"### `{r['id']}` (`{r['risk_level']}`, `is_fallback={r['is_fallback']}`, `{r['latency_s']:.2f}s`)",
                f"> {r['draft_message']}",
                "",
            ]
        )

    OUTPUT_REPORT.write_text("\n".join(md_lines), encoding="utf-8")
    print(f"Saved report -> {OUTPUT_REPORT}")


if __name__ == "__main__":
    main()
