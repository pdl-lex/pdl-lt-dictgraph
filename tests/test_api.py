"""Die vier Datenwege durch die API — jeder endet bei einer graph_id."""
from __future__ import annotations

import io
import time
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pdl_lt_dictgraph.api.main import app

FIXTURES = Path(__file__).parent / "fixtures" / "tl0"


@pytest.fixture
def client() -> TestClient:
    with TestClient(app) as c:
        yield c


def wait_for(client: TestClient, job_id: str, timeout: float = 20.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        status = client.get(f"/api/graph/build/{job_id}").json()
        if status["status"] != "running":
            return status
        time.sleep(0.02)
    raise AssertionError("Vorgang wurde nicht fertig")


def upload_fixtures(client: TestClient) -> dict:
    files = [("files", (f.name, f.read_bytes(), "application/xml")) for f in FIXTURES.glob("*.xml")]
    response = client.post("/api/data/upload", files=files)
    assert response.status_code == 200, response.text
    return response.json()


# ── Weg a: Upload ──────────────────────────────────────────────────────────

def test_upload_then_build(client: TestClient) -> None:
    dataset = upload_fixtures(client)
    assert dataset["file_count"] == 2
    assert dataset["errors"] == []

    handle = client.post("/api/graph/build", json={"directory": dataset["directory"]})
    assert handle.status_code == 202
    status = wait_for(client, handle.json()["job_id"])
    assert status["status"] == "ok", status
    meta = status["meta"]
    assert meta["edge_count"] == 17
    assert meta["edge_counts_by_type"] == {"compound": 14, "derivative": 1, "family": 0, "etymology": 2}

    graph = client.get(f"/api/graphs/{meta['id']}").json()
    assert len(graph["edges"]) == 17


def test_zip_upload_is_extracted(client: TestClient) -> None:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for f in FIXTURES.glob("*.xml"):
            z.writestr(f"A/{f.name}", f.read_bytes())
    response = client.post("/api/data/upload", files=[("files", ("paket.zip", buf.getvalue(), "application/zip"))])
    assert response.json()["file_count"] == 2
    assert {f["subdir"] for f in response.json()["files"]} == {"A"}


def test_folder_upload_keeps_structure(client: TestClient) -> None:
    """Der Browser schickt den Unterordner im Dateinamen mit."""
    files = [("files", (f"A/{f.name}", f.read_bytes(), "application/xml")) for f in FIXTURES.glob("*.xml")]
    response = client.post("/api/data/upload", files=files)
    assert {f["subdir"] for f in response.json()["files"]} == {"A"}


def test_upload_without_files_is_refused(client: TestClient) -> None:
    assert client.post("/api/data/upload", data={"x": "y"}).status_code == 422


def test_build_refuses_directory_outside_uploads(client: TestClient) -> None:
    """Es gibt keine freie Pfadeingabe — ein fremder Pfad muss scheitern."""
    assert client.post("/api/graph/build", json={"directory": "/etc"}).status_code == 403


def test_delete_session(client: TestClient) -> None:
    dataset = upload_fixtures(client)
    assert client.delete(f"/api/data/upload/{dataset['session_id']}").status_code == 204
    assert client.get("/api/data/scan", params={"directory": dataset["directory"]}).status_code == 404


# ── Weg c: vorberechneten Graphen hochladen ────────────────────────────────

def test_import_precomputed_json(client: TestClient) -> None:
    """Was der Katalog exportiert, muss der Import wieder annehmen."""
    raw = client.get("/api/graphs/bwb_a/export", params={"format": "json"}).content
    response = client.post("/api/graphs/import", files={"file": ("bwb_a.json", raw, "application/json")})
    assert response.status_code == 201
    meta = response.json()
    assert meta["edge_count"] == 411
    assert client.get(f"/api/graphs/{meta['id']}").json()["edges"]


def test_import_precomputed_csv_with_quoting(client: TestClient) -> None:
    csv = b'source_node,target_node,type\na,"b, mit Komma",compound\n'
    meta = client.post("/api/graphs/import", files={"file": ("g.csv", csv, "text/csv")}).json()
    graph = client.get(f"/api/graphs/{meta['id']}").json()
    assert graph["edges"][0]["target"] == "b, mit Komma"


def test_import_rejects_unusable_file(client: TestClient) -> None:
    response = client.post("/api/graphs/import", files={"file": ("x.json", b"kein json", "application/json")})
    assert response.status_code == 422
    assert "JSON" in response.json()["detail"]


# ── Weg d: Katalog ─────────────────────────────────────────────────────────

def test_seed_catalogue_is_available(client: TestClient) -> None:
    """Der Startbestand füllt einen leeren Katalog beim ersten Start."""
    catalogue = client.get("/api/graphs").json()
    assert {g["id"] for g in catalogue} == {"bwb_a", "bwb_d"}
    entry = next(g for g in catalogue if g["id"] == "bwb_a")
    assert entry["title"].startswith("Bayerisches")
    assert entry["label_en"].startswith("Bavarian")
    assert client.get("/api/graphs/bwb_a").json()["edges"]


def test_publish_needs_a_token(client: TestClient) -> None:
    """Ohne eingerichtetes Token ist der Katalog gesperrt, nicht offen."""
    dataset = upload_fixtures(client)
    handle = client.post("/api/graph/build", json={"directory": dataset["directory"]})
    meta = wait_for(client, handle.json()["job_id"])["meta"]
    assert client.post(f"/api/graphs/{meta['id']}/publish", json={"title": "Neu"}).status_code == 503


def test_publish_with_token(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DICTGRAPH_ADMIN_TOKEN", "geheim")
    dataset = upload_fixtures(client)
    handle = client.post("/api/graph/build", json={"directory": dataset["directory"]})
    meta = wait_for(client, handle.json()["job_id"])["meta"]

    assert client.post(f"/api/graphs/{meta['id']}/publish", json={"title": "Neu"},
                       headers={"X-Admin-Token": "falsch"}).status_code == 403
    published = client.post(f"/api/graphs/{meta['id']}/publish",
                            json={"title": "Mein Graph", "label_en": "My Graph"},
                            headers={"X-Admin-Token": "geheim"})
    assert published.status_code == 200
    assert published.json()["published"] is True
    assert published.json()["id"] in {g["id"] for g in client.get("/api/graphs").json()}


# ── Der gemeinsame Ausgang ─────────────────────────────────────────────────

def test_filters_apply_before_the_payload_is_sent(client: TestClient) -> None:
    all_nodes = client.get("/api/graphs/bwb_d", params={"min_degree": 1}).json()
    dense = client.get("/api/graphs/bwb_d", params={"min_degree": 3}).json()
    assert len(dense["nodes"]) < len(all_nodes["nodes"])
    assert all(n["degree"] >= 3 for n in dense["nodes"])


def test_type_filter(client: TestClient) -> None:
    only = client.get("/api/graphs/bwb_a", params={"types": "etymology"}).json()
    assert {e["type"] for e in only["edges"]} == {"etymology"}


def test_unknown_type_is_refused(client: TestClient) -> None:
    response = client.get("/api/graphs/bwb_a", params={"types": "synonym"})
    assert response.status_code == 422
    assert "synonym" in response.json()["detail"]


def test_oversized_response_is_refused_with_advice(client: TestClient) -> None:
    response = client.get("/api/graphs/bwb_d", params={"max_nodes": 10})
    assert response.status_code == 413
    assert "Mindestgrad" in response.json()["detail"]


def test_export_json_and_csv(client: TestClient) -> None:
    as_json = client.get("/api/graphs/bwb_a/export", params={"format": "json"})
    assert "attachment" in as_json.headers["content-disposition"]
    assert '"links"' in as_json.text
    as_csv = client.get("/api/graphs/bwb_a/export", params={"format": "csv"})
    assert as_csv.text.splitlines()[0] == "source_node,target_node,type"


def test_unknown_graph_is_404(client: TestClient) -> None:
    assert client.get("/api/graphs/gibtsnicht").status_code == 404


def test_config_reports_the_limits(client: TestClient) -> None:
    limits = client.get("/api/config").json()
    assert limits["max_file_mb"] > 0 and limits["max_response_nodes"] > 0
