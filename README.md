# pdl-lt-dictgraph

Wörterbuch-Graph: zeichnet die Verweisstruktur lexikografischer Artikel
(Komposita, Ableitungen, Wortfamilie, Etymologie) als Netzwerk.

Eingabe sind **TEI-Lex-0-Dateien** (TL0). Die Kanten kommen aus
`xr[@subtype="compound"|"derivative"|"family"]/ref/@target` und aus
`etym/ref/@target`; ein Knoten ist ein `entry/@xml:id` bzw. ein `ref/@target`.

Teil der LexoTerm-Werkzeuge der BAdW (Plattform für Digitale Lexikographie),
veröffentlicht unter `dictgraph.tools.lexoterm.de`.

## Vier Wege zu den Daten

| | Weg |
|---|---|
| a | **Upload** einzelner XML-Dateien, eines ZIP-Archivs oder eines ganzen Ordners |
| b | **Datenbank** — Auswahl aus `pdl-lt-wbdb` (Wörterbuch → Buchstabe → Artikel) |
| c | **Vorberechneten Graphen hochladen** (JSON oder CSV) |
| d | **Katalog** — hinterlegte, vorberechnete Graphen auswählen |

Die Wege a und b liefern XML und laufen durch den serverseitigen Parser; c und
d liefern den Graphen fertig. Alle vier enden bei einer `graph_id` — ab dort
ist der weitere Weg derselbe.

## Starten

Zwei Prozesse, zwei Terminals.

**Backend** (Repository-Wurzel), Port 8000, API-Dokumentation unter `/docs`:

```bash
uv run uvicorn pdl_lt_dictgraph.api.main:app --reload
```

**Frontend**, Port 5173:

```bash
cd frontend
npm install        # nur beim ersten Mal
npm run dev
```

Gearbeitet wird unter **<http://localhost:5173>** — dort greift der
Vite-Proxy, der `/api` an `:8000` weiterreicht.

> Vite bindet an `localhost`, und das löst auf **IPv6 (`[::1]`)** auf.
> `http://127.0.0.1:5173` läuft deshalb ins Leere, `http://localhost:5173`
> funktioniert. Wer die IPv4-Adresse braucht: `npm run dev -- --host 127.0.0.1`.

**Alles in einem Prozess** — so läuft es auch im Container:

```bash
cd frontend && npm run build && cd ..
uv run uvicorn pdl_lt_dictgraph.api.main:app
```

Frontend und API kommen dann beide von <http://localhost:8000>.

Ohne `.env` funktioniert alles außer dem Datenbank-Tab; der meldet
„Kein Datenbankzugang eingerichtet“.

## Tests

```bash
uv run pytest                  # 102 Tests
cd frontend && npm run build   # tsc -b && vite build
cd frontend && npm run lint
```

Die Tests laufen ohne Datenbank: Der Index-Cache wird geprüft, indem der
einzige Punkt ersetzt wird, an dem er Postgres braucht (`_current_scope`).

## Datenbankzugriff

Der Zugriff auf `pdl-lt-wbdb` läuft über die Rolle `wbdb_dictgraph` (rein
lesend) und den Principal `anon` — das Werkzeug hat **keine Nutzerverwaltung**.
Zugangsdaten kommen aus `.env` (Vorlage: `.env.example`), nie aus dem
Repository.

Gelesen wird `source.derivative` mit `form = 'tl0'`, nicht `source.document`:
Der Graph braucht das abgeleitete TEI Lex-0, nicht das gelieferte BDO-XML.

Die maßgebliche Beschreibung der Datenbank steht in
`pdl-lt-wbdb/readme/Readme Access WBDB.md`.

### Noch nötige Schritte

Der Code ist fertig, die Anbindung ist es noch nicht. Vier Dinge fehlen, in
dieser Reihenfolge:

**1 · Die Rolle `wbdb_dictgraph` anlegen** — in `pdl-lt-wbdb/sql/rollen.sql`,
und zwar an **zwei** Stellen:

```sql
-- in der VALUES-Liste:
('wbdb_dictgraph',       true,  false),

-- und in der Mitgliedschaftszeile:
GRANT wbdb_reader TO wbdb_ingest, wbdb_dictconsistency, wbdb_sgpredict,
                     wbdb_dictgraph, wbdb_admin_ui, wbdb_dump;
```

Die zweite Zeile ist die, die man vergisst. Alle SELECT-Rechte hängen an
`wbdb_reader`; ohne die Mitgliedschaft verbindet sich die Rolle anstandslos
und jede Abfrage scheitert dann mit `permission denied for view article` — was
gerade *nicht* nach dem vertrauten „leeres Ergebnis = Principal nicht gesetzt“
aussieht.

