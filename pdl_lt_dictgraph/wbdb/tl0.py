"""TL0-Artikel aus wbdb holen und als Dateien ablegen.

Das ist die wbdb-Hälfte dessen, was in `pdl-lt-dictconsistency_v2` in
`core/data.py:262-398` steht. Sie liegt hier statt in `core/`, weil sie —
anders als die Dateilogik — ohne psycopg nicht läuft; damit entfällt der
verzögerte Import, den die Vorlage dort braucht.

**Der eine inhaltliche Unterschied:** dictconsistency liest `source.document`,
also das gelieferte BDO-XML. Der Graph braucht das abgeleitete TEI Lex-0, also
`source.derivative` mit `form = 'tl0'`.

Nach dem Lauf ist das Ergebnis eine ganz gewöhnliche Upload-Session: Von hier
an ist eine Datenbankauswahl von einem Upload nicht mehr zu unterscheiden.
"""
from __future__ import annotations

from collections.abc import Callable, Iterable

import psycopg

from ..core import data
from .connection import als, pruefverbindung, verbindung, ziel

# Ein vorkombinierter Schlüssel statt zweier paralleler Arrays. Gemessen an
# echten Daten (5000 Artikel, eine Ressource): Der Zwei-Spalten-Join wählte
# einen Merge-Join über die fast konstante resource_id und filterte
# source_path erst danach — bei geringer Kardinalität entartet das zum
# Kreuzprodukt (172 Mio. Zeilenvergleiche, über zwei Minuten). Der kombinierte
# Schlüssel macht daraus einen einzelnen Scan mit `= ANY(...)`: dieselben 5000
# Artikel in rund zwei Sekunden.
#
# Der Trenner muss in keiner id vorkommen, damit
# resource_id="ab" + source_path="c" nicht auf "a" + "bc" passt.
_PAIR_SEP = "\x01"

_TL0_BY_PATH_QUERY = """
    SELECT a.article_id, a.resource_id, a.source_path, d.content
    FROM source.article a
    JOIN source.derivative d
      ON d.source_sha256 = a.content_sha256 AND d.form = 'tl0'
    WHERE (a.resource_id || chr(1) || a.source_path) = ANY(%(keys)s::text[])
"""


def materialize_selection(
    pairs: set[tuple[str, str]],
    *,
    principal: str | None = None,
    on_progress: Callable[[int], None] | None = None,
) -> dict:
    """Eine `(resource_id, source_path)`-Auswahl in eine neue Session schreiben.

    Der Dateiname ist der `source_path` — eindeutig innerhalb des aktuellen
    Imports, was `article_id` ausdrücklich nicht ist (219 ids stehen für zwei
    oder drei Artikel).

    Der Inhalt aus der Datenbank gilt als vertrauenswürdig: keine
    Größengrenzen, keine Magic-Byte-Prüfung wie beim Upload. Die Absicherung
    gegen Pfad-Ausbruch bleibt trotzdem — `source_path` ist Fremdtext, sobald
    jemand ihn in die Datenbank schreiben kann.
    """
    session_id, dest = data.new_session()
    dest_resolved = dest.resolve()

    # Zielverzeichnisse einmal vorab anlegen, nicht je Datei. Gemessen an bwb
    # (34.496 Artikel, 29 Buchstabenordner): die rund 34.470 überflüssigen
    # mkdir-Aufrufe kosteten 165 der 178 Sekunden Gesamtlaufzeit.
    source_paths = [source_path for _, source_path in pairs]
    distinct_dirs = {(dest / sp).resolve().parent for sp in source_paths}
    for target_dir in distinct_dirs:
        if target_dir.is_relative_to(dest_resolved):
            target_dir.mkdir(parents=True, exist_ok=True)

    keys = [f"{resource_id}{_PAIR_SEP}{source_path}" for resource_id, source_path in sorted(pairs)]

    written = 0
    with verbindung() as conn, als(conn, principal):
        # Benannter Cursor = serverseitig; der Bestand ist gut 1 GB, fetchall()
        # holte ihn vollständig in den Arbeitsspeicher.
        with conn.cursor(name=f"materialize_{session_id}") as cur:
            cur.itersize = 200
            cur.execute(_TL0_BY_PATH_QUERY, {"keys": keys})
            for article_id, _resource_id, source_path, content in cur:
                target = (dest / source_path).resolve()
                if not target.is_relative_to(dest_resolved):
                    print(f"SICHERHEIT: source_path bricht aus: {source_path!r} ({article_id})")
                    continue
                if target.parent not in distinct_dirs:
                    target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(bytes(content))
                written += 1
                if on_progress:
                    on_progress(written)

    files = data.scan(dest)
    errors: list[str] = []
    if not written:
        errors.append(
            "Kein Artikel der Auswahl hat ein TL0-Derivat. "
            "Im Repository pdl-lt-wbdb erzeugt `ingest/erzeuge_tl0.py` sie."
        )
    elif written < len(pairs):
        errors.append(
            f"{len(pairs) - written} von {len(pairs)} Artikeln haben kein TL0-Derivat "
            f"und wurden ausgelassen."
        )
    return {
        "directory": str(dest),
        "session_id": session_id,
        "file_count": len(files),
        "files": files,
        "errors": errors,
    }


