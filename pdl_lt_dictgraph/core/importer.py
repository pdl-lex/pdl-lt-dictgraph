"""Vorberechnete Graphen einlesen (JSON oder CSV).

Ersetzt `parseJsonData`/`parseCsvData` aus `PrecomputedDataPanel.tsx`. Beide
Vorlagen nahmen jede Datei, wie sie kam:

- `parseCsvData` (`:82`) zerlegte Zeilen mit `split(',')` — ein Anführungszeichen
  oder ein Komma im Feld zerlegte den Datensatz still falsch.
- `parseJsonData` (`:75`) übernahm `type` ungeprüft. Ein `type: "synonym"`
  führte im Graphen zu `edgeColors[undefined]` (keine Linienfarbe) und
  `url(#arrow-synonym)` (keine Pfeilspitze) — unsichtbare Kanten statt einer
  Fehlermeldung.

Hier wird beides geprüft und gemeldet.
"""
from __future__ import annotations

import csv
import io
import json

from .graph import RawEdge, build_graph_data
from .models import RELATION_TYPES, GraphData, GraphMeta


class ImportError_(ValueError):
    """Die Datei lässt sich nicht als Graph lesen."""


def _coerce_type(raw: object, *, where: str, notes: list[str]) -> str | None:
    value = (str(raw).strip() if raw is not None else "") or "compound"
    if value not in RELATION_TYPES:
        notes.append(f"{where}: unbekannter Relationstyp {value!r} — Kante übersprungen.")
        return None
    return value


def _endpoint(raw: object) -> str:
    """`source`/`target` dürfen auch Objekte mit `id` sein — so schreibt es
    d3 zurück, nachdem die Simulation die Kanten aufgelöst hat."""
    if isinstance(raw, dict):
        return str(raw.get("id", "")).strip()
    return str(raw or "").strip()


def from_json(text: str) -> tuple[GraphData, list[str]]:
    notes: list[str] = []
    try:
        raw = json.loads(text)
    except json.JSONDecodeError as e:
        raise ImportError_(f"Kein gültiges JSON: {e.msg} (Zeile {e.lineno}).") from e
    if not isinstance(raw, dict):
        raise ImportError_("Erwartet wird ein Objekt mit 'nodes' und 'links'.")

    # Der Vorgänger schrieb 'links', las aber auch 'edges' — beides bleibt gültig.
    links = raw.get("links")
    if links is None:
        links = raw.get("edges")
    if links is None:
        raise ImportError_("Weder 'links' noch 'edges' gefunden.")
    if not isinstance(links, list):
        raise ImportError_("'links' muss eine Liste sein.")

    labels: dict[str, str] = {}
    for node in raw.get("nodes") or []:
        if isinstance(node, dict) and node.get("id"):
            node_id = str(node["id"])
            if node.get("label"):
                labels[node_id] = str(node["label"])

    edges: list[RawEdge] = []
    for i, link in enumerate(links, start=1):
        if not isinstance(link, dict):
            notes.append(f"Kante {i}: kein Objekt — übersprungen.")
            continue
        source, target = _endpoint(link.get("source")), _endpoint(link.get("target"))
        if not source or not target:
            notes.append(f"Kante {i}: 'source' oder 'target' fehlt — übersprungen.")
            continue
        edge_type = _coerce_type(link.get("type"), where=f"Kante {i}", notes=notes)
        if edge_type is None:
            continue
        edges.append(RawEdge(source, target, edge_type))  # type: ignore[arg-type]

    if not edges:
        raise ImportError_("Die Datei enthält keine verwendbaren Kanten.")

    # Ein vorberechneter Graph bringt keine <entry> mit: Knoten gelten als
    # aufgelöst, wenn sie in der 'nodes'-Liste stehen.
    data = build_graph_data(edges, entry_ids=labels.keys() or [])
    if labels:
        data = GraphData(
            nodes=[n.model_copy(update={"label": labels.get(n.id, n.label)}) for n in data.nodes],
            edges=data.edges,
        )
    return data, notes


def from_csv(text: str) -> tuple[GraphData, list[str]]:
    """Spalten `source_node,target_node,type` — mit echtem CSV-Leser, damit
    Anführungszeichen und eingebettete Kommata halten."""
    notes: list[str] = []
    reader = csv.reader(io.StringIO(text))
    rows = [r for r in reader if r and any(c.strip() for c in r)]
    if not rows:
        raise ImportError_("Die Datei ist leer.")
    if rows[0] and rows[0][0].strip().lower().startswith("source"):
        rows = rows[1:]

    edges: list[RawEdge] = []
    for i, row in enumerate(rows, start=1):
        if len(row) < 2:
            notes.append(f"Zeile {i}: weniger als zwei Spalten — übersprungen.")
            continue
        source, target = row[0].strip(), row[1].strip()
        if not source or not target:
            notes.append(f"Zeile {i}: leere Quelle oder leeres Ziel — übersprungen.")
            continue
        edge_type = _coerce_type(row[2] if len(row) > 2 else None, where=f"Zeile {i}", notes=notes)
        if edge_type is None:
            continue
        edges.append(RawEdge(source, target, edge_type))  # type: ignore[arg-type]

    if not edges:
        raise ImportError_("Die Datei enthält keine verwendbaren Kanten.")
    # CSV kennt keine Knotenliste — alles ist nur über Kanten bekannt.
    return build_graph_data(edges, entry_ids=[]), notes


def from_upload(filename: str, content: bytes) -> tuple[GraphData, GraphMeta]:
    text = content.decode("utf-8", errors="replace")
    lower = filename.lower()
    if lower.endswith(".json"):
        data, notes = from_json(text)
    elif lower.endswith(".csv"):
        data, notes = from_csv(text)
    else:
        raise ImportError_("Nur .json- oder .csv-Dateien.")

    from collections import Counter
    by_type = Counter(e.type for e in data.edges)
    meta = GraphMeta(
        id="",
        title=filename.rsplit(".", 1)[0],
        source_kind="imported",
        node_count=len(data.nodes),
        edge_count=len(data.edges),
        edge_counts_by_type={t: by_type.get(t, 0) for t in RELATION_TYPES},
        resolved_node_count=sum(1 for n in data.nodes if n.resolved),
        notes=notes,
    )
    return data, meta
