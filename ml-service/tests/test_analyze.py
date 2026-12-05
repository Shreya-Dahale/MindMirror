"""FastAPI integration and API-contract tests for MindMirror ML service."""

from __future__ import annotations

import logging

import pytest
from fastapi.testclient import TestClient

from app.labels import GOEMOTIONS_LABELS
from app.main import (
    app,
    calculate_happiness_index,
    calculate_tension_signal,
    find_recurring_themes,
)


def test_refuses_to_start_when_service_key_empty(monkeypatch):
    monkeypatch.delenv("ML_SERVICE_KEY", raising=False)
    with pytest.raises(RuntimeError, match="ML_SERVICE_KEY"):
        with TestClient(app):
            pass

    monkeypatch.setenv("ML_SERVICE_KEY", "   ")
    with pytest.raises(RuntimeError, match="ML_SERVICE_KEY"):
        with TestClient(app):
            pass


def test_health_endpoint_does_not_require_service_key(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert isinstance(body["modelVersion"], str) and len(body["modelVersion"]) > 0


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"X-Service-Key": ""},
        {"X-Service-Key": "wrong-key"},
        {"X-Service-Key": "Bearer unit-test-service-key"},
    ],
)
def test_invalid_or_missing_service_key_returns_401(client, headers):
    payload = {"dayText": "I walked to class."}
    res_analyze = client.post("/analyze", json=payload, headers=headers)
    assert res_analyze.status_code == 401

    res_themes = client.post(
        "/analytics/recurring-themes",
        json={"themeHistory": [["studies"]]},
        headers=headers,
    )
    assert res_themes.status_code == 401


def test_empty_server_service_key_during_request_returns_503(client, monkeypatch):
    monkeypatch.setenv("ML_SERVICE_KEY", "")
    res = client.post(
        "/analyze",
        json={"dayText": "I walked to class."},
        headers={"X-Service-Key": "anything"},
    )
    assert res.status_code == 503


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"dayText": ""},
        {"dayText": "   \n\t  "},
        {"dayText": None},
        {"dayText": 123},
        {"dayText": ["not", "a", "string"]},
        {"dayText": "a" * 5001},
        {"dayText": "Valid day.", "upsetText": "a" * 5001},
        {"dayText": "Valid day.", "excitingText": "a" * 5001},
        {"dayText": "hello\x00world"},
        {"dayText": "Valid day.", "upsetText": "bad\x07char"},
        {"dayText": "Valid day.", "unknownField": "nope"},
    ],
)
def test_empty_and_invalid_inputs_rejected_with_422(client, auth_headers, payload):
    res = client.post("/analyze", json=payload, headers=auth_headers)
    assert res.status_code == 422


def test_analyze_matches_api_contract_with_empty_optional_prompts(client, auth_headers):
    res = client.post(
        "/analyze",
        json={
            "dayText": "I caught the morning train. The exam was tough!",
            "upsetText": "   ",
            "excitingText": "The sunset was lovely.",
        },
        headers=auth_headers,
    )
    assert res.status_code == 200
    body = res.json()

    assert isinstance(body["modelVersion"], str) and len(body["modelVersion"]) > 0
    assert list(body["thresholds"].keys()) == GOEMOTIONS_LABELS
    assert len(body["thresholds"]) == 28

    sentences = body["sentences"]
    assert [(s["prompt"], s["sentenceNumber"]) for s in sentences] == [
        ("day", 1),
        ("day", 2),
        ("exciting", 1),
    ]
    for sentence in sentences:
        assert set(sentence.keys()) == {"prompt", "sentenceNumber", "scores"}
        assert list(sentence["scores"].keys()) == GOEMOTIONS_LABELS
        assert all(0.0 <= val <= 1.0 for val in sentence["scores"].values())

    assert "travel" in body["themes"]
    assert "studies" in body["themes"]
    assert "nature" in body["themes"]
    assert 0 <= body["happinessIndex"] <= 100
    assert 0 <= body["tensionSignal"] <= 100
    assert body["recurringThemes"] == []


def test_analyze_omitted_optional_fields_and_max_length_boundary(client, auth_headers):
    minimal = client.post(
        "/analyze",
        json={"dayText": "Walked to class.\tHad tea.\nFelt calm."},
        headers=auth_headers,
    )
    assert minimal.status_code == 200
    assert len(minimal.json()["sentences"]) == 3

    max_day = ("I studied hard for my exam and met my friends. " * 120).strip()[:5000]
    boundary = client.post(
        "/analyze",
        json={"dayText": max_day, "upsetText": "", "excitingText": ""},
        headers=auth_headers,
    )
    assert boundary.status_code == 200
    assert len(boundary.json()["sentences"]) >= 80


def test_analyze_does_not_log_journal_text(client, auth_headers, caplog):
    secret_phrase = "UNIQUE_PRIVATE_JOURNAL_TEXT_98765"
    with caplog.at_level(logging.DEBUG):
        res = client.post(
            "/analyze",
            json={"dayText": secret_phrase, "upsetText": "", "excitingText": ""},
            headers=auth_headers,
        )
    assert res.status_code == 200
    assert secret_phrase not in caplog.text
    assert secret_phrase not in res.text


def test_indices_and_recurring_themes_endpoints_and_edge_cases(client, auth_headers):
    assert calculate_happiness_index([]) == 50
    assert calculate_happiness_index(["neutral", "curiosity"]) == 50
    assert calculate_happiness_index(["joy", "gratitude"]) == 100
    assert calculate_happiness_index(["sadness", "fear"]) == 0
    assert calculate_happiness_index(["joy", "sadness"]) == 50.0

    assert calculate_tension_signal([]) == 0
    assert calculate_tension_signal(["nervousness", "joy"]) == 50.0

    # Same theme repeated within one day must still count as 1 day
    assert (
        find_recurring_themes(
            [
                ["studies", "studies", "sleep"],
                ["studies"],
                ["travel"],
                ["studies", "sleep"],
                ["other"],
                ["other"],
                ["other"],
            ]
        )
        == ["studies"]
    )

    res = client.post(
        "/analytics/recurring-themes",
        json={"themeHistory": [["work", "work"], ["work"], ["work", "other"], ["other"]]},
        headers=auth_headers,
    )
    assert res.status_code == 200
    assert res.json() == {"recurringThemes": ["work"]}
