"""Verbindung zu wbdb — Rolle `wbdb_dictgraph`, rein lesend.

Übernommen aus `pdl-lt-dictconsistency_v2/wbdb/connection.py`
(siehe pdl-lt-wbdb/readme/Readme Access WBDB.md §4), ohne `index_principal()`:
Dort gibt es einen Principal je angemeldetem Menschen, weshalb der Index-Cache
ein Obermenge aller Sichten sein muss. Hier gibt es genau einen Principal
(`anon`), also baut der Index unter demselben — der Cache ist per Konstruktion
nie breiter oder schmaler als das, was ein Nutzer sehen darf.
"""
from __future__ import annotations

import os
from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
from dotenv import load_dotenv
from psycopg_pool import ConnectionPool

from .. import settings

load_dotenv()

_pool: ConnectionPool | None = None


def configured() -> bool:
    """Ohne Zugangsdaten bleibt die Datenbank-Auswahl aus — lokal und in Tests
    ist das der Normalfall, kein Fehler."""
    return bool(os.environ.get("WBDB_READER_USER") and os.environ.get("WBDB_READER_PASSWORD"))


def _conninfo() -> dict:
    return dict(
        # 127.0.0.1 statt "localhost": unter Windows läuft sonst erst der
        # IPv6-Versuch in ein Timeout — rund zwei Minuten je Verbindungsaufbau.
        host=os.environ.get("POSTGRES_HOST", "127.0.0.1"),
        port=os.environ.get("POSTGRES_PORT", "5433"),
        dbname=os.environ.get("POSTGRES_DB", "wbdb"),
        user=os.environ["WBDB_READER_USER"],
        password=os.environ["WBDB_READER_PASSWORD"],
    )


def init_pool() -> None:
    """Einmal beim App-Start. Fehlende Zugangsdaten sind kein Fehler:
    `verbindung()` verbindet dann weiterhin bei Bedarf."""
    global _pool
    if _pool is not None or not configured():
        return
    _pool = ConnectionPool(kwargs=_conninfo(), min_size=1, max_size=10, open=True)


def close_pool() -> None:
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None


def verbindung() -> psycopg.Connection:
    if _pool is not None:
        return _pool.connection()
    return psycopg.connect(**_conninfo())


def pruefverbindung(timeout_s: int = 5) -> psycopg.Connection:
    """Eine Verbindung am Pool vorbei, mit kurzem Timeout — nur für die
    Erreichbarkeitsprüfung. Der Pool wartet bei unerreichbarer Datenbank
    30 s auf eine Verbindung; so lange darf die Statusanzeige nicht hängen."""
    return psycopg.connect(**_conninfo(), connect_timeout=timeout_s)


def ziel() -> str:
    """host:port/db — für Meldungen, damit sichtbar ist, *welche* Datenbank
    nicht erreicht wurde."""
    info = _conninfo()
    return f"{info['host']}:{info['port']}/{info['dbname']}"


@contextmanager
def als(conn: psycopg.Connection, principal: str | None = None) -> Iterator[psycopg.Connection]:
    """Eine Transaktion, die für genau diesen Principal läuft.

    **Ohne gesetzten Principal liefert jede Abfrage still null Zeilen** — keinen
    Fehler. Eine leere Ergebnismenge, wo Daten erwartet werden, ist fast immer
    dieser Fall (Readme Access WBDB.md §2).

    `set_config(..., true)` statt `SET LOCAL`: `SET` nimmt keine Parameter, und
    wer den Principal in die Anweisung hineinformatiert, baut sich eine
    Injektionsstelle an genau der Stelle, an der die Identität festgelegt wird.
    Das dritte Argument `true` bedeutet dasselbe wie `LOCAL` — die Angabe
    verfällt mit der Transaktion und reist nicht mit einer an den Pool
    zurückgegebenen Verbindung weiter.
    """
    with conn.transaction():
        conn.execute(
            "SELECT set_config('wbdb.principal', %s, true)",
            (principal or settings.wbdb_principal(),),
        )
        yield conn


def current_scope(conn: psycopg.Connection, principal: str | None = None) -> list[tuple[str, str]]:
    """`(resource_id, collection_id)`-Paare, die der Principal sehen darf.

    Klein by construction, deshalb bei jeder Anfrage live geprüft statt
    gecacht: Ein entzogener Grant wirkt damit sofort, ohne Reindex.
    """
    with als(conn, principal) as c:
        return [(r[0], r[1]) for r in c.execute(
            "SELECT resource_id, collection_id FROM auth.current_scope").fetchall()]
