"""Lokale SQLite-Datei für den wbdb-Artikelindex.

Ohne Nutzerverwaltung gibt es kein `auth`-Paket — dieser Cache ist der einzige
lokale Zustand. In `pdl-lt-dictconsistency_v2` hing `index_store.py` an
`auth/db.py:39-56`; das ist die einzige Kopplung, die beim Portieren zu lösen
war.
"""
from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager

from .. import settings


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    path = settings.local_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    # WAL: Der Reindex schreibt in Stapeln, während die Browse-Abfragen weiter
    # lesen wollen, statt zu blockieren.
    conn.execute("PRAGMA journal_mode = WAL")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()