Danach das Skript laufen lassen und ein Passwort setzen (nie per `ALTER ROLE`
mit Klartext, sondern mit `\password`, das einen SCRAM-Hash schickt):

```bash
docker exec -i wbdb psql -U pdlwh -d wbdb -v ON_ERROR_STOP=1 -f /sql/rollen.sql
docker exec -it wbdb psql -U pdlwh -d wbdb -c '\password wbdb_dictgraph'
```

Rollen sind clusterweit und reisen **nicht** im `pg_dump` mit — das ist lokal
*und* auf der VM zu tun.

**2 · Die lokale Datenbank befüllen.** Der Container `wbdb` läuft, aber die
Datenbank ist leer: Es gibt weder das Schema `source` noch `auth`. Im
Repository `pdl-lt-wbdb`:

```bash
bash restore.sh wbdb_2026-08.dump
```

Prüfen lässt sich das mit `SELECT * FROM auth.current_scope;` unter
`SET LOCAL wbdb.principal = 'anon';` — kommt nichts zurück, fehlt der Grant.

**3 · TL0-Derivate erzeugen.** Ohne sie bleibt der Baum leer, und das Werkzeug
sagt es auch so. Im Repository `pdl-lt-wbdb`:

```bash
uv run ingest/erzeuge_tl0.py
```

Der Zustand ist jederzeit ablesbar: die Statuszeile zeigt `TL0: n / m`, und
`GET /api/data/db-index/status` liefert dieselben Zahlen. Drei Zustände sind
bewusst unterscheidbar — *nicht eingerichtet*, *kein Index aufgebaut*, *keine
TL0-Derivate*.

**4 · Den Index aufbauen** — erst wenn 1 bis 3 stehen:

```bash
uv run python tools/reindex.py
```

Der Lauf liest den kompletten Bestand **samt TL0-Inhalten** (gut 1 GB) und
zählt je Artikel die Relationen; das dauert Minuten, nicht Sekunden.
`--ohne-zaehlung` überspringt das, dann kann der Baum aber nicht mehr sagen,
wo überhaupt Kanten zu erwarten sind — und genau das ist hier wichtig:

| Wörterbuch | Artikel | compound | derivative | family | Etymologie |
|---|---:|---:|---:|---:|---:|
| wbf | 73.950 | 0 | 0 | 0 | **0** |
| dibs | 42.507 | 0 | 0 | 0 | 6.779 |
| bwb | 34.494 | 3.411 | 1.316 | **0** | 3.979 |

(gemessen am 2026-09-11 über `Wörterbuchdaten/bdo-tl0/`)

**wbf trägt im gesamten Bestand keine einzige Relation**, dibs nur
Etymologie — der Graph ist praktisch ein BWB-Werkzeug. `family` ist überall
leer. Der Baum graut leere Wörterbücher aus und zeigt je Ebene, wie viele
Artikel Relationen tragen; ohne die Zählung aus Schritt 4 kann er das nicht.

Kein Admin-Bereich: Der Neuaufbau läuft über das CLI-Werkzeug, weil er den
kompletten Bestand liest. Der Endpunkt `POST /api/data/db-index/rebuild`
existiert, verlangt aber `DICTGRAPH_ADMIN_TOKEN`.

## Produktion

`Dockerfile` ist mehrstufig: Node baut `frontend/dist`, das Python-Image
installiert das Backend und kopiert den Build; uvicorn liefert API (`/api`)
und Frontend (`/`) auf Port 8000 aus. Aller persistente Zustand liegt unter
`/data` (Upload-Sessions, Graph-Katalog, SQLite-Index).

Beim Deployment sind noch anzupassen:

- `pdl-lt-tools/compose.yml`, Dienst `dictgraph`: `ports: "8085:80"` →
  `"8085:8000"`, dazu `env_file` für die wbdb-Zugangsdaten und ein Bind-Mount
  auf `/data`. (Die Datei ist ohnehin veraltet — sie mappt `dictconsistency`
  noch auf Reflex-Ports.)
- `pdl-deployment/conf/Caddyfile` bleibt **unverändert**: Der veröffentlichte
  Port 8085 ändert sich nicht.

## Lizenz

Quellcode und Dokumentation: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/),
© 2026 Wolfgang Huang, Bayerische Akademie der Wissenschaften.
Ausnahmen (Daten, Logo, Fremdkomponenten) stehen in [`LICENSE`](LICENSE).