def load_article(resource_id: str, source_path: str, *, principal: str | None = None) -> str:
    """Ein einzelnes TL0-Dokument direkt lesen, ohne etwas zu schreiben."""
    key = f"{resource_id}{_PAIR_SEP}{source_path}"
    with verbindung() as conn, als(conn, principal):
        row = conn.execute(_TL0_BY_PATH_QUERY, {"keys": [key]}).fetchone()
    if row is None:
        raise FileNotFoundError(source_path)
    return bytes(row[3]).decode("utf-8", errors="replace")


def probe(principal: str | None = None) -> dict:
    """Live prüfen, ob die Datenbank erreichbar ist und TL0-Daten zeigt.

    Unabhängig vom Index-Cache: Ohne Reindex hieße es sonst nur „kein Index",
    und niemand wüsste, ob die Datenbank überhaupt antwortet.

    `reachable=False` heißt: keine Verbindung (Host, Port, Passwort).
    `reachable=True` mit `error` heißt: verbunden, aber die Abfrage scheitert
    (fehlendes Schema, fehlende Mitgliedschaft in `wbdb_reader`).
    `tl0_available=False` heißt: verbunden, Principal gesetzt, und trotzdem
    kein einziges TL0-Derivat sichtbar.
    """
    try:
        conn = pruefverbindung()
    except psycopg.Error as e:
        return {"reachable": False, "tl0_available": None,
                "error": f"{ziel()}: {str(e).strip()}"}
    try:
        with conn, als(conn, principal) as c:
            row = c.execute(
                "SELECT EXISTS (SELECT 1 FROM source.article a JOIN source.derivative d "
                "ON d.source_sha256 = a.content_sha256 AND d.form = 'tl0')").fetchone()
    except psycopg.Error as e:
        return {"reachable": True, "tl0_available": None, "error": str(e).strip()}
    return {"reachable": True, "tl0_available": bool(row[0]), "error": None}


def resource_labels(principal: str | None = None) -> dict[str, str]:
    """Anzeigenamen der Wörterbücher, damit der Baum nicht `wbf` zeigen muss."""
    with verbindung() as conn, als(conn, principal) as c:
        rows = c.execute("SELECT resource_id, label FROM source.resource").fetchall()
    return {r[0]: r[1] for r in rows}


def available(principal: str | None = None) -> Iterable[tuple[str, str]]:
    """Was der Principal gerade sehen darf — für die Statuszeile."""
    from .connection import current_scope

    with verbindung() as conn:
        return current_scope(conn, principal)
