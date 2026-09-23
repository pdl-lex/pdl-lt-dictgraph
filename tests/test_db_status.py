"""Der Datenbank-Status unterscheidet nicht eingerichtet, nicht erreichbar und
erreicht ohne TL0 — ohne eine laufende wbdb."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pdl_lt_dictgraph.api.main import app
from pdl_lt_dictgraph.wbdb import tl0


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.delenv("WBDB_READER_USER", raising=False)
    monkeypatch.delenv("WBDB_READER_PASSWORD", raising=False)
    # Zugangsdaten erst *nach* dem Start setzen: sonst öffnet die Lifespan
    # einen Pool gegen eine Datenbank, die es nicht gibt.
    with TestClient(app) as c:
        monkeypatch.setenv("WBDB_READER_USER", "wbdb_dictgraph")
        monkeypatch.setenv("WBDB_READER_PASSWORD", "x")
        yield c


def test_not_configured(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("WBDB_READER_USER", raising=False)
    monkeypatch.delenv("WBDB_READER_PASSWORD", raising=False)
    with TestClient(app) as c:
        body = c.get("/api/data/db-index/status").json()
    assert body["configured"] is False
    assert body["reachable"] is None


def test_unreachable_database_is_reported_with_target(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("POSTGRES_HOST", "127.0.0.1")
    monkeypatch.setenv("POSTGRES_PORT", "1")  # dort lauscht niemand
    body = client.get("/api/data/db-index/status").json()
    assert body["configured"] is True
    assert body["reachable"] is False
    assert "127.0.0.1:1" in body["db_error"]


def test_reached_without_tl0(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(tl0, "probe", lambda principal=None: {
        "reachable": True, "tl0_available": False, "error": None})
    body = client.get("/api/data/db-index/status").json()
    assert body["reachable"] is True
    assert body["tl0_available"] is False
    assert body["db_error"] is None
