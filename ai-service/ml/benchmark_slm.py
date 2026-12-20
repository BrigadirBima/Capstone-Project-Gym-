"""Benchmark 2 GGUF SLM candidates in HF Spaces CPU free-tier simulation mode.

Models compared (Q4_K_M):
1. Qwen/Qwen2.5-0.5B-Instruct-GGUF (qwen2.5-0.5b-instruct-q4_k_m.gguf)
2. Qwen/Qwen2.5-1.5B-Instruct-GGUF (qwen2.5-1.5b-instruct-q4_k_m.gguf)

Simulation settings:
- n_gpu_layers=0, n_threads=2, n_ctx=1024, max_tokens=160, temperature=0.3
- 8 representative scenarios (H-7/H-5/H-2/H-0 x LOW/MEDIUM/HIGH x lunas/sebagian/menunggak)
- Output saved to artifacts/slm_benchmark_tester.json (tester dry-run only).
"""

from __future__ import annotations

import json
import resource
import sys
import time
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from huggingface_hub import hf_hub_download
from llama_cpp import Llama

from app.services.fallback_templates import (
    format_package_type,
    format_rupiah,
    validate_message_output,
)
from app.services.message_generator import (
    FEW_SHOT_MESSAGES,
    SYSTEM_PROMPT,
    _build_user_prompt,
    _clean_generated_text,
)

MODELS_CACHE_DIR = Path("models_cache")
OUTPUT_PATH = Path("artifacts/slm_benchmark_tester.json")

CANDIDATES: list[dict[str, str]] = [
    {
        "name": "qwen2.5-0.5b-instruct-q4_k_m",
        "repo_id": "Qwen/Qwen2.5-0.5B-Instruct-GGUF",
        "filename": "qwen2.5-0.5b-instruct-q4_k_m.gguf",
    },
    {
        "name": "qwen2.5-1.5b-instruct-q4_k_m",
        "repo_id": "Qwen/Qwen2.5-1.5B-Instruct-GGUF",
        "filename": "qwen2.5-1.5b-instruct-q4_k_m.gguf",
    },
]

SCENARIOS: list[dict[str, Any]] = [
    {
        "id": "S1_H7_LOW_lunas",
        "offset_code": "H-7",
        "end_date": date(2026, 12, 12),
        "days_to_expiry": 7,
        "payment_status": "lunas",
        "outstanding_balance": 0.0,
        "package_type": "bulanan_reguler",
        "risk_level": "LOW",
    },
    {
        "id": "S2_H7_MEDIUM_sebagian",
        "offset_code": "H-7",
        "end_date": date(2026, 12, 12),
        "days_to_expiry": 7,
        "payment_status": "sebagian",
        "outstanding_balance": 50000.0,
        "package_type": "bulanan_pelajar",
        "risk_level": "MEDIUM",
    },
    {
        "id": "S3_H5_LOW_lunas",
        "offset_code": "H-5",
        "end_date": date(2026, 12, 10),
        "days_to_expiry": 5,
        "payment_status": "lunas",
        "outstanding_balance": 0.0,
        "package_type": "triwulan",
        "risk_level": "LOW",
    },
    {
        "id": "S4_H5_MEDIUM_sebagian",
        "offset_code": "H-5",
        "end_date": date(2026, 12, 10),
        "days_to_expiry": 5,
        "payment_status": "sebagian",
        "outstanding_balance": 75000.0,
        "package_type": "bulanan_reguler",
        "risk_level": "MEDIUM",
    },
    {
        "id": "S5_H5_HIGH_menunggak",
        "offset_code": "H-5",
        "end_date": date(2026, 12, 10),
        "days_to_expiry": 5,
        "payment_status": "menunggak",
        "outstanding_balance": 100000.0,
        "package_type": "bulanan_reguler",
        "risk_level": "HIGH",
    },
    {
        "id": "S6_H2_MEDIUM_lunas",
        "offset_code": "H-2",
        "end_date": date(2026, 12, 7),
        "days_to_expiry": 2,
        "payment_status": "lunas",
        "outstanding_balance": 0.0,
        "package_type": "bulanan_pelajar",
        "risk_level": "MEDIUM",
    },
    {
        "id": "S7_H2_HIGH_menunggak",
        "offset_code": "H-2",
        "end_date": date(2026, 12, 7),
        "days_to_expiry": 2,
        "payment_status": "menunggak",
        "outstanding_balance": 50000.0,
        "package_type": "bulanan_reguler",
        "risk_level": "HIGH",
    },
    {
        "id": "S8_H0_HIGH_sebagian",
        "offset_code": "H-0",
        "end_date": date(2026, 12, 5),
        "days_to_expiry": 0,
        "payment_status": "sebagian",
        "outstanding_balance": 150000.0,
        "package_type": "triwulan",
        "risk_level": "HIGH",
    },
]


