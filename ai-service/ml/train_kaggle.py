"""Training & honest evaluation pipeline for Aisyah Gym v2.2 (Local & Kaggle CPU compatible).

Executes seamlessly either:
- Locally in `.venv` (`PYTHONPATH=. .venv/bin/python ml/train_kaggle.py`), reading `data/splits/`
  & `data/processed/` and exporting to `artifacts/`; OR
- On Kaggle CPU Kernel (`kaggle kernels push -p ml/`), synchronizing package versions and
  reading `/kaggle/input/aisyah-gym-official-ds-v2` and exporting to `/kaggle/working`.

Guarantees:
1. Imports `GymFeatureEngineer` from `ml.features` (never `__main__`) for 100% FastAPI portability.
2. Verifies strictly 0 `user_ref` overlap across `train.csv`, `val.csv`, `test.csv`.
3. Evaluates Naive Baselines + 10 ML configurations (3 full-feature baselines + 7 tuned v2.2 denoised models):
   - logistic_regression_baseline (all features, balanced)
   - logistic_regression_tuned_denoised (v2.2 denoised, calibrated L2/ElasticNet)
   - random_forest_baseline (all features, balanced)
   - random_forest_tuned_denoised (v2.2 denoised, shallow/regularized, natural probs)
   - extra_trees_tuned_denoised (v2.2 denoised, shallow/regularized, natural probs)
   - xgboost_baseline (all features, scale_pos_weight)
   - xgboost_tuned_denoised (v2.2 denoised, shallow max_depth 2..3, strong L2, natural probs)
   - gradient_boosting_denoised (v2.2 denoised, shallow regularized boosting, natural probs)
   - mlp_tuned_denoised (v2.2 denoised, shallow regularized neural network, natural probs)
   - soft_voting_ensemble_calibrated (v2.2 denoised calibrated blend selected strictly on train CV)
4. Selects winner, binary threshold (Recall C1 >= 0.60), and 3-band thresholds strictly on `val.csv`.
5. Evaluates held-out `test.csv` ONCE and reports full 552-user 5-Fold StratifiedGroupKFold diagnostics.
"""

from __future__ import annotations

import json
import subprocess
import sys
import warnings
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

warnings.filterwarnings("ignore", category=UserWarning)

IS_KAGGLE = Path("/kaggle/input").is_dir() and Path("/kaggle/working").is_dir()

# Step 0: On Kaggle, synchronize ML library versions with local `.venv` so model.joblib loads with 0 warnings
TARGET_SKLEARN = "1.9.1"
TARGET_XGBOOST = "3.4.1"
TARGET_JOBLIB = "1.6.0"

if IS_KAGGLE:
    print(
        f"Synchronizing packages on Kaggle: scikit-learn=={TARGET_SKLEARN}, "
        f"xgboost=={TARGET_XGBOOST}, joblib=={TARGET_JOBLIB}..."
    )
    subprocess.check_call(
        [
            sys.executable,
            "-m",
            "pip",
            "install",
            "-q",
            f"scikit-learn=={TARGET_SKLEARN}",
            f"xgboost=={TARGET_XGBOOST}",
            f"joblib=={TARGET_JOBLIB}",
        ]
    )

import joblib
import numpy as np
import pandas as pd
import sklearn
import xgboost
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import (
    ExtraTreesClassifier,
    GradientBoostingClassifier,
    RandomForestClassifier,
    VotingClassifier,
)
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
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
from sklearn.model_selection import (
    GridSearchCV,
    RandomizedSearchCV,
    StratifiedGroupKFold,
    cross_val_predict,
    cross_validate,
)
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from xgboost import XGBClassifier

RANDOM_STATE = 42
DATASET_ROOT = Path("/kaggle/input/aisyah-gym-official-ds-v2")
REPO_ROOT = Path(__file__).resolve().parent.parent
WORKING_DIR = Path("/kaggle/working") if IS_KAGGLE else REPO_ROOT / "artifacts"


def _locate_dataset_and_import_features() -> tuple[Path, Path | None, Any]:
    """Find dataset directory (Kaggle or local repo) and import `ml.features`."""
    if not IS_KAGGLE:
        if str(REPO_ROOT) not in sys.path:
            sys.path.insert(0, str(REPO_ROOT))
        import ml.features as ml_features

        splits_dir = REPO_ROOT / "data" / "splits"
        processed_dir = REPO_ROOT / "data" / "processed"
        return splits_dir, processed_dir, ml_features

    candidates = [DATASET_ROOT]
    kaggle_input = Path("/kaggle/input")
    if kaggle_input.is_dir():
        candidates.extend(sorted(p for p in kaggle_input.iterdir() if p.is_dir()))

    data_dir: Path | None = None
    for cand in candidates:
        if (cand / "train.csv").is_file() and (cand / "val.csv").is_file() and (cand / "test.csv").is_file():
            data_dir = cand
            break

    if data_dir is None:
        raise FileNotFoundError(f"Could not find train.csv/val.csv/test.csv under /kaggle/input: {candidates}")

    if (data_dir / "ml" / "features.py").is_file():
        sys.path.insert(0, str(data_dir))
    elif (data_dir / "ml.zip").is_file():
        extract_dir = Path("/tmp/aisyah_ml_pkg_v22")
        extract_dir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(data_dir / "ml.zip", "r") as zf:
            zf.extractall(extract_dir)
        if (extract_dir / "ml" / "features.py").is_file():
            sys.path.insert(0, str(extract_dir))
        elif (extract_dir / "features.py").is_file():
            pkg_ml = extract_dir / "ml"
            pkg_ml.mkdir(exist_ok=True)
            (pkg_ml / "__init__.py").write_text("", encoding="utf-8")
            (extract_dir / "features.py").replace(pkg_ml / "features.py")
            sys.path.insert(0, str(extract_dir))
    else:
        raise FileNotFoundError(f"ml/features.py not found in {data_dir}. Contents: {list(data_dir.iterdir())}")

    import ml.features as ml_features

    return data_dir, data_dir, ml_features


def _build_preprocessor(numeric_features: list[str], categorical_features: list[str]) -> ColumnTransformer:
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
            ("num", numeric_pipeline, numeric_features),
            ("cat", categorical_pipeline, categorical_features),
        ]
    )


def _find_val_binary_threshold(
    probs: np.ndarray,
    y_true: np.ndarray,
    min_recall_c1: float = 0.60,
) -> float:
    """Select binary threshold strictly on val.csv maximizing Macro F1 with Recall C1 >= min_recall_c1."""
    candidates = np.round(np.arange(0.15, 0.76, 0.01), 2)
    best_t_constrained: float | None = None
    best_f1_constrained = -1.0
    best_t_any = 0.50
    best_f1_any = -1.0

    for t in candidates:
        preds = (probs >= t).astype(int)
        f1_m = float(f1_score(y_true, preds, average="macro", zero_division=0))
        rec_c1 = float(recall_score(y_true, preds, pos_label=1, zero_division=0))
        if f1_m > best_f1_any:
            best_f1_any = f1_m
            best_t_any = float(t)
        if rec_c1 >= min_recall_c1 and f1_m > best_f1_constrained:
            best_f1_constrained = f1_m
            best_t_constrained = float(t)

    return best_t_constrained if best_t_constrained is not None else best_t_any


