"""Dataset schema & split integrity validator for Aisyah Gym ML Kontrak Data v2.0 (17 columns).

Usage:
    python ml/validate_data.py --data-path data/processed/model_ready.csv
    python ml/validate_data.py --splits-dir data/splits
    python ml/validate_data.py --all
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import pandas as pd

EXPECTED_COLUMNS: list[str] = [
    "user_ref",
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
    "plan_category",
    "payment_method",
    "renewed_after_expiry",
]

ALLOWED_DAYS_TO_EXPIRY: set[int] = {7, 5, 2, 0}
ALLOWED_PLAN_CATEGORIES: set[str] = {"GYM_REGULER", "BUNDLING"}
ALLOWED_PAYMENT_METHODS: set[str] = {
    "QRIS",
    "VA_BCA",
    "VA_BRI",
    "VA_MANDIRI",
    "EWALLET_GOPAY",
    "EWALLET_OVO",
}
MASTER_PLAN_PRICES: set[int] = {150000, 400000, 645000, 895000, 1100000}


def validate_dataset(csv_path: str | Path) -> dict[str, Any]:
    """Validate a single CSV against the 17-column Kontrak Data v2.0 rules."""
    path = Path(csv_path)
    if not path.is_file():
        raise FileNotFoundError(f"Dataset not found: {path}")

    df = pd.read_csv(path, keep_default_na=True)
    errors: list[str] = []
    warnings: list[str] = []

    # 1. Exact 17 columns check
    actual_cols = list(df.columns)
    missing_cols = [c for c in EXPECTED_COLUMNS if c not in actual_cols]
    extra_cols = [c for c in actual_cols if c not in EXPECTED_COLUMNS]
    if missing_cols:
        errors.append(f"Missing required columns: {missing_cols}")
    if extra_cols:
        errors.append(f"Unexpected extra columns (possible PII or schema drift): {extra_cols}")
    if not missing_cols and not extra_cols and actual_cols != EXPECTED_COLUMNS:
        warnings.append("Column order differs from Kontrak v2.0 specification.")

    if missing_cols:
        return {"valid": False, "file": str(path), "errors": errors, "warnings": warnings}

    # 2. Strictly 0 missing values (NaN) and 0 duplicate rows
    total_nulls = int(df.isna().sum().sum())
    if total_nulls > 0:
        null_cols = {col: int(cnt) for col, cnt in df.isna().sum().items() if cnt > 0}
        errors.append(f"Dataset contains {total_nulls} missing values: {null_cols}")

    dup_rows = int(df.duplicated().sum())
    if dup_rows > 0:
        errors.append(f"Dataset contains {dup_rows} duplicate rows")

    # 3. Domain & range checks
    actual_days = {int(x) for x in df["days_to_expiry"].dropna().unique()}
    if not actual_days.issubset(ALLOWED_DAYS_TO_EXPIRY):
        errors.append(f"Invalid days_to_expiry values: {sorted(actual_days - ALLOWED_DAYS_TO_EXPIRY)}")

    if not (df["plan_price"] > 0).all():
        errors.append("plan_price contains values <= 0")
    actual_prices = {int(x) for x in df["plan_price"].dropna().unique()}
    if not actual_prices.issubset(MASTER_PLAN_PRICES):
        warnings.append(f"plan_price has non-master prices: {sorted(actual_prices - MASTER_PLAN_PRICES)}")

    non_neg_cols = [
        "plan_pt_quota",
        "renewal_count",
        "previous_late_renewal_count",
        "failed_or_expired_orders_count",
        "pt_topup_count",
        "pt_sessions_completed_cycle",
        "pt_noshow_or_cancel_count",
        "remaining_pt_tokens",
        "past_gym_daily_count",
    ]
    for col in non_neg_cols:
        if not (df[col] >= 0).all():
            errors.append(f"{col} contains negative values")

    if not (df["previous_late_renewal_count"] <= df["renewal_count"]).all():
        errors.append("previous_late_renewal_count violates 0 <= x <= renewal_count")

    new_member_bad_gap = int(((df["renewal_count"] == 0) & (df["avg_renewal_gap_days"] != 0.0)).sum())
    if new_member_bad_gap > 0:
        errors.append(f"{new_member_bad_gap} rows have renewal_count==0 with avg_renewal_gap_days != 0.0")

    if not ((df["pt_noshow_or_cancel_rate"] >= 0.0) & (df["pt_noshow_or_cancel_rate"] <= 1.0)).all():
        errors.append("pt_noshow_or_cancel_rate outside [0.0, 1.0]")

    rate_without_count = int(
        ((df["pt_noshow_or_cancel_rate"] > 0.0) & (df["pt_noshow_or_cancel_count"] == 0)).sum()
    )
    if rate_without_count > 0:
        errors.append(
            f"{rate_without_count} rows have pt_noshow_or_cancel_rate > 0 while pt_noshow_or_cancel_count == 0"
        )

    actual_cats = set(df["plan_category"].dropna().astype(str).unique())
    if not actual_cats.issubset(ALLOWED_PLAN_CATEGORIES):
        errors.append(f"Invalid plan_category values: {sorted(actual_cats - ALLOWED_PLAN_CATEGORIES)}")

    actual_methods = set(df["payment_method"].dropna().astype(str).unique())
    if not actual_methods.issubset(ALLOWED_PAYMENT_METHODS):
        errors.append(f"Invalid payment_method values: {sorted(actual_methods - ALLOWED_PAYMENT_METHODS)}")

    actual_targets = {int(x) for x in df["renewed_after_expiry"].dropna().unique()}
    if not actual_targets.issubset({0, 1}):
        errors.append(f"Invalid renewed_after_expiry values: {sorted(actual_targets)}")

    # 4. Plan category vs plan_pt_quota consistency
    reguler_bad_quota = int(((df["plan_category"] == "GYM_REGULER") & (df["plan_pt_quota"] != 0)).sum())
    bundling_bad_quota = int(((df["plan_category"] == "BUNDLING") & (df["plan_pt_quota"] <= 0)).sum())
    if reguler_bad_quota > 0:
        errors.append(f"{reguler_bad_quota} GYM_REGULER rows have plan_pt_quota != 0")
    if bundling_bad_quota > 0:
        errors.append(f"{bundling_bad_quota} BUNDLING rows have plan_pt_quota <= 0")

    snapshots_per_user = df.groupby("user_ref").size()
    class_counts = df["renewed_after_expiry"].value_counts().sort_index().to_dict()
    pos_rate = float(df["renewed_after_expiry"].mean())

    return {
        "valid": len(errors) == 0,
        "file": str(path),
        "n_rows": int(len(df)),
        "n_columns": int(len(df.columns)),
        "unique_user_ref": int(df["user_ref"].nunique()),
        "total_nulls": total_nulls,
        "duplicate_rows": dup_rows,
        "snapshots_per_user": {
            "min": int(snapshots_per_user.min()),
            "max": int(snapshots_per_user.max()),
            "mean": round(float(snapshots_per_user.mean()), 2),
        },
        "days_to_expiry_values": sorted(actual_days),
        "plan_categories": sorted(actual_cats),
        "payment_methods": sorted(actual_methods),
        "plan_prices": sorted(actual_prices),
        "class_counts": {str(int(k)): int(v) for k, v in class_counts.items()},
        "positive_class_rate": round(pos_rate, 4),
        "errors": errors,
        "warnings": warnings,
    }


def validate_splits_integrity(splits_dir: str | Path = "data/splits") -> dict[str, Any]:
    """Validate train/val/test CSVs and verify strictly 0 user_ref overlap across splits."""
    base = Path(splits_dir)
    split_files = {name: base / f"{name}.csv" for name in ("train", "val", "test")}

    reports: dict[str, Any] = {}
    user_sets: dict[str, set[str]] = {}
    errors: list[str] = []

    for name, path in split_files.items():
        rep = validate_dataset(path)
        reports[name] = rep
        if not rep["valid"]:
            errors.extend(f"[{name}] {e}" for e in rep["errors"])
        df = pd.read_csv(path, usecols=["user_ref"])
        user_sets[name] = set(df["user_ref"].astype(str).unique())

    overlaps = {
        "train_val": len(user_sets["train"] & user_sets["val"]),
        "train_test": len(user_sets["train"] & user_sets["test"]),
        "val_test": len(user_sets["val"] & user_sets["test"]),
    }
    for pair, count in overlaps.items():
        if count > 0:
            errors.append(f"Data leakage: {count} overlapping user_ref in {pair}")

    total_rows = sum(r["n_rows"] for r in reports.values())
    total_unique_users = len(user_sets["train"] | user_sets["val"] | user_sets["test"])

    return {
        "valid": len(errors) == 0,
        "splits_dir": str(base),
        "total_rows": total_rows,
        "total_unique_users": total_unique_users,
        "user_overlap": overlaps,
        "zero_overlap_verified": all(v == 0 for v in overlaps.values()),
        "splits": reports,
        "errors": errors,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate Aisyah Gym v2.0 datasets and DS splits.")
    parser.add_argument("--data-path", type=Path, default=None, help="Single CSV path to validate.")
    parser.add_argument("--splits-dir", type=Path, default=None, help="Directory with train/val/test CSVs.")
    parser.add_argument(
        "--all",
        action="store_true",
        help="Validate data/processed/{model_ready,sample_50_rows}.csv and data/splits/{train,val,test}.csv.",
    )
    args = parser.parse_args()

    if args.all or (args.data_path is None and args.splits_dir is None):
        output = {
            "processed": {
                "model_ready": validate_dataset("data/processed/model_ready.csv"),
                "sample_50_rows": validate_dataset("data/processed/sample_50_rows.csv"),
            },
            "splits_integrity": validate_splits_integrity("data/splits"),
        }
        all_ok = (
            output["processed"]["model_ready"]["valid"]
            and output["processed"]["sample_50_rows"]["valid"]
            and output["splits_integrity"]["valid"]
        )
        print(json.dumps(output, indent=2))
        if not all_ok:
            raise SystemExit(1)
        return

    if args.data_path is not None:
        result = validate_dataset(args.data_path)
        print(json.dumps(result, indent=2))
        if not result["valid"]:
            raise SystemExit(1)

    if args.splits_dir is not None:
        result = validate_splits_integrity(args.splits_dir)
        print(json.dumps(result, indent=2))
        if not result["valid"]:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