def _ensure_model(repo_id: str, filename: str) -> Path:
    MODELS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    target = MODELS_CACHE_DIR / filename
    if target.is_file():
        return target
    # Reuse already-downloaded file in models/ if present
    alt = Path("models") / filename
    if alt.is_file():
        target.symlink_to(alt.resolve())
        return target
    downloaded = hf_hub_download(
        repo_id=repo_id,
        filename=filename,
        local_dir=str(MODELS_CACHE_DIR),
    )
    return Path(downloaded)


def benchmark_model(candidate: dict[str, str]) -> dict[str, Any]:
    model_path = _ensure_model(candidate["repo_id"], candidate["filename"])
    print(f"\n=== Benchmarking {candidate['name']} ({model_path}) ===")

    t_load0 = time.perf_counter()
    llm = Llama(
        model_path=str(model_path),
        n_gpu_layers=0,
        n_threads=2,
        n_ctx=1024,
        verbose=False,
    )
    load_time_s = round(time.perf_counter() - t_load0, 3)
    print(f"Load time: {load_time_s:.3f}s")

    latencies: list[float] = []
    passed_count = 0
    scenario_results: list[dict[str, Any]] = []

    for sc in SCENARIOS:
        end_date_str = sc["end_date"].isoformat()
        messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            *FEW_SHOT_MESSAGES,
            {
                "role": "user",
                "content": _build_user_prompt(
                    offset_code=sc["offset_code"],
                    end_date_str=end_date_str,
                    days_to_expiry=sc["days_to_expiry"],
                    payment_status=sc["payment_status"],
                    outstanding_balance=sc["outstanding_balance"],
                    package_type=sc["package_type"],
                    risk_level=sc["risk_level"],
                ),
            },
        ]

        t0 = time.perf_counter()
        resp = llm.create_chat_completion(
            messages=messages,
            max_tokens=160,
            temperature=0.3,
            top_p=0.9,
            repeat_penalty=1.1,
        )
        latency_s = round(time.perf_counter() - t0, 3)
        raw_text = str(resp["choices"][0]["message"]["content"] or "")
        draft = _clean_generated_text(raw_text)

        is_valid, reasons = validate_message_output(
            draft,
            {
                "end_date": end_date_str,
                "payment_status": sc["payment_status"],
                "outstanding_balance": sc["outstanding_balance"],
            },
        )
        if is_valid:
            passed_count += 1
        latencies.append(latency_s)

        print(
            f"  [{sc['id']}] {latency_s:.2f}s | pass={is_valid} | len={len(draft)} "
            f"| reasons={reasons}"
        )
        scenario_results.append(
            {
                "scenario_id": sc["id"],
                "offset_code": sc["offset_code"],
                "risk_level": sc["risk_level"],
                "payment_status": sc["payment_status"],
                "outstanding_balance": sc["outstanding_balance"],
                "package_type": format_package_type(sc["package_type"]),
                "end_date": end_date_str,
                "latency_seconds": latency_s,
                "char_length": len(draft),
                "guardrail_passed": is_valid,
                "guardrail_violations": reasons,
                "draft_message": draft,
            }
        )

    del llm

    avg_latency = round(sum(latencies) / len(latencies), 3)
    max_latency = round(max(latencies), 3)
    pass_rate = round(passed_count / len(SCENARIOS), 4)
    print(
        f"Summary [{candidate['name']}]: load={load_time_s}s | avg={avg_latency}s | "
        f"max={max_latency}s | guardrail_pass={passed_count}/{len(SCENARIOS)} ({pass_rate*100:.1f}%)"
    )

    return {
        "model_name": candidate["name"],
        "repo_id": candidate["repo_id"],
        "filename": candidate["filename"],
        "load_time_seconds": load_time_s,
        "avg_latency_seconds": avg_latency,
        "max_latency_seconds": max_latency,
        "guardrail_passed": passed_count,
        "total_scenarios": len(SCENARIOS),
        "guardrail_pass_rate": pass_rate,
        "scenarios": scenario_results,
    }


def main() -> None:
    results = [benchmark_model(c) for c in CANDIDATES]
    peak_rss_mb = round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024.0, 1)

    report: dict[str, Any] = {
        "benchmark_mode": "tester_dry_run_cpu_simulation",
        "benchmarked_at_utc": datetime.now(timezone.utc).isoformat(),
        "simulation_config": {
            "n_gpu_layers": 0,
            "n_threads": 2,
            "n_ctx": 1024,
            "max_tokens": 160,
            "temperature": 0.3,
        },
        "peak_process_rss_mb": peak_rss_mb,
        "models": results,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nSaved benchmark report -> {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
