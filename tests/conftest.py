"""Jeder Test bekommt ein eigenes Datenverzeichnis.

Ohne das schriebe ein Testlauf in den echten Graph-Katalog und in die echten
Upload-Sessions — `settings` liest die Pfade bei jedem Zugriff frisch aus der
Umgebung, genau damit das hier funktioniert.
"""
from __future__ import annotations

from pathlib import Path

import pytest


@pytest.fixture(autouse=True)
def isolated_data_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setenv("DICTGRAPH_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("DICTGRAPH_LOCAL_DB_PATH", str(tmp_path / "data" / "local.db"))
    monkeypatch.delenv("DICTGRAPH_ADMIN_TOKEN", raising=False)
    return tmp_path / "data"