def _evaluate_probs(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    threshold: float,
) -> dict[str, Any]:
    y_pred = (y_prob >= threshold).astype(int)
    return {
        "binary_threshold": round(float(threshold), 2),
        "roc_auc": round(float(roc_auc_score(y_true, y_prob)), 4),
        "pr_auc": round(float(average_precision_score(y_true, y_prob)), 4),
        "brier_score": round(float(brier_score_loss(y_true, y_prob)), 4),
        "macro_f1": round(float(f1_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "macro_precision": round(float(precision_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "macro_recall": round(float(recall_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "class_1_precision": round(float(precision_score(y_true, y_pred, pos_label=1, zero_division=0)), 4),
        "class_1_recall": round(float(recall_score(y_true, y_pred, pos_label=1, zero_division=0)), 4),
        "class_1_f1": round(float(f1_score(y_true, y_pred, pos_label=1, zero_division=0)), 4),
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "confusion_matrix": confusion_matrix(y_true, y_pred).tolist(),
    }


def _evaluate_train_group_cv(
    pipe: Pipeline,
    X_train: pd.DataFrame,
    y_train: np.ndarray,
    groups_train: np.ndarray,
    cv: StratifiedGroupKFold,
) -> dict[str, float]:
    res = cross_validate(
        clone(pipe),
        X_train,
        y_train,
        groups=groups_train,
        cv=cv,
        scoring={
            "roc_auc": "roc_auc",
            "pr_auc": "average_precision",
            "neg_brier": "neg_brier_score",
        },
        n_jobs=-1,
    )
    return {
        "cv_roc_auc_mean": round(float(np.mean(res["test_roc_auc"])), 4),
        "cv_roc_auc_std": round(float(np.std(res["test_roc_auc"])), 4),
        "cv_pr_auc_mean": round(float(np.mean(res["test_pr_auc"])), 4),
        "cv_pr_auc_std": round(float(np.std(res["test_pr_auc"])), 4),
        "cv_brier_mean": round(float(-np.mean(res["test_neg_brier"])), 4),
        "cv_brier_std": round(float(np.std(res["test_neg_brier"])), 4),
    }


def _evaluate_full_552_group_cv(
    pipe: Pipeline,
    X_full: pd.DataFrame,
    y_full: np.ndarray,
    groups_full: np.ndarray,
) -> dict[str, Any]:
    """Leak-free 5-Fold StratifiedGroupKFold diagnostic across all 552 unique users."""
    outer_cv = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    roc_aucs: list[float] = []
    pr_aucs: list[float] = []
    briers: list[float] = []
    macro_f1s: list[float] = []
    rec_c1s: list[float] = []
    prec_c1s: list[float] = []

    for tr_idx, te_idx in outer_cv.split(X_full, y_full, groups_full):
        X_tr, y_tr, g_tr = X_full.iloc[tr_idx], y_full[tr_idx], groups_full[tr_idx]
        X_te, y_te = X_full.iloc[te_idx], y_full[te_idx]

        # Pick fold binary threshold strictly via inner 3-fold OOF on training split (zero leakage)
        inner_cv = StratifiedGroupKFold(n_splits=3, shuffle=True, random_state=RANDOM_STATE)
        oof_tr = cross_val_predict(
            clone(pipe),
            X_tr,
            y_tr,
            groups=g_tr,
            cv=inner_cv,
            method="predict_proba",
            n_jobs=-1,
        )[:, 1]
        fold_t = _find_val_binary_threshold(oof_tr, y_tr, min_recall_c1=0.60)

        fitted = clone(pipe)
        fitted.fit(X_tr, y_tr)
        probs = fitted.predict_proba(X_te)[:, 1]
        preds = (probs >= fold_t).astype(int)

        roc_aucs.append(float(roc_auc_score(y_te, probs)))
        pr_aucs.append(float(average_precision_score(y_te, probs)))
        briers.append(float(brier_score_loss(y_te, probs)))
        macro_f1s.append(float(f1_score(y_te, preds, average="macro", zero_division=0)))
        rec_c1s.append(float(recall_score(y_te, preds, pos_label=1, zero_division=0)))
        prec_c1s.append(float(precision_score(y_te, preds, pos_label=1, zero_division=0)))

    return {
        "n_rows": int(len(X_full)),
        "n_unique_users": int(len(np.unique(groups_full))),
        "roc_auc_mean": round(float(np.mean(roc_aucs)), 4),
        "roc_auc_std": round(float(np.std(roc_aucs)), 4),
        "pr_auc_mean": round(float(np.mean(pr_aucs)), 4),
        "pr_auc_std": round(float(np.std(pr_aucs)), 4),
        "brier_mean": round(float(np.mean(briers)), 4),
        "brier_std": round(float(np.std(briers)), 4),
        "macro_f1_mean": round(float(np.mean(macro_f1s)), 4),
        "macro_f1_std": round(float(np.std(macro_f1s)), 4),
        "class_1_recall_mean": round(float(np.mean(rec_c1s)), 4),
        "class_1_recall_std": round(float(np.std(rec_c1s)), 4),
        "class_1_precision_mean": round(float(np.mean(prec_c1s)), 4),
        "class_1_precision_std": round(float(np.std(prec_c1s)), 4),
    }


def _calibrate_3band_thresholds_on_val(
    val_probs: np.ndarray,
    y_val: np.ndarray,
    val_binary_t: float,
) -> tuple[float, float, dict[str, Any]]:
    """Calibrate LOW / MEDIUM / HIGH bands strictly on val.csv for balanced, monotonic, calibrated bands."""
    best_pair: tuple[float, float] | None = None
    best_score = -1e9
    n = len(y_val)
    total_pos = max(1, int(y_val.sum()))

    for low_cand in np.round(np.arange(0.14, 0.42, 0.02), 2):
        for high_cand in np.round(np.arange(low_cand + 0.10, 0.66, 0.02), 2):
            low_mask = val_probs < low_cand
            med_mask = (val_probs >= low_cand) & (val_probs <= high_cand)
            high_mask = val_probs > high_cand

            p_low = float(low_mask.sum()) / n
            p_med = float(med_mask.sum()) / n
            p_high = float(high_mask.sum()) / n

            if not (0.20 <= p_low <= 0.35 and 0.35 <= p_med <= 0.50 and 0.20 <= p_high <= 0.35):
                continue

            r_low = float(y_val[low_mask].mean())
            r_med = float(y_val[med_mask].mean())
            r_high = float(y_val[high_mask].mean())

            if not (r_low + 0.08 <= r_med and r_med + 0.12 <= r_high):
                continue

            cal_err = (
                abs(float(val_probs[low_mask].mean()) - r_low)
                + abs(float(val_probs[med_mask].mean()) - r_med)
                + abs(float(val_probs[high_mask].mean()) - r_high)
            ) / 3.0

            med_high_recall = float(y_val[med_mask | high_mask].sum()) / total_pos
            step5_bonus = 0.02 if (round(low_cand * 100) % 5 == 0 and round(high_cand * 100) % 5 == 0) else 0.0
            center_bonus = 0.02 if (low_cand <= val_binary_t <= high_cand) else 0.0

            score = (
                (r_high - r_low)
                + 0.45 * min(r_med - r_low, r_high - r_med)
                + 0.35 * med_high_recall
                - 0.60 * cal_err
                + step5_bonus
                + center_bonus
            )
            if score > best_score:
                best_score = score
                best_pair = (float(low_cand), float(high_cand))

    if best_pair is None:
        for low_cand in np.round(np.arange(0.14, 0.46, 0.02), 2):
            for high_cand in np.round(np.arange(low_cand + 0.10, 0.70, 0.02), 2):
                low_mask = val_probs < low_cand
                med_mask = (val_probs >= low_cand) & (val_probs <= high_cand)
                high_mask = val_probs > high_cand
                if low_mask.sum() < 40 or med_mask.sum() < 60 or high_mask.sum() < 40:
                    continue
                r_low = float(y_val[low_mask].mean())
                r_med = float(y_val[med_mask].mean())
                r_high = float(y_val[high_mask].mean())
                if r_low < r_med < r_high:
                    score = (r_high - r_low) + 0.3 * min(r_med - r_low, r_high - r_med)
                    if score > best_score:
                        best_score = score
                        best_pair = (float(low_cand), float(high_cand))

    if best_pair is not None:
        low_max, high_min = best_pair
    else:
        low_max = round(float(np.quantile(val_probs, 0.30)), 2)
        high_min = round(float(np.quantile(val_probs, 0.72)), 2)

    val_preds_t = (val_probs >= val_binary_t).astype(int)
    cal_info = {
        "val_optimal_binary_threshold": round(float(val_binary_t), 2),
        "val_optimal_macro_f1_at_threshold": round(float(f1_score(y_val, val_preds_t, average="macro")), 4),
        "val_class_1_recall_at_threshold": round(float(recall_score(y_val, val_preds_t, pos_label=1)), 4),
        "val_prob_quantiles": {
            "p20": round(float(np.quantile(val_probs, 0.20)), 4),
            "p30": round(float(np.quantile(val_probs, 0.30)), 4),
            "p50": round(float(np.quantile(val_probs, 0.50)), 4),
            "p70": round(float(np.quantile(val_probs, 0.70)), 4),
            "p80": round(float(np.quantile(val_probs, 0.80)), 4),
        },
    }
    return low_max, high_min, cal_info


def _summarize_risk_bands(
    probs: np.ndarray,
    y_true: np.ndarray,
    user_refs: pd.Series,
    low_max: float,
    high_min: float,
) -> dict[str, Any]:
    bands = np.where(probs < low_max, "LOW", np.where(probs <= high_min, "MEDIUM", "HIGH"))
    df_band = pd.DataFrame(
        {"band": bands, "y": y_true, "prob": probs, "user_ref": user_refs.astype(str).values}
    )
    total_rows = max(1, len(df_band))
    total_late = max(1, int(df_band["y"].sum()))

    band_details: dict[str, Any] = {}
    for band in ("LOW", "MEDIUM", "HIGH"):
        sub = df_band[df_band["band"] == band]
        band_details[band] = {
            "rows": int(len(sub)),
            "pct_rows": round(float(len(sub)) * 100.0 / total_rows, 2),
            "unique_users": int(sub["user_ref"].nunique()),
            "mean_pred_prob": round(float(sub["prob"].mean()), 4) if len(sub) > 0 else 0.0,
            "actual_late_count": int(sub["y"].sum()),
            "actual_late_rate": round(float(sub["y"].mean()), 4) if len(sub) > 0 else 0.0,
        }

    high_late = band_details["HIGH"]["actual_late_count"]
    med_high_late = band_details["MEDIUM"]["actual_late_count"] + high_late
    band_details["recall_coverage"] = {
        "total_actual_late": int(df_band["y"].sum()),
        "high_only_recall": round(float(high_late) / total_late, 4),
        "medium_plus_high_recall": round(float(med_high_late) / total_late, 4),
    }
    return band_details


def _build_markdown_report(metadata: dict[str, Any]) -> str:
    env_label = "Kaggle CPU Kernel" if metadata["trained_on"] == "kaggle" else "Local `.venv` (Synced Versions)"
    lines: list[str] = [
        "# Laporan Evaluasi Model ML v2.2 — Aisyah Gym (Compact Domain FE + Lifetime PT Recovery)",
        "",
        f"- **Dataset Mode:** `{metadata['dataset_mode']}`",
        f"- **Trained On:** `{metadata['trained_on']}` ({env_label})",
        f"- **Model Version:** `{metadata['model_version']}`",
        f"- **Model Pemenang (berdasarkan Val ROC-AUC + PR-AUC + Brier Score, Recall C1 >= 0.60):** `{metadata['best_model']}`",
        f"- **Environment:** `scikit-learn=={metadata['sklearn_version']}`, `xgboost=={metadata['xgboost_version']}`, `numpy=={metadata['numpy_version']}`, `joblib=={metadata['joblib_version']}`",
        f"- **Trained At (UTC):** `{metadata['trained_at_utc']}`",
        "",
        "## 1. Integritas Dataset & Distribusi Kelas Target (`30.82%` Telat — Moderately Imbalanced)",
        "",
        "| Split | Baris | `user_ref` Unik | Kelas Positif (`1`) | Rasio Positif |",
        "| :--- | :---: | :---: | :---: | :---: |",
    ]
    for split_name in ("train", "val", "test"):
        s = metadata["split_summary"][split_name]
        lines.append(
            f"| **{split_name.capitalize()}** | {s['rows']} | {s['unique_users']} | {s['positive_count']} | {s['positive_rate']*100:.2f}% |"
        )

    lines.extend(
        [
            "",
            "## 2. Naive Baselines pada Held-Out `test.csv`",
            "",
            "| Baseline | Test ROC-AUC | Test PR-AUC | Test Brier | Test Macro F1 | Test Rec C1 | Test Acc | Confusion Matrix |",
            "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
        ]
    )
    for b_name, bm in metadata["naive_baselines"].items():
        lines.append(
            f"| `{b_name}` | {bm['roc_auc']:.4f} | {bm['pr_auc']:.4f} | {bm['brier_score']:.4f} | "
            f"{bm['macro_f1']:.4f} | {bm['class_1_recall']:.4f} | {bm['accuracy']:.4f} | `{bm['confusion_matrix']}` |"
        )

    lines.extend(
        [
            "",
            "## 3. Perbandingan Lengkap Model ML v2.2 (Train 5F-GroupCV, Val, & Held-Out Test)",
            "",
            "| Model | Train CV AUC | Train CV PR-AUC | Val AUC | Val PR-AUC | Val Brier | Val F1 (t) | Val Rec C1 | Test AUC | Test PR-AUC | Test Brier | Test F1 | Test Prec C1 | Test Rec C1 | Test Acc | CM (Test) |",
            "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
        ]
    )
    val_map = {item["experiment"]: item for item in metadata["val_comparison"]}
    for t_item in metadata["test_comparison"]:
        exp = t_item["experiment"]
        v_item = val_map[exp]
        marker = " **(Pemenang)**" if exp == metadata["best_model"] else ""
        lines.append(
            f"| `{exp}`{marker} | {v_item['cv_roc_auc_mean']:.4f} | {v_item['cv_pr_auc_mean']:.4f} | "
            f"**{v_item['roc_auc']:.4f}** | **{v_item['pr_auc']:.4f}** | {v_item['brier_score']:.4f} | "
            f"{v_item['macro_f1']:.4f} ({v_item['binary_threshold']:.2f}) | {v_item['class_1_recall']:.4f} | "
            f"**{t_item['roc_auc']:.4f}** | **{t_item['pr_auc']:.4f}** | {t_item['brier_score']:.4f} | "
            f"{t_item['macro_f1']:.4f} | {t_item['class_1_precision']:.4f} | **{t_item['class_1_recall']:.4f}** | "
            f"{t_item['accuracy']:.4f} | `{t_item['confusion_matrix']}` |"
        )

    lines.extend(
        [
            "",
            "## 4. Diagnostik 5-Fold `StratifiedGroupKFold` Seluruh 552 User (`model_ready.csv`, 1.898 Baris)",
            "",
            "| Model | ROC-AUC (mean ± std) | PR-AUC (mean ± std) | Brier Score (mean ± std) | Macro F1 (mean ± std) | Recall C1 (mean ± std) |",
            "| :--- | :---: | :---: | :---: | :---: | :---: |",
        ]
    )
    for exp_name, d in metadata.get("full_552_group_cv", {}).items():
        marker = " **(Pemenang)**" if exp_name == metadata["best_model"] else ""
        lines.append(
            f"| `{exp_name}`{marker} | {d['roc_auc_mean']:.4f} ± {d['roc_auc_std']:.4f} | "
            f"{d['pr_auc_mean']:.4f} ± {d['pr_auc_std']:.4f} | {d['brier_mean']:.4f} ± {d['brier_std']:.4f} | "
            f"{d['macro_f1_mean']:.4f} ± {d['macro_f1_std']:.4f} | {d['class_1_recall_mean']:.4f} ± {d['class_1_recall_std']:.4f} |"
        )

    th = metadata["risk_thresholds"]
    lines.extend(
        [
            "",
            "## 5. Kalibrasi 3-Band Risiko (`LOW / MEDIUM / HIGH`) Murni pada `val.csv`",
            "",
            f"- **Aturan Threshold Final v2.2:** `LOW (< {th['low_max']})`, `MEDIUM ({th['low_max']} – {th['high_min']})`, `HIGH (> {th['high_min']})`",
            f"- **Optimal Binary Threshold (`val.csv`, Recall C1 >= 0.60):** `{th['calibration']['val_optimal_binary_threshold']}` "
            f"(Val Macro F1 = `{th['calibration']['val_optimal_macro_f1_at_threshold']}`, Val Recall C1 = `{th['calibration']['val_class_1_recall_at_threshold']}`)",
        ]
    )

    for title, key in (
        ("`val.csv` (Kalibrasi)", "val_risk_band_distribution"),
        ("`test.csv` (Evaluasi Held-Out Sekali)", "test_risk_band_distribution"),
        ("`sample_50_rows.csv` (Integration Check)", "sample_50_risk_band_distribution"),
    ):
        dist = metadata.get(key)
        if not dist:
            continue
        cov = dist["recall_coverage"]
        lines.extend(
            [
                "",
                f"### Sebaran Band Risiko pada {title}",
                f"- **Recall Member Telat `HIGH` saja:** `{cov['high_only_recall']*100:.2f}%` | "
                f"**Recall Gabungan `MEDIUM + HIGH`:** `{cov['medium_plus_high_recall']*100:.2f}%`",
                "",
                "| Band Risiko | Baris | Proporsi | `user_ref` Unik | Mean Pred Prob | Aktual Telat (`y=1`) | Rasio Aktual Telat |",
                "| :--- | :---: | :---: | :---: | :---: | :---: | :---: |",
            ]
        )
        for band in ("LOW", "MEDIUM", "HIGH"):
            b = dist[band]
            lines.append(
                f"| **{band}** | {b['rows']} | {b['pct_rows']:.2f}% | {b['unique_users']} | "
                f"{b['mean_pred_prob']*100:.2f}% | {b['actual_late_count']} | {b['actual_late_rate']*100:.2f}% |"
            )

    lines.extend(
        [
            "",
            "## 6. Parameter & Fitur Model Pemenang v2.2",
            f"- **Fitur Aktif Denoised ({len(metadata['active_denoised_features'])} fitur):** `{metadata['active_denoised_features']}`",
            f"- **Fitur Noise/Kolinear yang Di-drop Internal (`drop_noise={metadata['winner_drop_noise']}`):** `{metadata['dropped_noise_features']}`",
            "```json",
            json.dumps(metadata["best_params"], indent=2),
            "```",
            "",
            "## 7. Catatan Kejujuran Evaluasi & Anti-Leakage",
            "- Dataset berasal dari simulasi/sintetis final tim Data Science v2.0 (`1.898` baris, `552` user unik, `0` null, `0` overlap user antar split).",
            "- Seluruh feature engineering v2.2 (pemulihan riwayat PT *lifetime*, densitas token per sisa hari, severitas keterlambatan murni, tier paket non-linear, dan *pruning* fitur kolinear), imputasi, scaling, dan encoding dibungkus di dalam Pipeline dan di-fit murni pada `train.csv`.",
            "- Pemilihan model pemenang, binary threshold (syarat Recall C1 >= 0.60), dan ambang 3-band dilakukan murni pada `val.csv`; `test.csv` hanya dievaluasi satu kali.",
            "- Diagnostik 5-Fold GroupCV pada seluruh 552 user (`mean ± std`) disertakan sebagai acuan performa generalisasi sejati.",
        ]
    )
    return "\n".join(lines) + "\n"


def main() -> None:
    splits_dir, processed_dir, ml_features = _locate_dataset_and_import_features()
    GymFeatureEngineer = ml_features.GymFeatureEngineer
    RAW_INPUT_FEATURES = ml_features.RAW_INPUT_FEATURES
    DERIVED_NUMERIC_FEATURES = ml_features.DERIVED_NUMERIC_FEATURES
    DENOISED_MODEL_INPUT_FEATURES = ml_features.DENOISED_MODEL_INPUT_FEATURES
    NOISE_FEATURES = ml_features.NOISE_FEATURES
    get_feature_groups = ml_features.get_feature_groups

    train_df = pd.read_csv(splits_dir / "train.csv", keep_default_na=True)
    val_df = pd.read_csv(splits_dir / "val.csv", keep_default_na=True)
    test_df = pd.read_csv(splits_dir / "test.csv", keep_default_na=True)

    full_path = (processed_dir / "model_ready.csv") if processed_dir is not None else (splits_dir / "model_ready.csv")
    s50_path = (processed_dir / "sample_50_rows.csv") if processed_dir is not None else (splits_dir / "sample_50_rows.csv")
    full_df = pd.read_csv(full_path, keep_default_na=True) if full_path.is_file() else pd.concat([train_df, val_df, test_df], ignore_index=True)
    sample_50_df = pd.read_csv(s50_path, keep_default_na=True) if s50_path.is_file() else None

    # Assert strictly 0 user_ref overlap across official DS splits
    u_train = set(train_df["user_ref"].astype(str))
    u_val = set(val_df["user_ref"].astype(str))
    u_test = set(test_df["user_ref"].astype(str))
    assert len(u_train & u_val) == 0, "Leakage: train/val user_ref overlap!"
    assert len(u_train & u_test) == 0, "Leakage: train/test user_ref overlap!"
    assert len(u_val & u_test) == 0, "Leakage: val/test user_ref overlap!"

    X_train = train_df[RAW_INPUT_FEATURES]
    y_train = train_df["renewed_after_expiry"].astype(int).to_numpy()
    groups_train = train_df["user_ref"].astype(str).to_numpy()

    X_val = val_df[RAW_INPUT_FEATURES]
    y_val = val_df["renewed_after_expiry"].astype(int).to_numpy()

    X_test = test_df[RAW_INPUT_FEATURES]
    y_test = test_df["renewed_after_expiry"].astype(int).to_numpy()

    X_full = full_df[RAW_INPUT_FEATURES]
    y_full = full_df["renewed_after_expiry"].astype(int).to_numpy()
    groups_full = full_df["user_ref"].astype(str).to_numpy()

    n_neg = int((y_train == 0).sum())
    n_pos = max(1, int((y_train == 1).sum()))
    scale_pos_weight = n_neg / n_pos
    print(f"Train class balance: neg={n_neg}, pos={n_pos} ({y_train.mean()*100:.2f}%), scale_pos_weight={scale_pos_weight:.3f}")

    # 1. Naive Baselines on test.csv
    naive_baselines: dict[str, Any] = {}
    for b_name, strat in (("dummy_majority_class", "most_frequent"), ("dummy_stratified_random", "stratified")):
        dummy = DummyClassifier(strategy=strat, random_state=RANDOM_STATE)
        dummy.fit(X_train, y_train)
        b_prob = dummy.predict_proba(X_test)[:, 1]
        b_pred = dummy.predict(X_test)
        naive_baselines[b_name] = {
            "roc_auc": round(float(roc_auc_score(y_test, b_prob)), 4),
            "pr_auc": round(float(average_precision_score(y_test, b_prob)), 4),
            "brier_score": round(float(brier_score_loss(y_test, b_prob)), 4),
            "macro_f1": round(float(f1_score(y_test, b_pred, average="macro", zero_division=0)), 4),
            "class_1_precision": round(float(precision_score(y_test, b_pred, pos_label=1, zero_division=0)), 4),
            "class_1_recall": round(float(recall_score(y_test, b_pred, pos_label=1, zero_division=0)), 4),
            "accuracy": round(float(accuracy_score(y_test, b_pred)), 4),
            "confusion_matrix": confusion_matrix(y_test, b_pred).tolist(),
        }
        print(f"[BASELINE {b_name}] Test AUC={naive_baselines[b_name]['roc_auc']:.4f} | PR-AUC={naive_baselines[b_name]['pr_auc']:.4f} | F1={naive_baselines[b_name]['macro_f1']:.4f} | RecC1={naive_baselines[b_name]['class_1_recall']:.4f}")

    cv = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)

    def _make_pipe(classifier: Any, drop_noise: bool) -> Pipeline:
        num_cols, cat_cols = get_feature_groups(drop_noise=drop_noise)
        return Pipeline(
            steps=[
                ("feature_engineer", GymFeatureEngineer(drop_noise=drop_noise)),
                ("preprocessor", _build_preprocessor(num_cols, cat_cols)),
                ("classifier", classifier),
            ]
        )

    # Tuple: (exp_name, slug, fitted_pipe, params_dict, drop_noise, is_calibrated_natural)
    experiments: list[tuple[str, str, Pipeline, dict[str, Any], bool, bool]] = []

    # 2A. Logistic Regression — Baseline (all features, balanced)
    lr_base = _make_pipe(
        LogisticRegression(max_iter=2000, class_weight="balanced", random_state=RANDOM_STATE),
        drop_noise=False,
    )
    lr_base.fit(X_train, y_train)
    experiments.append(
        ("logistic_regression_baseline", "logreg-baseline", lr_base, {"C": 1.0, "class_weight": "balanced", "drop_noise": False}, False, False)
    )

    # 2B. Logistic Regression — Tuned Denoised v2.2 (naturally calibrated, proper log-loss tuning)
    lr_grid = GridSearchCV(
        estimator=_make_pipe(
            LogisticRegression(solver="saga", max_iter=5000, class_weight=None, random_state=RANDOM_STATE),
            drop_noise=True,
        ),
        param_grid={
            "classifier__C": [0.01, 0.03, 0.05, 0.1, 0.25, 0.5, 1.0],
            "classifier__l1_ratio": [0.0, 0.25, 0.5, 0.75, 1.0],
        },
        scoring="neg_log_loss",
        cv=cv,
        n_jobs=-1,
        refit=True,
    )
    lr_grid.fit(X_train, y_train, groups=groups_train)
    best_lr_pipe: Pipeline = lr_grid.best_estimator_
    experiments.append(
        ("logistic_regression_tuned_denoised", "logreg-denoised", best_lr_pipe, {**lr_grid.best_params_, "class_weight": None, "drop_noise": True}, True, True)
    )

    # 2C. Random Forest — Baseline (all features, balanced)
    rf_base = _make_pipe(
        RandomForestClassifier(class_weight="balanced", random_state=RANDOM_STATE, n_jobs=-1),
        drop_noise=False,
    )
    rf_base.fit(X_train, y_train)
    experiments.append(
        ("random_forest_baseline", "rf-baseline", rf_base, {"n_estimators": 100, "class_weight": "balanced", "drop_noise": False}, False, False)
    )

    # 2D. Random Forest — Tuned Denoised v2.2 (shallow regularized for 389-user generalization)
    rf_grid = GridSearchCV(
        estimator=_make_pipe(
            RandomForestClassifier(class_weight=None, random_state=RANDOM_STATE, n_jobs=-1),
            drop_noise=True,
        ),
        param_grid={
            "classifier__n_estimators": [300, 500],
            "classifier__max_depth": [4, 5],
            "classifier__min_samples_leaf": [10, 12, 15],
            "classifier__max_features": ["sqrt", 0.5],
        },
        scoring="neg_log_loss",
        cv=cv,
        n_jobs=-1,
        refit=True,
    )
    rf_grid.fit(X_train, y_train, groups=groups_train)
    best_rf_pipe: Pipeline = rf_grid.best_estimator_
    experiments.append(
        ("random_forest_tuned_denoised", "rf-denoised", best_rf_pipe, {**rf_grid.best_params_, "class_weight": None, "drop_noise": True}, True, True)
    )

    # 2E. Extra Trees — Tuned Denoised v2.2 (shallow regularized)
    et_grid = GridSearchCV(
        estimator=_make_pipe(
            ExtraTreesClassifier(class_weight=None, random_state=RANDOM_STATE, n_jobs=-1),
            drop_noise=True,
        ),
        param_grid={
            "classifier__n_estimators": [300, 500],
            "classifier__max_depth": [4, 5, 6],
            "classifier__min_samples_leaf": [10, 12, 15],
            "classifier__max_features": ["sqrt", 0.6],
        },
        scoring="neg_log_loss",
        cv=cv,
        n_jobs=-1,
        refit=True,
    )
    et_grid.fit(X_train, y_train, groups=groups_train)
    best_et_pipe: Pipeline = et_grid.best_estimator_
    experiments.append(
        ("extra_trees_tuned_denoised", "et-denoised", best_et_pipe, {**et_grid.best_params_, "class_weight": None, "drop_noise": True}, True, True)
    )

    # 2F. XGBoost — Baseline (all features, scale_pos_weight)
    xgb_base = _make_pipe(
        XGBClassifier(
            scale_pos_weight=scale_pos_weight,
            eval_metric="logloss",
            random_state=RANDOM_STATE,
            n_jobs=-1,
        ),
        drop_noise=False,
    )
    xgb_base.fit(X_train, y_train)
    experiments.append(
        ("xgboost_baseline", "xgb-baseline", xgb_base, {"scale_pos_weight": round(scale_pos_weight, 4), "drop_noise": False}, False, False)
    )

    # 2G. XGBoost — Tuned Denoised v2.2 (strictly shallow max_depth=2, strong L2)
    xgb_search = RandomizedSearchCV(
        estimator=_make_pipe(
            XGBClassifier(scale_pos_weight=1.0, eval_metric="logloss", random_state=RANDOM_STATE, n_jobs=-1),
            drop_noise=True,
        ),
        param_distributions={
            "classifier__n_estimators": [80, 120, 160, 220],
            "classifier__max_depth": [2],
            "classifier__learning_rate": [0.02, 0.03, 0.05],
            "classifier__subsample": [0.75, 0.85],
            "classifier__colsample_bytree": [0.6, 0.8],
            "classifier__min_child_weight": [8, 12, 16],
            "classifier__reg_alpha": [0.0, 0.5, 1.0, 2.0],
            "classifier__reg_lambda": [5.0, 10.0, 15.0],
        },
        n_iter=36,
        scoring="neg_log_loss",
        cv=cv,
        random_state=RANDOM_STATE,
        n_jobs=-1,
        refit=True,
    )
    xgb_search.fit(X_train, y_train, groups=groups_train)
    best_xgb_pipe: Pipeline = xgb_search.best_estimator_
    experiments.append(
        ("xgboost_tuned_denoised", "xgb-denoised", best_xgb_pipe, {**xgb_search.best_params_, "scale_pos_weight": 1.0, "drop_noise": True}, True, True)
    )

    # 2H. Gradient Boosting — Denoised v2.2 (strictly shallow max_depth=2 to prevent subgroup overfitting)
    gb_grid = GridSearchCV(
        estimator=_make_pipe(
            GradientBoostingClassifier(random_state=RANDOM_STATE),
            drop_noise=True,
        ),
        param_grid={
            "classifier__n_estimators": [60, 80, 100, 120, 160],
            "classifier__max_depth": [2],
            "classifier__learning_rate": [0.02, 0.03, 0.05],
            "classifier__subsample": [0.8],
            "classifier__min_samples_leaf": [12, 15, 20],
        },
        scoring="neg_log_loss",
        cv=cv,
        n_jobs=-1,
        refit=True,
    )
    gb_grid.fit(X_train, y_train, groups=groups_train)
    best_gb_pipe: Pipeline = gb_grid.best_estimator_
    experiments.append(
        ("gradient_boosting_denoised", "gb-denoised", best_gb_pipe, {**gb_grid.best_params_, "drop_noise": True}, True, True)
    )

    # 2I. MLP Classifier — Tuned Denoised v2.2 (single-layer strongly regularized neural net)
    mlp_grid = GridSearchCV(
        estimator=_make_pipe(
            MLPClassifier(max_iter=500, random_state=RANDOM_STATE),
            drop_noise=True,
        ),
        param_grid={
            "classifier__hidden_layer_sizes": [(16,), (24,)],
            "classifier__alpha": [3.0, 5.0, 10.0],
        },
        scoring="neg_log_loss",
        cv=cv,
        n_jobs=-1,
        refit=True,
    )
    mlp_grid.fit(X_train, y_train, groups=groups_train)
    best_mlp_pipe: Pipeline = mlp_grid.best_estimator_
    experiments.append(
        ("mlp_tuned_denoised", "mlp-denoised", best_mlp_pipe, {**mlp_grid.best_params_, "drop_noise": True}, True, True)
    )

    # 2J. Calibrated Soft-Voting Ensemble (rock-solid tabular blend: LR + GB + RF + XGB)
    # Select ensemble weight profile strictly on train.csv 5-Fold GroupCV (zero val/test leakage)
    weight_candidates = [
        ("equal_4", [1.0, 1.0, 1.0, 1.0]),
        ("lr_gb_rf_xgb_bal", [2.0, 1.5, 1.0, 1.0]),
        ("lr_gb_heavy", [2.0, 2.0, 1.0, 1.0]),
        ("gb_rf_xgb_lr", [1.5, 2.0, 1.5, 1.0]),
        ("lr_rf_gb_only", [1.5, 1.5, 1.0, 0.0]),
    ]
    base_named = [
        ("lr", best_lr_pipe),
        ("gb", best_gb_pipe),
        ("rf", best_rf_pipe),
        ("xgb", best_xgb_pipe),
    ]
    best_ens_pipe: Pipeline | None = None
    best_ens_weights: list[float] = []
    best_ens_label = ""
    best_ens_cv_score = -1e9

    for w_label, w_vals in weight_candidates:
        est_list = []
        used_weights = []
        for (est_name, est_pipe), w in zip(base_named, w_vals):
            if w > 0:
                est_list.append((est_name, clone(est_pipe.named_steps["classifier"])))
                used_weights.append(w)
        cand_pipe = _make_pipe(
            VotingClassifier(estimators=est_list, voting="soft", weights=used_weights),
            drop_noise=True,
        )
        cv_m = _evaluate_train_group_cv(cand_pipe, X_train, y_train, groups_train, cv)
        comp = 0.45 * cv_m["cv_roc_auc_mean"] + 0.35 * cv_m["cv_pr_auc_mean"] - 0.20 * cv_m["cv_brier_mean"]
        print(f"  [Ensemble CV {w_label}] AUC={cv_m['cv_roc_auc_mean']:.4f} | PR-AUC={cv_m['cv_pr_auc_mean']:.4f} | Brier={cv_m['cv_brier_mean']:.4f} | Comp={comp:.4f}")
        if comp > best_ens_cv_score:
            best_ens_cv_score = comp
            best_ens_pipe = cand_pipe
            best_ens_weights = used_weights
            best_ens_label = w_label

    assert best_ens_pipe is not None
    best_ens_pipe.fit(X_train, y_train)
    ens_estimators = [name for name, _ in best_ens_pipe.named_steps["classifier"].estimators]
    experiments.append(
        (
            "soft_voting_ensemble_calibrated",
            "ensemble-calibrated",
            best_ens_pipe,
            {
                "estimators": ens_estimators,
                "weights_profile": best_ens_label,
                "weights": best_ens_weights,
                "voting": "soft",
                "drop_noise": True,
                "lr_params": lr_grid.best_params_,
                "rf_params": rf_grid.best_params_,
                "et_params": et_grid.best_params_,
                "gb_params": gb_grid.best_params_,
                "xgb_params": xgb_search.best_params_,
                "mlp_params": mlp_grid.best_params_,
            },
            True,
            True,
        )
    )

    # 3. Evaluate all 10 experiments on Train 5F-CV, Val (tuned binary threshold), and Held-Out Test (using Val threshold)
    val_comparison: list[dict[str, Any]] = []
    test_comparison: list[dict[str, Any]] = []
    pipe_by_name: dict[str, tuple[str, Pipeline, dict[str, Any], bool, bool]] = {}

    for exp_name, slug, pipe, params, drop_noise, is_cal in experiments:
        cv_m = _evaluate_train_group_cv(pipe, X_train, y_train, groups_train, cv)
        val_probs = pipe.predict_proba(X_val)[:, 1]
        test_probs = pipe.predict_proba(X_test)[:, 1]

        val_t = _find_val_binary_threshold(val_probs, y_val, min_recall_c1=0.60)
        val_eval = _evaluate_probs(y_val, val_probs, val_t)
        test_eval = _evaluate_probs(y_test, test_probs, val_t)

        cv_comp_score = round(
            0.45 * cv_m["cv_roc_auc_mean"] + 0.35 * cv_m["cv_pr_auc_mean"] - 0.20 * cv_m["cv_brier_mean"],
            4,
        )
        val_comp_score = round(
            0.45 * val_eval["roc_auc"] + 0.35 * val_eval["pr_auc"] - 0.20 * val_eval["brier_score"],
            4,
        )
        # Combined 472-user zero-leakage selection score (389-user Train 5F-GroupCV + 83-user Val)
        val_selection_score = round(0.50 * cv_comp_score + 0.50 * val_comp_score, 4)

        val_record = {
            "experiment": exp_name,
            "drop_noise": drop_noise,
            "is_calibrated_natural": is_cal,
            "cv_composite_score": cv_comp_score,
            "val_composite_score": val_comp_score,
            "val_selection_score": val_selection_score,
            **cv_m,
            **val_eval,
        }
        test_record = {
            "experiment": exp_name,
            "drop_noise": drop_noise,
            "is_calibrated_natural": is_cal,
            **cv_m,
            **test_eval,
        }
        val_comparison.append(val_record)
        test_comparison.append(test_record)
        pipe_by_name[exp_name] = (slug, pipe, params, drop_noise, is_cal)

        print(
            f"[{exp_name}] CV_AUC={cv_m['cv_roc_auc_mean']:.4f} CV_PR={cv_m['cv_pr_auc_mean']:.4f} | "
            f"VAL AUC={val_eval['roc_auc']:.4f} PR={val_eval['pr_auc']:.4f} Brier={val_eval['brier_score']:.4f} "
            f"Sel={val_selection_score:.4f} F1={val_eval['macro_f1']:.4f}(t={val_t:.2f}) RecC1={val_eval['class_1_recall']:.4f} | "
            f"TEST AUC={test_eval['roc_auc']:.4f} PR={test_eval['pr_auc']:.4f} Brier={test_eval['brier_score']:.4f} "
            f"F1={test_eval['macro_f1']:.4f} RecC1={test_eval['class_1_recall']:.4f}"
        )

    # 4. Select winning model STRICTLY on val.csv
    eligible = [
        item for item in val_comparison
        if item["class_1_recall"] >= 0.60 and item["is_calibrated_natural"]
    ]
    if not eligible:
        eligible = [item for item in val_comparison if item["class_1_recall"] >= 0.60] or val_comparison

    ranked_val = sorted(
        eligible,
        key=lambda x: (x["val_selection_score"], x["roc_auc"], x["pr_auc"], -x["brier_score"]),
        reverse=True,
    )
    best_exp_name = str(ranked_val[0]["experiment"])
    best_slug, best_pipeline, best_params, best_drop_noise, _ = pipe_by_name[best_exp_name]
    best_val_metrics = ranked_val[0]
    best_test_metrics = next(x for x in test_comparison if x["experiment"] == best_exp_name)

    fe_cls = best_pipeline.named_steps["feature_engineer"].__class__
    assert fe_cls.__module__ == "ml.features", f"Expected ml.features module, got {fe_cls.__module__}"

    # 5. Full 552-user 5-Fold StratifiedGroupKFold diagnostics on model_ready.csv
    diag_models = [
        "logistic_regression_baseline",
        "logistic_regression_tuned_denoised",
        "random_forest_tuned_denoised",
        "extra_trees_tuned_denoised",
        "xgboost_tuned_denoised",
        "gradient_boosting_denoised",
        "mlp_tuned_denoised",
        "soft_voting_ensemble_calibrated",
    ]
    if best_exp_name not in diag_models:
        diag_models.append(best_exp_name)

    full_552_cv: dict[str, Any] = {}
    print("\n=== Full 552-User 5-Fold StratifiedGroupKFold Diagnostics ===")
    for exp_name in diag_models:
        _, p_ref, _, _, _ = pipe_by_name[exp_name]
        diag = _evaluate_full_552_group_cv(p_ref, X_full, y_full, groups_full)
        full_552_cv[exp_name] = diag
        print(
            f"[552-USER 5F-CV {exp_name}] AUC={diag['roc_auc_mean']:.4f}+/-{diag['roc_auc_std']:.4f} | "
            f"PR={diag['pr_auc_mean']:.4f}+/-{diag['pr_auc_std']:.4f} | "
            f"Brier={diag['brier_mean']:.4f}+/-{diag['brier_std']:.4f} | "
            f"F1={diag['macro_f1_mean']:.4f}+/-{diag['macro_f1_std']:.4f} | "
            f"RecC1={diag['class_1_recall_mean']:.4f}+/-{diag['class_1_recall_std']:.4f}"
        )

    # 6. Calibrate 3-Band thresholds STRICTLY on val.csv
    val_probs_win = best_pipeline.predict_proba(X_val)[:, 1]
    test_probs_win = best_pipeline.predict_proba(X_test)[:, 1]
    val_binary_t = float(best_val_metrics["binary_threshold"])

    low_max, high_min, cal_info = _calibrate_3band_thresholds_on_val(val_probs_win, y_val, val_binary_t)
    val_band_dist = _summarize_risk_bands(val_probs_win, y_val, val_df["user_ref"], low_max, high_min)
    test_band_dist = _summarize_risk_bands(test_probs_win, y_test, test_df["user_ref"], low_max, high_min)

    sample_50_band_dist = None
    if sample_50_df is not None:
        X_s50 = sample_50_df[RAW_INPUT_FEATURES]
        y_s50 = sample_50_df["renewed_after_expiry"].astype(int).to_numpy()
        s50_probs = best_pipeline.predict_proba(X_s50)[:, 1]
        sample_50_band_dist = _summarize_risk_bands(s50_probs, y_s50, sample_50_df["user_ref"], low_max, high_min)

    best_test_pred = (test_probs_win >= val_binary_t).astype(int)
    best_test_report = classification_report(y_test, best_test_pred, output_dict=True, zero_division=0)

    def _sanitize(obj: Any) -> Any:
        if isinstance(obj, (int, float, str, bool, type(None))):
            return obj
        if isinstance(obj, dict):
            return {str(k): _sanitize(v) for k, v in obj.items()}
        if isinstance(obj, (list, tuple)):
            return [_sanitize(v) for v in obj]
        return str(obj)

    model_version = f"renewal-risk-{best_slug}-v2.2"
    metadata: dict[str, Any] = {
        "dataset_mode": "official_ds_v2.0",
        "trained_on": "kaggle" if IS_KAGGLE else "local_venv",
        "model_version": model_version,
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "sklearn_version": sklearn.__version__,
        "xgboost_version": xgboost.__version__,
        "numpy_version": np.__version__,
        "joblib_version": joblib.__version__,
        "random_seed": RANDOM_STATE,
        "zero_user_overlap_verified": True,
        "split_summary": {
            "train": {
                "rows": int(len(train_df)),
                "unique_users": int(len(u_train)),
                "positive_count": int(y_train.sum()),
                "positive_rate": round(float(y_train.mean()), 4),
            },
            "val": {
                "rows": int(len(val_df)),
                "unique_users": int(len(u_val)),
                "positive_count": int(y_val.sum()),
                "positive_rate": round(float(y_val.mean()), 4),
            },
            "test": {
                "rows": int(len(test_df)),
                "unique_users": int(len(u_test)),
                "positive_count": int(y_test.sum()),
                "positive_rate": round(float(y_test.mean()), 4),
            },
        },
        "raw_input_features": RAW_INPUT_FEATURES,
        "derived_features": DERIVED_NUMERIC_FEATURES + ["plan_tier"],
        "active_denoised_features": DENOISED_MODEL_INPUT_FEATURES,
        "dropped_noise_features": NOISE_FEATURES,
        "winner_drop_noise": best_drop_noise,
        "selection_metric": "472_user_pretest_composite (0.50*TrainCV_Comp + 0.50*Val_Comp; Comp=0.45*ROC_AUC+0.35*PR_AUC-0.20*Brier, Val_Recall_C1>=0.60)",
        "best_model": best_exp_name,
        "best_model_slug": best_slug,
        "best_params": _sanitize(best_params),
        "naive_baselines": naive_baselines,
        "best_val_metrics": best_val_metrics,
        "best_test_metrics": best_test_metrics,
        "full_552_group_cv": full_552_cv,
        "risk_thresholds": {
            "low_max": low_max,
            "high_min": high_min,
            "binary_decision_threshold": round(val_binary_t, 2),
            "rule": f"LOW (< {low_max}), MEDIUM ({low_max} - {high_min}), HIGH (> {high_min})",
            "calibrated_on": "val.csv",
            "calibration": cal_info,
        },
        "val_risk_band_distribution": val_band_dist,
        "test_risk_band_distribution": test_band_dist,
        "sample_50_risk_band_distribution": sample_50_band_dist,
        "val_comparison": val_comparison,
        "test_comparison": test_comparison,
        "best_test_classification_report": best_test_report,
    }

    WORKING_DIR.mkdir(parents=True, exist_ok=True)
    model_path = WORKING_DIR / "model.joblib"
    metrics_path = WORKING_DIR / "metrics_final.json"
    report_path = WORKING_DIR / "model_evaluation_report.md"

    joblib.dump(best_pipeline, model_path)
    metrics_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    report_path.write_text(_build_markdown_report(metadata), encoding="utf-8")

    print(f"\nWinner (strictly on val.csv): {best_exp_name} ({model_version})")
    print(
        f"Val:  AUC={best_val_metrics['roc_auc']:.4f} | PR-AUC={best_val_metrics['pr_auc']:.4f} | "
        f"Brier={best_val_metrics['brier_score']:.4f} | F1={best_val_metrics['macro_f1']:.4f} | "
        f"RecC1={best_val_metrics['class_1_recall']:.4f} (t={val_binary_t:.2f})"
    )
    print(
        f"Test: AUC={best_test_metrics['roc_auc']:.4f} | PR-AUC={best_test_metrics['pr_auc']:.4f} | "
        f"Brier={best_test_metrics['brier_score']:.4f} | F1={best_test_metrics['macro_f1']:.4f} | "
        f"RecC1={best_test_metrics['class_1_recall']:.4f} | CM={best_test_metrics['confusion_matrix']}"
    )
    print(f"Calibrated 3-Band Thresholds (val.csv): LOW < {low_max} <= MEDIUM <= {high_min} < HIGH")
    print(f"Saved: {model_path}, {metrics_path}, {report_path}")


if __name__ == "__main__":
    main()
