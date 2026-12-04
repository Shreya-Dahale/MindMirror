"""Emotion prediction module for MindMirror ML service.

Loads the 28-label GoEmotions multi-label OvR classifier and validation-tuned
thresholds once at startup, while preserving the legacy single-label model
artifacts (emotion_model.pkl / tfidf_vectorizer.pkl) and predict_emotion().
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import joblib

from app.labels import GOEMOTIONS_LABELS

BASE_DIR = Path(__file__).resolve().parent

# Preserve Shreya D's original trained baseline artifacts if present
_LEGACY_MODEL_PATH = BASE_DIR / "emotion_model.pkl"
_LEGACY_VECTORIZER_PATH = BASE_DIR / "tfidf_vectorizer.pkl"
model = joblib.load(_LEGACY_MODEL_PATH) if _LEGACY_MODEL_PATH.exists() else None
vectorizer = joblib.load(_LEGACY_VECTORIZER_PATH) if _LEGACY_VECTORIZER_PATH.exists() else None

# 28-label multi-label GoEmotions OvR model + thresholds
_OVR_MODEL_PATH = BASE_DIR / "goemotions_ovr_model.joblib"
_OVR_VECTORIZER_PATH = BASE_DIR / "goemotions_vectorizer.joblib"
_THRESHOLDS_PATH = BASE_DIR / "goemotions_thresholds.json"
_METADATA_PATH = BASE_DIR / "goemotions_metadata.json"

_ovr_model = None
_ovr_vectorizer = None
_thresholds: dict[str, float] | None = None
_model_version: str | None = None


def _ensure_multilabel_loaded() -> None:
    global _ovr_model, _ovr_vectorizer, _thresholds, _model_version
    if _ovr_model is not None:
        return

    if not (_OVR_MODEL_PATH.exists() and _OVR_VECTORIZER_PATH.exists() and _THRESHOLDS_PATH.exists()):
        raise RuntimeError(
            "28-label GoEmotions model artifacts are missing. Run `python training/train.py` first."
        )

    _ovr_model = joblib.load(_OVR_MODEL_PATH)
    _ovr_vectorizer = joblib.load(_OVR_VECTORIZER_PATH)
    _thresholds = json.loads(_THRESHOLDS_PATH.read_text(encoding="utf-8"))

    if _METADATA_PATH.exists():
        meta = json.loads(_METADATA_PATH.read_text(encoding="utf-8"))
        _model_version = str(meta.get("modelVersion") or "mm-goemotions-ovr-1.0")
    else:
        _model_version = "mm-goemotions-ovr-1.0"


def load_models() -> str:
    """Eagerly load models at application startup and return modelVersion."""
    _ensure_multilabel_loaded()
    return _model_version or "mm-goemotions-ovr-1.0"


def get_model_version() -> str:
    _ensure_multilabel_loaded()
    return _model_version or "mm-goemotions-ovr-1.0"


def get_thresholds() -> dict[str, float]:
    _ensure_multilabel_loaded()
    assert _thresholds is not None
    return {label: float(_thresholds[label]) for label in GOEMOTIONS_LABELS}


def predict_batch_scores(texts: list[str]) -> list[dict[str, float]]:
    """Return unfiltered 0..1 probabilities for all 28 GoEmotions labels per sentence."""
    if not texts:
        return []
    _ensure_multilabel_loaded()
    assert _ovr_vectorizer is not None and _ovr_model is not None

    vectors = _ovr_vectorizer.transform(texts)
    probs = _ovr_model.predict_proba(vectors)
    results: list[dict[str, float]] = []
    for row in probs:
        results.append(
            {
                label: round(float(score), 6)
                for label, score in zip(GOEMOTIONS_LABELS, row)
            }
        )
    return results


def predict_sentence_scores(text: str) -> dict[str, float]:
    """Return unfiltered 0..1 probabilities for all 28 GoEmotions labels for one sentence."""
    return predict_batch_scores([text])[0]


def predict_emotion(text: str) -> str:
    """Preserved legacy single-label helper using emotion_model.pkl when available."""
    if model is not None and vectorizer is not None:
        text_vector = vectorizer.transform([text])
        prediction = model.predict(text_vector)
        return str(prediction[0])

    scores = predict_sentence_scores(text)
    return max(scores, key=scores.get)
