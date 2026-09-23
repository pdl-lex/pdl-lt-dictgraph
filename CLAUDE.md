# pdl-lt-dictgraph

Wörterbuch-Graph: Verweisstruktur von TEI-Lex-0-Artikeln als Netzwerk.
**Python-Backend (FastAPI) + React-Frontend (Vite).**

## Architektur

```
pdl_lt_dictgraph/
  core/          Reine Logik (lxml), KEIN Web-/Framework-Bezug
    graph.py       Parsen und Graphaufbau aus TL0
    data.py        Upload-Sessions, ZIP, Scan, Materialisierung aus wbdb
    graph_store.py Katalog vorberechneter Graphen
    limits.py      Serverseitige Grenzen
  api/           FastAPI über core/
    main.py        App; registriert Router unter /api; serviert frontend/dist unter /
    routers/       data.py  db_index.py  graph.py  graphs.py  settings.py
  wbdb/          Read-only-Zugriff auf die Postgres-DB wbdb
    connection.py  verbindung(), als(conn, principal), current_scope()
    index_store.py SQLite-Cache des Artikelbestands
    load_jobs.py   Hintergrundaufträge für größere Ladevorgänge
  store/sqlite.py  Lokale SQLite-Verbindung (nur für den Index-Cache)

frontend/src/
  styles/   tokens.css (Design-Handoff, unverändert), app.css
  design/   icons.tsx, widgets.tsx, ui.tsx
  layout/   Header, Rail, ConfigPane, ResultsPane, StatusBar,
            CommandPalette, Mobile, DataDialog, DbTree
  graph/    D3-Darstellung und Graph-Steuerung
  state/    workbench.tsx
  api/      client.ts
  config/   i18n.ts (de/en)
```

## Kernprinzipien

- **Zwei Stufen, ein Seam.** Upload und Datenbankauswahl enden beide bei einem
  serverseitigen `directory`; `POST /api/graph/build` macht daraus einen Graphen
  unter einer `graph_id`. Vorberechnete Graphen (Upload/Katalog) springen direkt
  in Stufe 2. Eine wbdb-Auswahl wird in eine gewöhnliche Upload-Session
  materialisiert und ist danach von einem Upload nicht zu unterscheiden.
- **Relationen zweimal, mit verschiedener Bedeutung.** Beim *Bauen* entscheiden
  sie, welche Kanten entstehen; beim *Anzeigen* sind sie ein Filter über einen
  bereits gebauten Graphen.
- **TL0, nicht BDO-XML.** Aus der Datenbank wird `source.derivative` mit
  `form = 'tl0'` gelesen, nicht `source.document`.
- **Graph-Eignung ist keine Rechtefrage.** Angeboten wird, was ein TL0-Derivat
  hat. Der Principal (`anon`) entscheidet, welche Wörterbücher sichtbar sind —
  nicht, welche Daten sich zeichnen lassen.

## wbdb-Anbindung

Rolle `wbdb_dictgraph`, Principal fest `anon`, keine Nutzerverwaltung.

- Jede lesende Transaktion geht durch `als(conn, principal)`. Ohne gesetzten
  Principal kommt **still null Zeilen** zurück, kein Fehler — das ist die
  häufigste Fehlerursache bei leeren Ergebnissen.
- `set_config('wbdb.principal', %s, true)` statt `SET LOCAL`: `SET` nimmt keine
  Parameter, und der Principal darf nie in die Anweisung hineinformatiert werden.
- Der SQLite-Cache entscheidet nur, was im Baum *angeboten* wird. Das Laden
  bleibt live und RLS-geprüft. Jede Browse-Anfrage filtert gegen ein **live**
  gelesenes `auth.current_scope`, nie gegen einen beim Reindex eingefrorenen.
- Grundlagendokument: `pdl-lt-wbdb/readme/Readme Access WBDB.md`.

## Design

Folgt dem Handoff in `pdl-lt-design/design_handoff_tools/`.
`frontend/src/styles/tokens.css` ist **unverändert** von dort übernommen — wer
Farben ändern will, ändert sie dort im Design-Repo, nicht hier. Alle Farben
kommen aus `--lt-*`-Variablen; fest verdrahtete Hexwerte sind ein Fehler.
Dark Mode über `data-theme` auf `:root`. Tabs gibt es im Designsystem nicht,
stattdessen `Segmented`.

Vorbilder für den Nachbau: `pdl-lt-dictconsistency_v2` (Workbench-Shell,
Daten-Dialog, DB-Baum) und `pdl-lt-sg-predict_v2` (`design/ui.tsx`).

## Entwicklung

```bash
uv run uvicorn pdl_lt_dictgraph.api.main:app --reload   # :8000, /docs
cd frontend && npm run dev                              # :5173, proxyt /api
uv run pytest
```

## Memory

Projektspezifisches Claude-Memory liegt unter `.claude/memory/`, Index in
`.claude/MEMORY.md`. Dort stehen die Begründungen hinter den Entscheidungen,
die gemessenen Kennzahlen des Bestands und der offene Stand der
Datenbank-Anbindung.
