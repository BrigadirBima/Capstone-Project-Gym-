"""Reproducible training & model comparison pipeline for Aisyah Gym Renewal Risk Classification.

Usage (local dry-run):
    python ml/train.py --data-path data/sample_tester_aisyah_gym.csv

Usage (final DS dataset):
    python ml/train.py --data-path data/final_ds_dataset.csv --dataset-mode final_production \
        --output-model artifacts/model.joblib --output-metrics artifacts/metrics_final.json

Anti-leakage guarantees:
- GroupShuffleSplit on `member_ref` into Train (70%) / Val (15%) / Test (15%) with 0 member overlap.
- `member_ref` is excluded from training features.
- Custom `GymFeatureEngineer` transformer lives inside the sklearn Pipeline so training and
  FastAPI inference run the exact same feature engineering automatically.
- Imputation, scaling, OneHotEncoding, and class-imbalance weighting fit ONLY on Train set.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

try:
    from xgboost import XGBClassifier

    HAS_XGBOOST = True
except ImportError:
    XGBClassifier = None
    HAS_XGBOOST = False

# Ensure repo root is importable when invoked as `python ml/train.py`
REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ml.features import (
    CATEGORICAL_FEATURES,
    DERIVED_NUMERIC_FEATURES,
    NUMERIC_FEATURES,
    RAW_NUMERIC_FEATURES,
    GymFeatureEngineer,
)
from ml.validate_data import validate_dataset

RAW_INPUT_FEATURES: list[str] = RAW_NUMERIC_FEATURES + CATEGORICAL_FEATURES


def map_probability_to_risk(
    probability: float,
    low_threshold: float = 0.35,
    high_threshold: float = 0.65,
) -> str:
    """Map late renewal probability to LOW (< 0.35), MEDIUM (0.35 - 0.65), HIGH (> 0.65)."""
    if probability < low_threshold:
        return "LOW"
    if probability <= high_threshold:
        return "MEDIUM"
    return "HIGH"


def _build_preprocessor() -> ColumnTransformer:
    numeric_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("num", numeric_pipeline, NUMERIC_FEATURES),
            ("cat", categorical_pipeline, CATEGORICAL_FEATURES),
        ]
    )


def _split_grouped_70_15_15(
    df: pd.DataFrame,
    seed: int = 42,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Split DataFrame into ~70% Train / ~15% Val / ~15% Test using StratifiedGroupKFold.

    Guarantees both balanced positive-class ratio across splits AND 0 member_ref overlap.
    """
    sgkf_test = StratifiedGroupKFold(n_splits=7, shuffle=True, random_state=seed)
    train_val_idx, test_idx = next(
        sgkf_test.split(df, df["renewed_after_expiry"], groups=df["member_ref"])
    )
    train_val_df = df.iloc[train_val_idx].reset_index(drop=True)
    test_df = df.iloc[test_idx].reset_index(drop=True)

    sgkf_val = StratifiedGroupKFold(n_splits=6, shuffle=True, random_state=seed + 1)
    train_idx, val_idx = next(
        sgkf_val.split(
            train_val_df,
            train_val_df["renewed_after_expiry"],
            groups=train_val_df["member_ref"],
        )
    )
    train_df = train_val_df.iloc[train_idx].reset_index(drop=True)
    val_df = train_val_df.iloc[val_idx].reset_index(drop=True)

    # Strict zero-overlap verification
    train_members = set(train_df["member_ref"])
    val_members = set(val_df["member_ref"])
    test_members = set(test_df["member_ref"])

    assert len(train_members & val_members) == 0, "Leakage: member_ref overlap between Train and Val!"
    assert len(train_members & test_members) == 0, "Leakage: member_ref overlap between Train and Test!"
    assert len(val_members & test_members) == 0, "Leakage: member_ref overlap between Val and Test!"

    return train_df, val_df, test_df


def _evaluate_split(pipe: Pipeline, X: pd.DataFrame, y: np.ndarray) -> dict[str, Any]:
    y_pred = pipe.predict(X)
    y_prob = pipe.predict_proba(X)[:, 1]
    return {
        "macro_f1": round(float(f1_score(y, y_pred, average="macro")), 4),
        "macro_precision": round(float(precision_score(y, y_pred, average="macro", zero_division=0)), 4),
        "macro_recall": round(float(recall_score(y, y_pred, average="macro", zero_division=0)), 4),
        "accuracy": round(float(accuracy_score(y, y_pred)), 4),
        "roc_auc": round(float(roc_auc_score(y, y_prob)), 4),
        "confusion_matrix": confusion_matrix(y, y_pred).tolist(),
    }


