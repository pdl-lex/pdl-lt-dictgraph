---
name: dictgraph-datenbank-offene-schritte
description: Der DB-Pfad in pdl-lt-dictgraph ist fertig programmiert, aber nie gegen eine laufende wbdb gelaufen — vier Schritte fehlen
metadata:
  type: project
---

Stand 2026-09-11: Die wbdb-Anbindung ist vollständig implementiert und
getestet, aber **nur gegen nachgebildete Daten** — die Tests ersetzen
`index_store._current_scope`. Gegen eine laufende Datenbank lief sie nie.

Vier Schritte, in dieser Reihenfolge (ausführlich im README):

1. Rolle `wbdb_dictgraph` in `pdl-lt-wbdb/sql/rollen.sql` — an **zwei**
   Stellen: VALUES-Liste **und** `GRANT wbdb_reader TO …`. Ohne die zweite
   scheitert jede Abfrage mit `permission denied for view article`, was gerade
   nicht nach dem vertrauten „leeres Ergebnis = Principal fehlt" aussieht.
   Rollen reisen nicht im pg_dump mit: lokal *und* auf der VM anzulegen.
2. `bash restore.sh wbdb_2026-08.dump` in `pdl-lt-wbdb` — die lokale Datenbank
   ist leer, es gibt weder Schema `source` noch `auth`. Der Container läuft.
3. TL0-Derivate erzeugen (`ingest/erzeuge_tl0.py` in pdl-lt-wbdb).
4. `uv run python tools/reindex.py` — liest den kompletten Bestand samt
   TL0-Inhalten und zählt Relationen je Artikel.

**Why:** Der Code behandelt „nicht eingerichtet", „kein Index", „keine
TL0-Derivate" und „keine Freigaben" bewusst als vier unterscheidbare Zustände
mit eigenen Meldungen — aber ob die Abfragen gegen das echte Schema laufen,
ist ungeprüft.

**How to apply:** Vor einer Abnahme des Datenbank-Tabs erst diese vier
Schritte, dann `tests/test_wbdb_integration.py` schreiben (die Vorlage steht in
`pdl-lt-dictconsistency_v2/tests/`, sie überspringt sich still ohne
erreichbare Datenbank). Zahlen zum Erwarten: [[bdo-relationen-nur-in-bwb]].
