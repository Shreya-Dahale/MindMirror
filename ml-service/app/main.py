"""MindMirror private FastAPI ML service."""

from __future__ import annotations

import hmac
import os
import re
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, field_validator

from app.labels import (
    GOEMOTIONS_LABELS,
    NEGATIVE_EMOTIONS,
    POSITIVE_EMOTIONS,
    TENSION_EMOTIONS,
)
from app.predict import (
    get_model_version,
    get_thresholds,
    load_models,
    predict_batch_scores,
)
from app.preprocess import preprocess_prompts
from app.themes import detect_themes_for_prompts

MAX_JOURNAL_CHARS = 5000
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _get_service_key() -> str:
    return os.environ.get("ML_SERVICE_KEY", "")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    key = _get_service_key()
    if not key.strip():
        raise RuntimeError("ML_SERVICE_KEY must be set and non-empty to start the ML service.")
    load_models()
    yield


app = FastAPI(title="MindMirror ML Service", lifespan=lifespan)


def verify_service_key(
    x_service_key: str | None = Header(default=None, alias="X-Service-Key"),
) -> None:
    expected = _get_service_key()
    if not expected.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="ML service key is not configured.",
        )
    if not x_service_key or not hmac.compare_digest(x_service_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Service-Key.",
        )


def _validate_text(value: str, required: bool = False) -> str:
    if not isinstance(value, str):
        raise ValueError("Must be a string.")
    trimmed = value.strip()
    if _CONTROL_CHARS_RE.search(trimmed):
        raise ValueError("Contains disallowed control characters.")
    if len(trimmed) > MAX_JOURNAL_CHARS:
        raise ValueError(f"Must be at most {MAX_JOURNAL_CHARS} characters.")
    if required and len(trimmed) == 0:
        raise ValueError("This answer is required.")
    return trimmed


class JournalInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dayText: str
    upsetText: str = ""
    excitingText: str = ""

    @field_validator("dayText")
    @classmethod
    def validate_day_text(cls, value: str) -> str:
        return _validate_text(value, required=True)

    @field_validator("upsetText", "excitingText")
    @classmethod
    def validate_optional_text(cls, value: str) -> str:
        return _validate_text(value, required=False)


class RecurringThemesInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    themeHistory: list[list[str]]


def calculate_happiness_index(emotions):
    """Calculate a 0-100 happiness index from detected emotions: 50 + (positive% - negative%) / 2."""
    if not emotions:
        return 50

    positive = sum(1 for emotion in emotions if str(emotion).lower() in POSITIVE_EMOTIONS)
    negative = sum(1 for emotion in emotions if str(emotion).lower() in NEGATIVE_EMOTIONS)
    total = positive + negative
    if total == 0:
        return 50

    positive_percent = (positive / total) * 100
    negative_percent = (negative / total) * 100
    index = 50 + (positive_percent - negative_percent) / 2
    return round(max(0, min(100, index)), 2)


def calculate_tension_signal(emotions):
    """Calculate a 0-100 tension signal from detected emotion labels."""
    if not emotions:
        return 0

    tension_emotions = set(TENSION_EMOTIONS)
    tension_count = sum(1 for emotion in emotions if str(emotion).lower() in tension_emotions)
    tension_signal = (tension_count / len(emotions)) * 100
    return round(tension_signal, 2)


def find_recurring_themes(theme_history, min_days: int = 3):
    """Find themes that appear on at least `min_days` distinct days (excluding 'other')."""
    theme_counts: dict[str, int] = {}
    for daily_themes in theme_history:
        for theme in set(daily_themes):
            if theme == "other":
                continue
            theme_counts[theme] = theme_counts.get(theme, 0) + 1

    return [theme for theme, count in theme_counts.items() if count >= min_days]


@app.get("/health")
def health():
    return {"status": "ok", "modelVersion": get_model_version()}


@app.post("/analyze", dependencies=[Depends(verify_service_key)])
def analyze(data: JournalInput):
    sentence_records = preprocess_prompts(
        day_text=data.dayText,
        upset_text=data.upsetText,
        exciting_text=data.excitingText,
    )
    texts = [rec["text"] for rec in sentence_records]
    batch_scores = predict_batch_scores(texts)
    thresholds = get_thresholds()

    sentences_out = []
    detected_emotions = []
    for rec, scores in zip(sentence_records, batch_scores):
        sentences_out.append(
            {
                "prompt": rec["prompt"],
                "sentenceNumber": rec["sentenceNumber"],
                "scores": scores,
            }
        )
        passed = [lbl for lbl in GOEMOTIONS_LABELS if scores[lbl] >= thresholds[lbl]]
        if passed:
            detected_emotions.extend(passed)

    themes = detect_themes_for_prompts([data.dayText, data.upsetText, data.excitingText])
    happiness_index = calculate_happiness_index(detected_emotions)
    tension_signal = calculate_tension_signal(detected_emotions)

    return {
        "modelVersion": get_model_version(),
        "thresholds": thresholds,
        "sentences": sentences_out,
        "themes": themes,
        "emotions": list(dict.fromkeys(detected_emotions)),
        "happinessIndex": happiness_index,
        "tensionSignal": tension_signal,
        "recurringThemes": [],
    }


@app.post("/analytics/recurring-themes", dependencies=[Depends(verify_service_key)])
def recurring_themes(data: RecurringThemesInput):
    return {"recurringThemes": find_recurring_themes(data.themeHistory)}
