"""Generate a reproducible synthetic dataset (15 columns) for Aisyah Gym ML pipeline.

Strictly follows the 15-column schema in api_contract_data_specification.md.
Used temporarily in Phase 3 before the final Data Science CSV arrives in Phase 5.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

DATASET_COLUMNS: list[str] = [
    "member_ref",
    "membership_duration_days",
    "days_to_expiry",
    "total_due",
    "total_paid",
    "outstanding_balance",
    "payment_completion_ratio",
    "installment_count",
    "late_payment_count",
    "days_since_last_payment",
    "renewal_count",
    "previous_late_renewal_count",
    "payment_method",
    "package_type",
    "renewed_after_expiry",
]

PACKAGE_SPECS: dict[str, tuple[int, float, float]] = {
    # package_type: (duration_days, total_due, sampling_weight)
    "bulanan_reguler": (30, 150000.0, 0.60),
    "bulanan_pelajar": (30, 100000.0, 0.25),
    "triwulan": (90, 400000.0, 0.15),
}


def generate_dummy_dataset(n_rows: int = 2000, random_state: int = 42) -> pd.DataFrame:
    """Generate ~n_rows of synthetic gym membership snapshots with ~75:25 class imbalance."""
    rng = np.random.default_rng(random_state)

    # Create ~500 unique members, each with 4 snapshot rows (H-7, H-5, H-2, H-0) -> 2000 rows
    offsets = [7, 5, 2, 0]
    n_members = max(1, n_rows // len(offsets))
    package_names = list(PACKAGE_SPECS.keys())
    package_probs = [PACKAGE_SPECS[k][2] for k in package_names]

    rows: list[dict[str, object]] = []

    for idx in range(1, n_members + 1):
        member_ref = f"MBR-{idx:04d}"
        package_type = str(rng.choice(package_names, p=package_probs))
        duration_days, total_due, _ = PACKAGE_SPECS[package_type]

        renewal_count = int(rng.choice([0, 1, 2, 3, 4, 5, 6], p=[0.22, 0.20, 0.18, 0.15, 0.12, 0.08, 0.05]))
        if renewal_count == 0:
            prev_late_renewal = 0
        else:
            prev_late_renewal = int(rng.binomial(renewal_count, p=0.28))

        # Member-level latent payment discipline
        member_discipline = float(rng.normal(0.0, 0.7))

        # Determine payment profile
        profile = str(rng.choice(["lunas", "cicilan_sebagian", "belum_bayar"], p=[0.55, 0.33, 0.12]))
        if profile == "lunas":
            installment_count = int(rng.choice([1, 2], p=[0.75, 0.25]))
            late_payment_count = int(rng.binomial(installment_count, p=0.12))
            total_paid = total_due
            payment_method = str(rng.choice(["transfer", "qris", "cash"], p=[0.50, 0.30, 0.20]))
            base_days_since_pay = int(rng.integers(1, max(3, duration_days - 5)))
        elif profile == "cicilan_sebagian":
            installment_count = int(rng.choice([2, 3, 4], p=[0.55, 0.30, 0.15]))
            late_payment_count = int(rng.binomial(installment_count, p=0.45))
            ratio = float(rng.uniform(0.25, 0.85))
            total_paid = round(total_due * ratio / 5000.0) * 5000.0
            total_paid = float(min(max(total_paid, 5000.0), total_due - 5000.0))
            payment_method = str(rng.choice(["transfer", "qris", "cash"], p=[0.55, 0.25, 0.20]))
            base_days_since_pay = int(rng.integers(3, 25))
        else:
            installment_count = 0
            late_payment_count = 0
            total_paid = 0.0
            payment_method = "none"
            base_days_since_pay = -1

        outstanding_balance = round(total_due - total_paid, 2)
        completion_ratio = round(total_paid / total_due, 4)

        for days_to_expiry in offsets:
            if total_paid == 0.0:
                # Mix None (NaN) and -1 to reflect real-world contract edge cases
                days_since_last: float | int | None = np.nan if rng.random() < 0.7 else -1
            else:
                days_since_last = max(0, base_days_since_pay + (7 - days_to_expiry))

            # Compute latent log-odds for renewed_after_expiry (target ~25% positive class)
            late_pay_ratio = late_payment_count / max(installment_count, 1)
            late_ren_ratio = prev_late_renewal / max(renewal_count, 1)
            unpaid_ratio = outstanding_balance / total_due

            logit = (
                -2.35
                + 2.10 * unpaid_ratio
                + 1.35 * late_pay_ratio
                + 1.50 * late_ren_ratio
                + (0.35 if installment_count > 1 else 0.0)
                + (0.45 if total_paid == 0 else 0.0)
                + (0.25 if days_to_expiry <= 2 else 0.0)
                - (0.25 if package_type == "triwulan" else 0.0)
                + member_discipline
                + float(rng.normal(0.0, 0.55))
            )
            prob_late = 1.0 / (1.0 + np.exp(-logit))
            label = int(rng.random() < prob_late)

            rows.append(
                {
                    "member_ref": member_ref,
                    "membership_duration_days": duration_days,
                    "days_to_expiry": days_to_expiry,
                    "total_due": total_due,
                    "total_paid": total_paid,
                    "outstanding_balance": outstanding_balance,
                    "payment_completion_ratio": completion_ratio,
                    "installment_count": installment_count,
                    "late_payment_count": late_payment_count,
                    "days_since_last_payment": days_since_last,
                    "renewal_count": renewal_count,
                    "previous_late_renewal_count": prev_late_renewal,
                    "payment_method": payment_method,
                    "package_type": package_type,
                    "renewed_after_expiry": label,
                }
            )

    df = pd.DataFrame(rows, columns=DATASET_COLUMNS)
    return df


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate dummy dataset for Aisyah Gym ML pipeline.")
    parser.add_argument("--rows", type=int, default=2000, help="Number of rows to generate.")
    parser.add_argument("--seed", type=int, default=42, help="Random seed.")
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("artifacts/dummy_membership_dataset.csv"),
        help="Output CSV path.",
    )
    args = parser.parse_args()

    args.output.parent.mkdir(parents=True, exist_ok=True)
    df = generate_dummy_dataset(n_rows=args.rows, random_state=args.seed)
    df.to_csv(args.output, index=False)
    pos_rate = df["renewed_after_expiry"].mean() * 100
    print(f"Generated {len(df)} rows ({df['member_ref'].nunique()} unique members) -> {args.output}")
    print(f"Positive class (renewed_after_expiry=1): {pos_rate:.2f}%")


if __name__ == "__main__":
    main()
