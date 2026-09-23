"""Alle Umgebungsvariablen, Pfade und Obergrenzen an einer Stelle.

Ersetzt `public/settings.json` des Vorgängers. Dessen Grenzen waren nur
durchsetzbar, solange alles im Browser lief — und sie schützten das Falsche:
`maxTotalEdges: 100000` greift nie, denn das ganze Bayerische Wörterbuch
ergibt 30.853 Kanten. Wirksam ist die Knotenzahl in der Antwort, und die
regelt `min_degree` (bwb: 30.513 Knoten bei ≥1, aber nur 5.574 bei ≥2).

Die Werte werden bei jedem Zugriff frisch gelesen, nicht beim Import
eingefroren — sonst greifen Tests, die eine Grenze setzen, erst nach einem
Neustart.
"""
from __future__ import annotations

import os
from pathlib import Path

MB = 1024 * 1024


def _int(name: str, default: int) -> int:
    raw = os.environ.get(name, "").strip()
    try:
        return int(raw) if raw else default
    except ValueError:
        return default


def _flag(name: str, default: bool) -> bool:
    raw = os.environ.get(name, "").strip().lower()
    if not raw:
        return default
    return raw in {"1", "true", "yes", "ja", "on"}


# ── Pfade ───────────────────────────────────────────────────────────────────

def data_dir() -> Path:
    """Wurzel allen persistenten Zustands. Im Container /data auf einem Mount."""
    return Path(os.environ.get("DICTGRAPH_DATA_DIR", "./data")).expanduser().resolve()


def uploads_root() -> Path:
    """Upload-Sessions. Bewusst **nicht** unter tempfile.gettempdir(): im
    Container wäre das die beschreibbare Container-Schicht, die bei jedem
    Neustart verschwindet und keinerlei Platzbegrenzung kennt."""
    return data_dir() / "uploads"


def graphs_root() -> Path:
    return data_dir() / "graphs"


def published_dir() -> Path:
    """Der Katalog: bleibt, bis jemand ihn löscht."""
    return graphs_root() / "published"


def ephemeral_dir() -> Path:
    """Gerade berechnete Graphen; wird nach DICTGRAPH_GRAPH_TTL_H aufgeräumt."""
    return graphs_root() / "ephemeral"


def seed_dir() -> Path:
    """Startbestand des Katalogs, im Repository mitgeliefert."""
    return Path(__file__).resolve().parent.parent / "seed_graphs"


def local_db_path() -> Path:
    """SQLite-Datei des wbdb-Artikelindex."""
    raw = os.environ.get("DICTGRAPH_LOCAL_DB_PATH", "").strip()
    return Path(raw).expanduser().resolve() if raw else data_dir() / "local.db"


# ── Obergrenzen ─────────────────────────────────────────────────────────────

def max_file_bytes() -> int:
    return _int("DICTGRAPH_MAX_FILE_MB", 20) * MB


def max_zip_bytes() -> int:
    """Gemessen an den **entpackten** Bytes — die im ZIP-Kopf angegebene
    Größe kann lügen."""
    return _int("DICTGRAPH_MAX_ZIP_MB", 100) * MB


def max_upload_files() -> int:
    """Auch die Starlette-Multipart-Grenze. Ohne Anhebung stirbt ein
    Ordner-Upload mit mehr als 1000 Dateien mitten im Strom als
    Verbindungsabbruch, nicht als saubere 4xx-Antwort."""
    return _int("DICTGRAPH_MAX_UPLOAD_FILES", 50_000)


def max_nodes() -> int:
    return _int("DICTGRAPH_MAX_NODES", 200_000)


def max_edges() -> int:
    return _int("DICTGRAPH_MAX_EDGES", 300_000)


def max_response_nodes() -> int:
    """Knoten je Antwort, nach min_degree/types. Darüber verweigert der Server
    und schlägt einen höheren min_degree vor, statt dem Browser einen Graphen
    zu schicken, den er nicht zeichnen kann."""
    return _int("DICTGRAPH_MAX_RESPONSE_NODES", 20_000)


def max_db_articles() -> int:
    return _int("DICTGRAPH_MAX_DB_ARTICLES", 60_000)


def session_ttl_hours() -> int:
    return _int("DICTGRAPH_SESSION_TTL_H", 6)


def graph_ttl_hours() -> int:
    return _int("DICTGRAPH_GRAPH_TTL_H", 24)


def strict_limits() -> bool:
    return _flag("DICTGRAPH_STRICT_LIMITS", True)


# ── wbdb ────────────────────────────────────────────────────────────────────

def wbdb_principal() -> str:
    """Dieses Werkzeug hat keine Nutzerverwaltung — ein Principal für alles.

    Ohne gesetzten Principal liefert wbdb **still null Zeilen**, keinen Fehler
    (siehe pdl-lt-wbdb/readme/Readme Access WBDB.md §2).
    """
    return os.environ.get("WBDB_PRINCIPAL", "anon")


def admin_token() -> str:
    """Schützt die teuren bzw. schreibenden Endpunkte (Index neu aufbauen,
    Graph in den Katalog übernehmen). Leer = gesperrt, nicht offen."""
    return os.environ.get("DICTGRAPH_ADMIN_TOKEN", "").strip()
