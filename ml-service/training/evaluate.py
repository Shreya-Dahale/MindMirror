"""Evaluate the 28-label GoEmotions model on held-out test sets.

Reports macro F1, micro F1, per-label precision/recall/F1, and sample failure
examples separately for GoEmotions test.tsv and MindMirror fictional/synthetic
journal sentences.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import classification_report, f1_score

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent
APP_DIR = BASE_DIR / "app"
CACHE_DIR = BASE_DIR / "training" / ".cache" / "goemotions"

sys.path.insert(0, str(BASE_DIR))
from app.labels import GOEMOTIONS_LABELS  # noqa: E402
from training.train import ensure_goemotions_files, load_goemotions_split  # noqa: E402


def evaluate_split(
    name: str,
    texts: list[str],
    y_true: np.ndarray,
    model,
    vectorizer,
    thresholds: dict[str, float],
    max_failures: int = 5,
) -> dict:
    X_vec = vectorizer.transform(texts)
    probs = model.predict_proba(X_vec)
    thr_vec = np.array([thresholds[lbl] for lbl in GOEMOTIONS_LABELS], dtype=np.float32)
    y_pred = (probs >= thr_vec).astype(int)

    macro_f1 = float(f1_score(y_true, y_pred, average="macro", zero_division=0))
    micro_f1 = float(f1_score(y_true, y_pred, average="micro", zero_division=0))

    print(f"\n========== {name} ==========")
    print(f"Samples: {len(texts)}")
    print(f"Macro F1: {macro_f1:.4f}")
    print(f"Micro F1: {micro_f1:.4f}")
    print(
        classification_report(
            y_true,
            y_pred,
            target_names=GOEMOTIONS_LABELS,
            zero_division=0,
        )
    )

    failures = []
    for idx in range(len(texts)):
        if not np.array_equal(y_true[idx], y_pred[idx]):
            true_lbls = [GOEMOTIONS_LABELS[j] for j in range(len(GOEMOTIONS_LABELS)) if y_true[idx, j] == 1]
            pred_lbls = [GOEMOTIONS_LABELS[j] for j in range(len(GOEMOTIONS_LABELS)) if y_pred[idx, j] == 1]
            failures.append({"text": texts[idx], "true": true_lbls, "pred": pred_lbls})
            if len(failures) >= max_failures:
                break

    print(f"Sample failure examples ({len(failures)} shown):")
    for item in failures:
        print(f"  Text: {item['text'][:120]}")
        print(f"    True: {item['true']} | Pred: {item['pred']}")

    return {"name": name, "samples": len(texts), "macroF1": macro_f1, "microF1": micro_f1}


def load_journal_csv_split(csv_path: Path, sample_size: int = 2000) -> tuple[list[str], np.ndarray]:
    df = pd.read_csv(csv_path).dropna(subset=["text", "emotion_labels"])
    # Deterministic held-out slice from the tail of the synthetic dataset
    df_tail = df.iloc[-sample_size:] if len(df) > sample_size else df
    label_to_idx = {lbl: idx for idx, lbl in enumerate(GOEMOTIONS_LABELS)}
    texts = df_tail["text"].astype(str).tolist()
    y = np.zeros((len(df_tail), len(GOEMOTIONS_LABELS)), dtype=np.int8)
    for row_idx, raw in enumerate(df_tail["emotion_labels"].astype(str)):
        for part in raw.split("|"):
            lbl = part.strip()
            if lbl in label_to_idx:
                y[row_idx, label_to_idx[lbl]] = 1
    return texts, y


def main() -> None:
    model = joblib.load(APP_DIR / "goemotions_ovr_model.joblib")
    vectorizer = joblib.load(APP_DIR / "goemotions_vectorizer.joblib")
    thresholds = json.loads((APP_DIR / "goemotions_thresholds.json").read_text(encoding="utf-8"))

    ensure_goemotions_files()
    X_go_test, y_go_test = load_goemotions_split(CACHE_DIR / "test.tsv")
    evaluate_split("GoEmotions Official Test Split", X_go_test, y_go_test, model, vectorizer, thresholds)

    eval_files = [p for p in (REPO_ROOT / "data" / "evaluation").glob("*.csv")]
    if eval_files:
        for eval_csv in eval_files:
            X_ev, y_ev = load_journal_csv_split(eval_csv, sample_size=100000)
            evaluate_split(f"Fictional Evaluation Set ({eval_csv.name})", X_ev, y_ev, model, vectorizer, thresholds)
    else:
        synthetic_csv = REPO_ROOT / "data" / "mindmirror_journal_sentence_labels.csv"
        if synthetic_csv.exists():
            X_syn, y_syn = load_journal_csv_split(synthetic_csv, sample_size=2000)
            evaluate_split(
                "MindMirror Synthetic Journal Sentences (tail 2000, separate from GoEmotions)",
                X_syn,
                y_syn,
                model,
                vectorizer,
                thresholds,
            )


if __name__ == "__main__":
    main()
