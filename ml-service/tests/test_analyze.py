"""Pytest suite for MindMirror ML service (preprocessing, themes, 28-label scoring, auth)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.labels import GOEMOTIONS_LABELS
from app.main import (
    app,
    calculate_happiness_index,
    calculate_tension_signal,
    find_recurring_themes,
)
from app.predict import predict_emotion, predict_sentence_scores
from app.preprocess import preprocess_prompts, split_sentences
from app.themes import detect_themes, detect_themes_for_prompts

TEST_KEY = "unit-test-service-key"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("ML_SERVICE_KEY", TEST_KEY)
    with TestClient(app) as test_client:
        yield test_client


def test_refuses_to_start_when_service_key_empty(monkeypatch):
    monkeypatch.delenv("ML_SERVICE_KEY", raising=False)
    with pytest.raises(RuntimeError, match="ML_SERVICE_KEY"):
        with TestClient(app):
            pass

    monkeypatch.setenv("ML_SERVICE_KEY", "   ")
    with pytest.raises(RuntimeError, match="ML_SERVICE_KEY"):
        with TestClient(app):
            pass


def test_missing_or_wrong_service_key_returns_401(client):
    payload = {"dayText": "I walked to class."}
    res_missing = client.post("/analyze", json=payload)
    assert res_missing.status_code == 401

    res_wrong = client.post("/analyze", json=payload, headers={"X-Service-Key": "wrong-key"})
    assert res_wrong.status_code == 401


def test_invalid_inputs_rejected(client):
    headers = {"X-Service-Key": TEST_KEY}

    assert client.post("/analyze", json={"dayText": ""}, headers=headers).status_code == 422
    assert client.post("/analyze", json={"dayText": "   "}, headers=headers).status_code == 422
    assert client.post("/analyze", json={"dayText": "a" * 5001}, headers=headers).status_code == 422
    assert client.post("/analyze", json={"dayText": "hello\x00world"}, headers=headers).status_code == 422
    assert client.post("/analyze", json={"dayText": "ok", "extra": 1}, headers=headers).status_code == 422


def test_empty_optional_answers_and_28_scores_per_sentence(client):
    headers = {"X-Service-Key": TEST_KEY}
    res = client.post(
        "/analyze",
        json={
            "dayText": "I caught the morning train. The exam was tough!",
            "upsetText": "",
            "excitingText": "The sunset was lovely.",
        },
        headers=headers,
    )
    assert res.status_code == 200
    body = res.json()

    assert body["modelVersion"]
    assert list(body["thresholds"].keys()) == GOEMOTIONS_LABELS
    assert len(body["thresholds"]) == 28

    sentences = body["sentences"]
    assert len(sentences) == 3
    assert [(s["prompt"], s["sentenceNumber"]) for s in sentences] == [
        ("day", 1),
        ("day", 2),
        ("exciting", 1),
    ]
    for s in sentences:
        assert "text" not in s  # never copy sentence text into analysis output
        assert list(s["scores"].keys()) == GOEMOTIONS_LABELS
        assert all(0.0 <= val <= 1.0 for val in s["scores"].values())

    assert "travel" in body["themes"]
    assert "studies" in body["themes"]
    assert "nature" in body["themes"]


def test_sentence_preprocessing_abbreviations_and_negation():
    text = "Dr. Patel gave us 3.5 hours for the lab. I was not happy about it! Wait, really?"
    sents = split_sentences(text)
    assert sents == [
        "Dr. Patel gave us 3.5 hours for the lab.",
        "I was not happy about it!",
        "Wait, really?",
    ]

    records = preprocess_prompts(day_text=text, upset_text="", exciting_text="Great news.")
    assert len(records) == 4
    assert records[0]["prompt"] == "day" and records[0]["sentenceNumber"] == 1
    assert records[3]["prompt"] == "exciting" and records[3]["sentenceNumber"] == 1

    # Negation ("not happy") must be preserved and lower joy / raise negative emotion compared to "happy"
    pos_scores = predict_sentence_scores("I am happy today.")
    neg_scores = predict_sentence_scores("I am not happy today.")
    assert neg_scores["joy"] < pos_scores["joy"]


def test_very_long_text_within_limit(client):
    headers = {"X-Service-Key": TEST_KEY}
    long_day = ("I studied hard for my exam and met my friends. " * 90).strip()[:4950]
    res = client.post(
        "/analyze",
        json={"dayText": long_day, "upsetText": "", "excitingText": ""},
        headers=headers,
    )
    assert res.status_code == 200
    assert len(res.json()["sentences"]) >= 80


def test_themes_and_no_substring_false_positives():
    assert detect_themes("Went to a restaurant today.") == ["other"]
    assert detect_themes("Studied for my college exam and assignment.") == ["studies"]
    assert detect_themes_for_prompts(["I went to the gym.", "Nothing special."]) == ["health"]
    assert detect_themes_for_prompts(["Just an ordinary day."]) == ["other"]


def test_indices_and_recurring_themes_helpers(client):
    assert calculate_happiness_index(["joy", "gratitude"]) == 100
    assert calculate_happiness_index(["sadness", "fear"]) == 0
    assert calculate_happiness_index([]) == 50
    assert calculate_tension_signal(["nervousness", "joy"]) == 50.0
    assert find_recurring_themes([["studies", "sleep"], ["studies"], ["travel"], ["studies", "sleep"]]) == ["studies"]

    res = client.post(
        "/analytics/recurring-themes",
        json={"themeHistory": [["studies", "sleep"], ["studies"], ["studies", "other"], ["other"], ["other"]]},
        headers={"X-Service-Key": TEST_KEY},
    )
    assert res.status_code == 200
    assert res.json()["recurringThemes"] == ["studies"]


def test_legacy_predict_emotion_preserved():
    label = predict_emotion("I felt very happy after completing my project.")
    assert isinstance(label, str) and len(label) > 0
