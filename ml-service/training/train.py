"""Train the 28-label GoEmotions (simplified) TF-IDF + One-vs-Rest baseline.

Downloads official GoEmotions simplified splits (train/dev/test), trains a
multi-label TF-IDF + One-vs-Rest Logistic Regression classifier across all 28
labels, tunes per-label probability thresholds on dev.tsv only, and saves the
artifacts without touching the legacy emotion_model.pkl / tfidf_vectorizer.pkl.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import requests
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from sklearn.multiclass import OneVsRestClassifier

BASE_DIR = Path(__file__).resolve().parent.parent
APP_DIR = BASE_DIR / "app"
CACHE_DIR = BASE_DIR / "training" / ".cache" / "goemotions"

sys.path.insert(0, str(BASE_DIR))
from app.labels import GOEMOTIONS_LABELS  # noqa: E402

GOEMOTIONS_BASE_URL = (
    "https://raw.githubusercontent.com/google-research/google-research/master/goemotions/data/"
)
MODEL_VERSION = "mm-goemotions-ovr-1.0"


def ensure_goemotions_files(cache_dir: Path = CACHE_DIR) -> None:
    cache_dir.mkdir(parents=True, exist_ok=True)
    for filename in ("emotions.txt", "train.tsv", "dev.tsv", "test.tsv"):
        dest = cache_dir / filename
        if dest.exists() and dest.stat().st_size > 0:
            continue
        url = GOEMOTIONS_BASE_URL + filename
        print(f"Downloading {url} -> {dest}")
        resp = requests.get(url, timeout=60)
        resp.raise_for_status()
        dest.write_bytes(resp.content)


def load_goemotions_split(tsv_path: Path, num_labels: int = 28) -> tuple[list[str], np.ndarray]:
    df = pd.read_csv(
        tsv_path,
        sep="\t",
        header=None,
        names=["text", "label_ids", "comment_id"],
        keep_default_na=False,
    )
    texts = df["text"].astype(str).tolist()
    y = np.zeros((len(df), num_labels), dtype=np.int8)
    for row_idx, raw_ids in enumerate(df["label_ids"].astype(str)):
        for part in raw_ids.split(","):
            part = part.strip()
            if part.isdigit():
                idx = int(part)
                if 0 <= idx < num_labels:
                    y[row_idx, idx] = 1
    return texts, y


def tune_thresholds(
    y_val: np.ndarray,
    val_probs: np.ndarray,
    labels: list[str],
) -> dict[str, float]:
    """Select per-label F1-maximizing thresholds on validation data only."""
    grid = np.round(np.arange(0.04, 0.62, 0.02), 3)
    thresholds: dict[str, float] = {}
    for col, label in enumerate(labels):
        y_true = y_val[:, col]
        probs = val_probs[:, col]
        if y_true.sum() == 0:
            thresholds[label] = 0.40
            continue
        best_thr = 0.40
        best_f1 = -1.0
        for thr in grid:
            preds = (probs >= thr).astype(int)
            score = f1_score(y_true, preds, zero_division=0)
            if score > best_f1:
                best_f1 = score
                best_thr = float(thr)
        thresholds[label] = round(best_thr, 3)
    return thresholds


def train_and_save(c_value: float = 2.0, max_features: int = 35000) -> dict:
    ensure_goemotions_files()

    emotions_txt = (CACHE_DIR / "emotions.txt").read_text(encoding="utf-8").splitlines()
    if [e.strip() for e in emotions_txt if e.strip()] != GOEMOTIONS_LABELS:
        raise RuntimeError("Downloaded emotions.txt label order does not match GOEMOTIONS_LABELS")

    X_train, y_train = load_goemotions_split(CACHE_DIR / "train.tsv")
    X_val, y_val = load_goemotions_split(CACHE_DIR / "dev.tsv")
    X_test, y_test = load_goemotions_split(CACHE_DIR / "test.tsv")

    print(f"Loaded GoEmotions simplified: train={len(X_train)}, dev={len(X_val)}, test={len(X_test)}")

    # Keep punctuation and negation words (e.g. "not", "n't", "never", "!")
    vectorizer = TfidfVectorizer(
        max_features=max_features,
        ngram_range=(1, 2),
        min_df=2,
        sublinear_tf=True,
        lowercase=True,
        token_pattern=r"(?u)\b\w+\b|[!?.,']",
        dtype=np.float32,
    )
    X_train_vec = vectorizer.fit_transform(X_train)
    X_val_vec = vectorizer.transform(X_val)
    X_test_vec = vectorizer.transform(X_test)

    clf = OneVsRestClassifier(
        LogisticRegression(
            max_iter=1000,
            C=c_value,
            solver="lbfgs",
            random_state=42,
        ),
        n_jobs=-1,
    )
    clf.fit(X_train_vec, y_train)

    # Compact estimator weights to float32 to keep artifact size small
    for est in clf.estimators_:
        if hasattr(est, "coef_"):
            est.coef_ = est.coef_.astype(np.float32)
        if hasattr(est, "intercept_"):
            est.intercept_ = est.intercept_.astype(np.float32)

    val_probs = clf.predict_proba(X_val_vec)
    thresholds = tune_thresholds(y_val, val_probs, GOEMOTIONS_LABELS)
    thr_vec = np.array([thresholds[lbl] for lbl in GOEMOTIONS_LABELS], dtype=np.float32)

    val_pred = (val_probs >= thr_vec).astype(int)
    val_macro = f1_score(y_val, val_pred, average="macro", zero_division=0)
    val_micro = f1_score(y_val, val_pred, average="micro", zero_division=0)

    test_probs = clf.predict_proba(X_test_vec)
    test_pred = (test_probs >= thr_vec).astype(int)
    test_macro = f1_score(y_test, test_pred, average="macro", zero_division=0)
    test_micro = f1_score(y_test, test_pred, average="micro", zero_division=0)

    print(f"Validation Macro-F1={val_macro:.4f}, Micro-F1={val_micro:.4f}")
    print(f"Test       Macro-F1={test_macro:.4f}, Micro-F1={test_micro:.4f}")

    APP_DIR.mkdir(parents=True, exist_ok=True)
    model_path = APP_DIR / "goemotions_ovr_model.joblib"
    vec_path = APP_DIR / "goemotions_vectorizer.joblib"
    thr_path = APP_DIR / "goemotions_thresholds.json"
    meta_path = APP_DIR / "goemotions_metadata.json"

    joblib.dump(clf, model_path, compress=3)
    joblib.dump(vectorizer, vec_path, compress=3)
    thr_path.write_text(json.dumps(thresholds, indent=2) + "\n", encoding="utf-8")
    meta = {
        "modelVersion": MODEL_VERSION,
        "dataset": "google-research/goemotions (simplified)",
        "labels": GOEMOTIONS_LABELS,
        "trainSamples": len(X_train),
        "valSamples": len(X_val),
        "testSamples": len(X_test),
        "valMacroF1": round(float(val_macro), 4),
        "valMicroF1": round(float(val_micro), 4),
        "testMacroF1": round(float(test_macro), 4),
        "testMicroF1": round(float(test_micro), 4),
    }
    meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")

    print("Saved artifacts:")
    for p in (model_path, vec_path, thr_path, meta_path):
        print(f"  {p.name}: {p.stat().st_size / 1024:.1f} KB")
    return meta


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--c", type=float, default=2.0)
    parser.add_argument("--max-features", type=int, default=35000)
    args = parser.parse_args()
    train_and_save(c_value=args.c, max_features=args.max_features)
