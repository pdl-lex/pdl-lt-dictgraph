"""Lokaler Cache des wbdb-Artikelbestands — Baum-Browser und schnelles Laden.

Übernommen aus `pdl-lt-dictconsistency_v2/wbdb/index_store.py`, mit zwei
inhaltlichen Ergänzungen:

**`has_tl0`.** Dieses Werkzeug liest nicht `source.document` (BDO-XML), sondern
das TEI-Lex-0-Derivat. Der Reindex merkt sich je Artikel, ob eines vorliegt —
über einen **LEFT JOIN**, nicht über einen inneren. Ein innerer Join ergäbe bei
leerer `source.derivative` schlicht null Indexzeilen, und ein leerer Index ist
nicht von „noch nie aufgebaut" und nicht von „keine Freigaben" zu
unterscheiden: drei Ursachen, ein Symptom, eine unauflösbare Rückfrage.

**Relationszahlen.** Der Baum soll vor der Auswahl sagen, ob überhaupt Kanten
zu erwarten sind. Gemessen am Bestand: wbf (73.950 Artikel) trägt **keine**
einzige Relation, dibs nur Etymologie. Ohne diese Zahl wählt jemand ein halbes
Wörterbuch aus und bekommt einen leeren Graphen, ohne zu erfahren, warum.
Das kostet: der Reindex liest die TL0-Inhalte, nicht nur die Artikelliste.

Generationswechsel wie in wbdb selbst: ein Lauf schreibt vollständig neue
Zeilen unter einer neuen `build_id`; erst nach Erfolg wird der Zeiger umgelegt
und der alte Stand gelöscht. Ein fehlgeschlagener Lauf hinterlässt nichts
Halbfertiges, der alte Stand bleibt die ganze Zeit nutzbar.
"""
from __future__ import annotations

import sqlite3
import time
from collections.abc import Iterable
from datetime import datetime, timezone

from .. import settings
from ..core.graph import parse_document
from . import connection as wbdb_connection
from . import local_db

BATCH = 500
STALE_RUNNING_SECONDS = 15 * 60
SEARCH_LIMIT = 500
NO_LETTER = "–"

_SCHEMA = """
CREATE TABLE IF NOT EXISTS wbdb_index_build (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at TEXT,
    status TEXT NOT NULL DEFAULT 'running',
    row_count INTEGER,
    error TEXT,
    triggered_by TEXT
);

CREATE TABLE IF NOT EXISTS wbdb_index_article (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    build_id INTEGER NOT NULL REFERENCES wbdb_index_build(id) ON DELETE CASCADE,
    resource_id TEXT NOT NULL,
    collection_id TEXT NOT NULL,
    letter TEXT NOT NULL,
    source_path TEXT NOT NULL,
    article_id TEXT NOT NULL,
    lemma TEXT,
    pos TEXT,
    has_tl0 INTEGER NOT NULL DEFAULT 0,
    relation_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_wia_browse ON wbdb_index_article(build_id, resource_id, letter);
CREATE INDEX IF NOT EXISTS idx_wia_scope  ON wbdb_index_article(build_id, resource_id, collection_id);
CREATE INDEX IF NOT EXISTS idx_wia_lemma  ON wbdb_index_article(build_id, lemma COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_wia_tl0    ON wbdb_index_article(build_id, resource_id, letter, has_tl0);

CREATE TABLE IF NOT EXISTS wbdb_index_current (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    build_id INTEGER REFERENCES wbdb_index_build(id)
);
"""

# LEFT JOIN, ausdrücklich: siehe Modul-Dokumentation. `d.content` kommt nur
# mit, wenn Relationen gezählt werden sollen — das ist gut 1 GB Nutzlast.
_ARTICLE_QUERY = """
    SELECT a.article_id, a.resource_id, a.collection_id, a.source_path, a.lemma, a.pos,
           (d.source_sha256 IS NOT NULL) AS has_tl0,
           {content}
    FROM source.article a
    LEFT JOIN source.derivative d
      ON d.source_sha256 = a.content_sha256 AND d.form = 'tl0'
"""


class IndexNotBuilt(Exception):
    """Kein Stand vorhanden — die Browse-Endpunkte antworten mit 409."""


