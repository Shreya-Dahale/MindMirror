"""Shared pytest fixtures for MindMirror ML service tests."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app

TEST_KEY = "unit-test-service-key"


@pytest.fixture
def auth_headers() -> dict[str, str]:
    return {"X-Service-Key": TEST_KEY}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("ML_SERVICE_KEY", TEST_KEY)
    with TestClient(app) as test_client:
        yield test_client
