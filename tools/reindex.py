#!/usr/bin/env python3
"""Den lokalen Artikelindex aus wbdb neu aufbauen.

    uv run python tools/reindex.py                 # mit Relationszählung
    uv run python tools/reindex.py --ohne-zaehlung # nur die Artikelliste

Im Container:

    docker compose exec dictgraph uv run python tools/reindex.py

Dieses Werkzeug hat keine Nutzerverwaltung und damit keinen Admin-Bereich —
der Aufbau läuft hier, nicht über einen Endpunkt, den jeder erreichen kann.
Der Lauf liest den kompletten Bestand; mit Relationszählung auch die
TL0-Inhalte (gut 1 GB), das dauert Minuten statt Sekunden. Er lohnt sich:
Ohne diese Zahl kann der Baum nicht sagen, wo überhaupt Kanten zu erwarten
sind — und wbf trägt im ganzen Bestand keine einzige.
"""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from pdl_lt_dictgraph import settings  # noqa: E402
from pdl_lt_dictgraph.wbdb import connection, index_store  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ohne-zaehlung", action="store_true",
                        help="Relationen nicht zählen (schnell, aber der Baum bleibt stumm)")
    args = parser.parse_args()

    if not connection.configured():
        print("Kein Datenbankzugang: WBDB_READER_USER und WBDB_READER_PASSWORD fehlen "
              "(siehe .env.example).", file=sys.stderr)
        return 2

    print(f"Principal: {settings.wbdb_principal()}")
    print(f"Ablage:    {settings.local_db_path()}")
    if not args.ohne_zaehlung:
        print("Relationen werden mitgezählt — das liest die TL0-Inhalte und dauert.")

    index_store.init_db()
    started = time.monotonic()
    last = [0.0]

    def progress(n: int) -> None:
        now = time.monotonic()
        if now - last[0] > 2:
            last[0] = now
            print(f"  {n:>7} Artikel …", flush=True)

    try:
        status = index_store.rebuild_index(
            triggered_by="tools/reindex.py",
            count_relations=not args.ohne_zaehlung,
            on_progress=progress,
        )
    except index_store.RebuildInProgress as e:
        print(f"Abbruch: {e}", file=sys.stderr)
        return 1
    except Exception as e:  # noqa: BLE001
        print(f"Fehlgeschlagen: {e}", file=sys.stderr)
        return 1

    print(f"\nFertig in {time.monotonic() - started:.0f}s (build_id={status['build_id']}).")
    print(f"  Artikel gesamt:        {status['article_count']:>8}")
    print(f"  davon mit TL0-Derivat: {status['tl0_count']:>8}")
    print(f"  davon mit Relationen:  {status['relation_article_count']:>8}")

    if status["article_count"] == 0:
        print("\nDer Index ist leer. Entweder gibt der Principal nichts frei "
              "(SELECT * FROM auth.current_scope), oder der Bestand ist leer.")
    elif status["tl0_count"] == 0:
        print("\nKein Artikel hat ein TL0-Derivat — der Graph kann daraus nichts zeichnen.\n"
              "Im Repository pdl-lt-wbdb erzeugt `ingest/erzeuge_tl0.py` sie.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