def _resolve_data_path(cli_data_path: Path | None) -> Path:
    if cli_data_path is not None:
        return cli_data_path
    env_path = os.environ.get("DATASET_PATH")
    if env_path and Path(env_path).is_file():
        return Path(env_path)
    kaggle_input = Path("/kaggle/input")
    if kaggle_input.is_dir():
        csvs = sorted(kaggle_input.rglob("*.csv"))
        if csvs:
            return csvs[0]
    default_tester = Path("data/sample_tester_aisyah_gym.csv")
    if default_tester.is_file():
        return default_tester
    raise FileNotFoundError("No dataset provided. Pass --data-path <path/to/dataset.csv>.")


def train_and_evaluate(
    data_path: Path,
    dataset_mode: str = "tester_dry_run",
    output_model: Path = Path("artifacts/model.joblib"),
    output_metrics: Path = Path("artifacts/metrics_tester.json"),
    seed: int = 42,
    low_threshold: float = 0.35,
    high_threshold: float = 0.65,
) -> dict[str, Any]:
    validation = validate_dataset(data_path)
    if not validation["valid"]:
        raise ValueError(f"Dataset validation failed: {validation['errors']}")

    df = pd.read_csv(data_path, keep_default_na=True)
    train_df, val_df, test_df = _split_grouped_70_15_15(df, seed=seed)

    X_train = train_df[RAW_INPUT_FEATURES]
    y_train = train_df["renewed_after_expiry"].astype(int).to_numpy()
    X_val = val_df[RAW_INPUT_FEATURES]
    y_val = val_df["renewed_after_expiry"].astype(int).to_numpy()
    X_test = test_df[RAW_INPUT_FEATURES]
    y_test = test_df["renewed_after_expiry"].astype(int).to_numpy()

    # Compute imbalance weight strictly on train set
    n_neg = int((y_train == 0).sum())
    n_pos = max(1, int((y_train == 1).sum()))
    scale_pos_weight = n_neg / n_pos

    candidates: dict[str, Any] = {
        "logistic_regression": LogisticRegression(
            max_iter=1000,
            class_weight="balanced",
            random_state=seed,
        ),
        "random_forest": RandomForestClassifier(
            n_estimators=200,
            max_depth=8,
            min_samples_leaf=3,
            class_weight="balanced",
            random_state=seed,
            n_jobs=-1,
        ),
    }
    if HAS_XGBOOST and XGBClassifier is not None:
        candidates["xgboost"] = XGBClassifier(
            n_estimators=200,
            max_depth=4,
            learning_rate=0.05,
            subsample=0.85,
            colsample_bytree=0.85,
            scale_pos_weight=scale_pos_weight,
            eval_metric="logloss",
            random_state=seed,
            n_jobs=-1,
        )

    val_comparison: list[dict[str, Any]] = []
    test_comparison: list[dict[str, Any]] = []
    fitted_pipelines: dict[str, Pipeline] = {}

    for name, estimator in candidates.items():
        pipe = Pipeline(
            steps=[
                ("feature_engineer", GymFeatureEngineer()),
                ("preprocessor", _build_preprocessor()),
                ("classifier", estimator),
            ]
        )
        pipe.fit(X_train, y_train)
        fitted_pipelines[name] = pipe

        val_metrics = {"model_name": name, **_evaluate_split(pipe, X_val, y_val)}
        test_metrics = {"model_name": name, **_evaluate_split(pipe, X_test, y_test)}
        val_comparison.append(val_metrics)
        test_comparison.append(test_metrics)

        print(
            f"[{name}] VAL Macro F1={val_metrics['macro_f1']:.4f} | "
            f"TEST Macro F1={test_metrics['macro_f1']:.4f} | "
            f"Prec={test_metrics['macro_precision']:.4f} | "
            f"Rec={test_metrics['macro_recall']:.4f} | "
            f"Acc={test_metrics['accuracy']:.4f} | "
            f"ROC-AUC={test_metrics['roc_auc']:.4f}"
        )

    # Select best model strictly by Validation Macro F1 (avoid test-set leakage)
    val_comparison.sort(key=lambda item: item["macro_f1"], reverse=True)
    best_name = str(val_comparison[0]["model_name"])
    best_pipeline = fitted_pipelines[best_name]
    best_test_entry = next(item for item in test_comparison if item["model_name"] == best_name)

    output_model.parent.mkdir(parents=True, exist_ok=True)
    output_metrics.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(best_pipeline, output_model)

    best_test_pred = best_pipeline.predict(X_test)
    best_report = classification_report(y_test, best_test_pred, output_dict=True, zero_division=0)

    model_version = (
        "renewal-risk-v1-tester" if dataset_mode == "tester_dry_run" else "renewal-risk-v1-final"
    )

    metadata: dict[str, Any] = {
        "dataset_mode": dataset_mode,
        "model_version": model_version,
        "dataset_path": str(data_path),
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "sklearn_version": sklearn.__version__,
        "random_seed": seed,
        "split_strategy": "StratifiedGroupKFold(member_ref, ~70/15/15)",
        "zero_member_overlap_verified": True,
        "split_summary": {
            "train": {
                "rows": int(len(train_df)),
                "unique_members": int(train_df["member_ref"].nunique()),
                "positive_rate": round(float(y_train.mean()), 4),
            },
            "val": {
                "rows": int(len(val_df)),
                "unique_members": int(val_df["member_ref"].nunique()),
                "positive_rate": round(float(y_val.mean()), 4),
            },
            "test": {
                "rows": int(len(test_df)),
                "unique_members": int(test_df["member_ref"].nunique()),
                "positive_rate": round(float(y_test.mean()), 4),
            },
        },
        "raw_input_features": RAW_INPUT_FEATURES,
        "derived_features": DERIVED_NUMERIC_FEATURES,
        "risk_thresholds": {
            "low_max": low_threshold,
            "high_min": high_threshold,
            "rule": f"LOW (< {low_threshold}), MEDIUM ({low_threshold} - {high_threshold}), HIGH (> {high_threshold})",
        },
        "selection_metric": "val_macro_f1",
        "best_model": best_name,
        "best_val_macro_f1": val_comparison[0]["macro_f1"],
        "best_test_metrics": best_test_entry,
        "validation_comparison": val_comparison,
        "test_comparison": test_comparison,
        "best_test_classification_report": best_report,
    }

    output_metrics.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(f"\nSelected best model (by Val Macro F1): {best_name}")
    print(f"Held-out Test Macro F1: {best_test_entry['macro_f1']:.4f}")
    print(f"Saved model   -> {output_model}")
    print(f"Saved metrics -> {output_metrics}")
    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description="Train and evaluate Aisyah Gym renewal risk models.")
    parser.add_argument(
        "--data-path",
        type=Path,
        default=None,
        help="Path to 15-column CSV dataset (e.g., data/sample_tester_aisyah_gym.csv).",
    )
    parser.add_argument(
        "--dataset-mode",
        type=str,
        default="tester_dry_run",
        help="Tag stored in metrics JSON (e.g., tester_dry_run or final_production).",
    )
    parser.add_argument(
        "--output-model",
        type=Path,
        default=Path("/kaggle/working/model.joblib") if Path("/kaggle/working").is_dir() else Path("artifacts/model.joblib"),
        help="Output path for exported .joblib pipeline.",
    )
    parser.add_argument(
        "--output-metrics",
        type=Path,
        default=Path("/kaggle/working/metrics_tester.json") if Path("/kaggle/working").is_dir() else Path("artifacts/metrics_tester.json"),
        help="Output path for metrics & metadata JSON.",
    )
    parser.add_argument("--seed", type=int, default=42, help="Random seed.")
    parser.add_argument("--threshold-low", type=float, default=0.35, help="Upper bound for LOW risk.")
    parser.add_argument("--threshold-high", type=float, default=0.65, help="Upper bound for MEDIUM risk.")
    args = parser.parse_args()

    resolved_path = _resolve_data_path(args.data_path)
    train_and_evaluate(
        data_path=resolved_path,
        dataset_mode=args.dataset_mode,
        output_model=args.output_model,
        output_metrics=args.output_metrics,
        seed=args.seed,
        low_threshold=args.threshold_low,
        high_threshold=args.threshold_high,
    )


if __name__ == "__main__":
    main()
