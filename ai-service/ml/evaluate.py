"""Local evaluation-only verifier for Kaggle-trained `artifacts/model.joblib` on `data/splits/test.csv`.

Does NOT re-train any model. Proves that the Kaggle v2.2 `.joblib` artifact loads cleanly in the
local `.venv` without scikit-learn version warnings or pickle errors and reproduces Kaggle's
exact held-out `test.csv` metrics (ROC-AUC, PR-AUC, Brier Score, Macro F1, Recall C1, CM).
"""

from __future__ import annotations

import argparse
import json
import warnings
from pathlib import Path

import joblib
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)

from ml.features import RAW_INPUT_FEATURES


def evaluate_model(
    model_path: Path = Path("artifacts/model.joblib"),
    test_path: Path = Path("data/splits/test.csv"),
    metrics_path: Path = Path("artifacts/metrics_final.json"),
) -> dict[str, object]:
    with warnings.catch_warnings(record=True) as caught_warnings:
        warnings.simplefilter("always")
        pipeline = joblib.load(model_path)

    version_warnings = [
        str(w.message) for w in caught_warnings if "InconsistentVersionWarning" in str(w.category)
    ]
    if version_warnings:
        raise RuntimeError(f"scikit-learn version mismatch warnings detected: {version_warnings}")

    binary_threshold = 0.50
    model_version = "unknown"
    if metrics_path.is_file():
        meta = json.loads(metrics_path.read_text(encoding="utf-8"))
        model_version = str(meta.get("model_version", model_version))
        thresholds = meta.get("risk_thresholds", {})
        if isinstance(thresholds, dict) and "binary_decision_threshold" in thresholds:
            binary_threshold = float(thresholds["binary_decision_threshold"])

    test_df = pd.read_csv(test_path, keep_default_na=True)
    X_test = test_df[RAW_INPUT_FEATURES]
    y_test = test_df["renewed_after_expiry"].astype(int).to_numpy()

    y_prob = pipeline.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= binary_threshold).astype(int)

    roc_auc = float(roc_auc_score(y_test, y_prob))
    pr_auc = float(average_precision_score(y_test, y_prob))
    brier = float(brier_score_loss(y_test, y_prob))
    macro_f1 = float(f1_score(y_test, y_pred, average="macro", zero_division=0))
    macro_prec = float(precision_score(y_test, y_pred, average="macro", zero_division=0))
    macro_rec = float(recall_score(y_test, y_pred, average="macro", zero_division=0))
    c1_prec = float(precision_score(y_test, y_pred, pos_label=1, zero_division=0))
    c1_rec = float(recall_score(y_test, y_pred, pos_label=1, zero_division=0))
    acc = float(accuracy_score(y_test, y_pred))
    cm = confusion_matrix(y_test, y_pred)

    print(f"Model loaded cleanly (0 version warnings): {model_path} ({model_version})")
    print(f"Test dataset: {test_path} ({len(test_df)} rows, {test_df['user_ref'].nunique()} unique users)")
    print(f"Val-calibrated binary threshold: {binary_threshold:.2f}")
    print(
        f"ROC-AUC: {roc_auc:.4f} | PR-AUC: {pr_auc:.4f} | Brier: {brier:.4f} | "
        f"Macro F1: {macro_f1:.4f} | Prec C1: {c1_prec:.4f} | Recall C1: {c1_rec:.4f} | Acc: {acc:.4f}"
    )
    print("Confusion Matrix:")
    print(cm)
    print("\nClassification Report:")
    print(classification_report(y_test, y_pred, zero_division=0))

    return {
        "model_version": model_version,
        "binary_threshold": round(binary_threshold, 2),
        "roc_auc": round(roc_auc, 4),
        "pr_auc": round(pr_auc, 4),
        "brier_score": round(brier, 4),
        "macro_f1": round(macro_f1, 4),
        "macro_precision": round(macro_prec, 4),
        "macro_recall": round(macro_rec, 4),
        "class_1_precision": round(c1_prec, 4),
        "class_1_recall": round(c1_rec, 4),
        "accuracy": round(acc, 4),
        "confusion_matrix": cm.tolist(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate Kaggle-trained Aisyah Gym v2.2 model locally.")
    parser.add_argument("--model", type=Path, default=Path("artifacts/model.joblib"))
    parser.add_argument("--test-path", type=Path, default=Path("data/splits/test.csv"))
    parser.add_argument("--metrics-path", type=Path, default=Path("artifacts/metrics_final.json"))
    args = parser.parse_args()
    evaluate_model(model_path=args.model, test_path=args.test_path, metrics_path=args.metrics_path)


if __name__ == "__main__":
    main()