class RebuildInProgress(Exception):
    """Ein Lauf ist bereits unterwegs — 409."""


def init_db() -> None:
    with local_db.connect() as conn:
        conn.executescript(_SCHEMA)
        conn.execute("INSERT OR IGNORE INTO wbdb_index_current (id, build_id) VALUES (1, NULL)")


def derive_letter(source_path: str) -> str:
    """Buchstabe = zweites Pfadsegment (`<ressource>/<Buchstabe>/<Datei>`), so
    foldiert die BDO-Lieferung. Für Formate ohne diese Struktur ein
    Auffangwert statt eines Absturzes."""
    parts = source_path.split("/")
    return parts[1] if len(parts) >= 3 else NO_LETTER


def _count_relations(content: bytes | None) -> int:
    """Wie viele Kanten dieser Artikel beitragen würde."""
    if not content:
        return 0
    try:
        return len(parse_document(bytes(content)).edges)
    except Exception:  # noqa: BLE001 — ein kaputter Artikel darf den Lauf nicht kippen
        return 0


def _parse_sqlite_datetime(value: str) -> float:
    """`datetime('now')` liefert UTC ohne Offset."""
    return datetime.strptime(value, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp()


def get_status() -> dict | None:
    with local_db.connect() as conn:
        row = conn.execute(
            "SELECT b.id AS build_id, b.started_at, b.finished_at, b.status, "
            "b.row_count, b.error, b.triggered_by "
            "FROM wbdb_index_current c JOIN wbdb_index_build b ON b.id = c.build_id "
            "WHERE c.id = 1"
        ).fetchone()
        if row is None:
            return None
        status = dict(row)
        counts = conn.execute(
            "SELECT count(*) AS total, "
            "       sum(has_tl0) AS with_tl0, "
            "       sum(CASE WHEN relation_count > 0 THEN 1 ELSE 0 END) AS with_relations "
            "FROM wbdb_index_article WHERE build_id = ?",
            (status["build_id"],),
        ).fetchone()
    status.update({
        "article_count": counts["total"] or 0,
        "tl0_count": counts["with_tl0"] or 0,
        "relation_article_count": counts["with_relations"] or 0,
    })
    return status


def _current_build_id(conn: sqlite3.Connection) -> int | None:
    row = conn.execute("SELECT build_id FROM wbdb_index_current WHERE id = 1").fetchone()
    return row["build_id"] if row and row["build_id"] is not None else None


def _require_current_build(conn: sqlite3.Connection) -> int:
    build_id = _current_build_id(conn)
    if build_id is None:
        raise IndexNotBuilt("Noch kein Artikelindex aufgebaut.")
    return build_id


def _insert_batch(conn: sqlite3.Connection, batch: list[tuple]) -> None:
    conn.executemany(
        "INSERT INTO wbdb_index_article "
        "(build_id, resource_id, collection_id, letter, source_path, article_id, lemma, pos, "
        " has_tl0, relation_count) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        batch,
    )


def rebuild_index(*, triggered_by: str, count_relations: bool = True,
                  on_progress=None) -> dict:
    """`source.article` komplett lesen und unter einer neuen build_id ablegen.

    `count_relations=False` überspringt das Lesen der TL0-Inhalte: schnell,
    aber der Baum kann dann nicht sagen, wo Kanten zu erwarten sind.
    """
    principal = settings.wbdb_principal()

    with local_db.connect() as conn:
        conn.executescript(_SCHEMA)
        conn.execute("INSERT OR IGNORE INTO wbdb_index_current (id, build_id) VALUES (1, NULL)")
        running = conn.execute(
            "SELECT id, started_at FROM wbdb_index_build WHERE status = 'running' "
            "ORDER BY id DESC LIMIT 1"
        ).fetchone()
        if running is not None:
            age = time.time() - _parse_sqlite_datetime(running["started_at"])
            if age < STALE_RUNNING_SECONDS:
                raise RebuildInProgress(
                    f"Ein Reindex läuft bereits seit {age:.0f}s (build_id={running['id']})."
                )
            conn.execute("DELETE FROM wbdb_index_build WHERE id = ?", (running["id"],))
        build_id = conn.execute(
            "INSERT INTO wbdb_index_build (triggered_by) VALUES (?)", (triggered_by,)
        ).lastrowid

    query = _ARTICLE_QUERY.format(content="d.content" if count_relations else "NULL AS content")
    row_count = 0
    try:
        with wbdb_connection.verbindung() as pg_conn, wbdb_connection.als(pg_conn, principal):
            # Benannter Cursor = serverseitig. Der TL0-Bestand ist gut 1 GB;
            # fetchall() holte ihn vollständig in den Arbeitsspeicher.
            with pg_conn.cursor(name=f"wbdb_reindex_{build_id}") as pg_cur:
                pg_cur.itersize = 200
                pg_cur.execute(query)
                batch: list[tuple] = []
                with local_db.connect() as conn:
                    for (article_id, resource_id, collection_id, source_path,
                         lemma, pos, has_tl0, content) in pg_cur:
                        batch.append((
                            build_id, resource_id, collection_id,
                            derive_letter(source_path), source_path, article_id, lemma, pos,
                            1 if has_tl0 else 0,
                            _count_relations(content) if count_relations else 0,
                        ))
                        if len(batch) >= BATCH:
                            _insert_batch(conn, batch)
                            row_count += len(batch)
                            batch = []
                            if on_progress:
                                on_progress(row_count)
                    if batch:
                        _insert_batch(conn, batch)
                        row_count += len(batch)
                        if on_progress:
                            on_progress(row_count)
    except Exception as e:
        with local_db.connect() as conn:
            conn.execute(
                "UPDATE wbdb_index_build SET status = 'error', finished_at = datetime('now'), "
                "error = ? WHERE id = ?", (str(e), build_id))
        raise

    with local_db.connect() as conn:
        conn.execute(
            "UPDATE wbdb_index_build SET status = 'ok', finished_at = datetime('now'), "
            "row_count = ? WHERE id = ?", (row_count, build_id))
        conn.execute("UPDATE wbdb_index_current SET build_id = ? WHERE id = 1", (build_id,))
        conn.execute("DELETE FROM wbdb_index_build WHERE id != ? AND status != 'running'", (build_id,))

    status = get_status()
    assert status is not None
    return status


# ── Browsen ─────────────────────────────────────────────────────────────────

def _scope_clause(scope: list[tuple[str, str]]) -> tuple[str, list[str]]:
    """Der Scope ist klein (Ressourcen × Collections), eine OR-Kette reicht."""
    if not scope:
        return "0", []
    parts = ["(resource_id = ? AND collection_id = ?)"] * len(scope)
    return " OR ".join(parts), [v for pair in scope for v in pair]


def _current_scope(principal: str) -> list[tuple[str, str]]:
    with wbdb_connection.verbindung() as pg_conn:
        return wbdb_connection.current_scope(pg_conn, principal)


def get_tree(principal: str) -> list[dict]:
    """Ressourcen und Buchstaben mit drei Zahlen: wie viele Artikel es gibt,
    wie viele davon ein TL0-Derivat haben und wie viele Relationen tragen.

    Gefiltert über den **live** geprüften Scope. Leerer Scope → leere Liste,
    kein Fehler: dieselbe Konvention wie in wbdb selbst.
    """
    scope = _current_scope(principal)
    if not scope:
        return []

    with local_db.connect() as conn:
        build_id = _require_current_build(conn)
        clause, params = _scope_clause(scope)
        rows = conn.execute(
            f"SELECT resource_id, letter, count(*) AS n, "
            f"       sum(has_tl0) AS tl0, "
            f"       sum(CASE WHEN relation_count > 0 THEN 1 ELSE 0 END) AS with_rel, "
            f"       sum(relation_count) AS rel "
            f"FROM wbdb_index_article WHERE build_id = ? AND ({clause}) "
            f"GROUP BY resource_id, letter ORDER BY resource_id, letter",
            [build_id, *params],
        ).fetchall()

    resources: dict[str, dict] = {}
    for row in rows:
        entry = resources.setdefault(row["resource_id"], {
            "resource_id": row["resource_id"],
            "article_count": 0, "tl0_count": 0, "relation_article_count": 0, "relation_count": 0,
            "letters": [],
        })
        entry["letters"].append({
            "letter": row["letter"],
            "article_count": row["n"],
            "tl0_count": row["tl0"] or 0,
            "relation_article_count": row["with_rel"] or 0,
            "relation_count": row["rel"] or 0,
        })
        entry["article_count"] += row["n"]
        entry["tl0_count"] += row["tl0"] or 0
        entry["relation_article_count"] += row["with_rel"] or 0
        entry["relation_count"] += row["rel"] or 0
    return list(resources.values())


def get_letter_articles(principal: str, resource_id: str, letter: str) -> list[dict]:
    scope = _current_scope(principal)
    with local_db.connect() as conn:
        build_id = _require_current_build(conn)
        clause, params = _scope_clause(scope)
        rows = conn.execute(
            f"SELECT source_path, article_id, lemma, pos, has_tl0, relation_count "
            f"FROM wbdb_index_article "
            f"WHERE build_id = ? AND resource_id = ? AND letter = ? AND ({clause}) "
            f"ORDER BY COALESCE(lemma, article_id) COLLATE NOCASE",
            [build_id, resource_id, letter, *params],
        ).fetchall()
    return [dict(r) | {"has_tl0": bool(r["has_tl0"])} for r in rows]


def search(principal: str, q: str) -> list[dict]:
    q = q.strip()
    if not q:
        return []
    scope = _current_scope(principal)
    with local_db.connect() as conn:
        build_id = _require_current_build(conn)
        clause, params = _scope_clause(scope)
        rows = conn.execute(
            f"SELECT resource_id, letter, source_path, article_id, lemma, has_tl0, relation_count "
            f"FROM wbdb_index_article WHERE build_id = ? AND ({clause}) AND "
            f"(instr(lower(coalesce(lemma, '')), lower(?)) > 0 "
            f" OR instr(lower(article_id), lower(?)) > 0) "
            f"ORDER BY resource_id, letter, COALESCE(lemma, article_id) COLLATE NOCASE "
            f"LIMIT {SEARCH_LIMIT}",
            [build_id, *params, q, q],
        ).fetchall()
    return [dict(r) | {"has_tl0": bool(r["has_tl0"])} for r in rows]


def resolve_selection(
    principal: str,
    resource_ids: Iterable[str],
    resource_letters: Iterable[tuple[str, str]],
    articles: Iterable[tuple[str, str]],
) -> set[tuple[str, str]]:
    """Eine Baum-Auswahl in `(resource_id, source_path)`-Paare auflösen.

    Nur Artikel **mit** TL0-Derivat: Was sich nicht zeichnen lässt, soll auch
    nicht geladen werden. Das Ergebnis sind Kandidaten — das Lesen selbst
    bleibt live und RLS-geprüft (`wbdb/tl0.py`). Ein Artikel, der im Cache
    steht, aber gerade außerhalb des Scopes liegt, wird still ausgelassen.
    """
    scope = _current_scope(principal)
    if not scope:
        return set()

    result: set[tuple[str, str]] = set()
    with local_db.connect() as conn:
        build_id = _require_current_build(conn)
        clause, scope_params = _scope_clause(scope)
        # has_tl0 = 1 in allen drei Zweigen: Eine Auswahl „ganze Ressource"
        # darf keine Artikel einschmuggeln, zu denen es kein Derivat gibt.
        head = ("SELECT source_path FROM wbdb_index_article "
                "WHERE build_id = ? AND has_tl0 = 1 AND resource_id = ?")

        for resource_id in resource_ids:
            rows = conn.execute(
                f"{head} AND ({clause})", [build_id, resource_id, *scope_params]
            ).fetchall()
            result.update((resource_id, r["source_path"]) for r in rows)

        for resource_id, letter in resource_letters:
            rows = conn.execute(
                f"{head} AND letter = ? AND ({clause})",
                [build_id, resource_id, letter, *scope_params],
            ).fetchall()
            result.update((resource_id, r["source_path"]) for r in rows)

        for resource_id, source_path in articles:
            row = conn.execute(
                f"{head} AND source_path = ? AND ({clause})",
                [build_id, resource_id, source_path, *scope_params],
            ).fetchone()
            if row is not None:
                result.add((resource_id, source_path))

    return result
