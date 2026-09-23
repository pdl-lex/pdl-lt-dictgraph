"""TEI Lex-0 → Graph.

Portierung von `src/hooks/useXmlParser.ts` (das seinerseits aus
`Backups/pdl-lt-wbgraph/parse_bdo_xml.py` hervorging). Zwei Abweichungen von
der Vorlage, beide gewollt:

1. **Alle `<entry>` je Dokument**, nicht nur das erste. `useXmlParser.ts:35`
   nahm `getElementsByTagNameNS(…,'entry')[0]`. Gegen den bwb-Bestand gemessen:
   35.080 `<entry>` in 34.494 Dateien — 587 Artikel fielen unter den Tisch.
   Aus der Datenbank kommt zwar ein Artikel je Datei, hochgeladene
   Sammeldateien aber nicht.

2. **Immer alle Relationstypen.** In der Vorlage war die Typauswahl sowohl ein
   Bau- als auch ein Anzeigeparameter: Ein mit `family: false` gebauter Graph
   konnte Wortfamilien nie zeigen, obwohl das Häkchen weiter angeboten wurde —
   ein unerklärlich leeres Ergebnis. Der Bau nimmt jetzt alles auf; die Auswahl
   ist reiner Anzeigefilter.

Die Vorlagen unterscheiden sich in zwei Feinheiten (Nachfahren- statt
Kind-`ref`s je `xr`, alle statt nur des ersten `<etym>`). Gegen bwb/A, wbf/B
und dibs/B liefern beide identische Kanten — die TL0-Auszeichnung verschachtelt
weder `xr`, noch trägt ein `<entry>` zwei `<etym>`. Hier gilt die großzügigere
Lesart; `tests/test_graph_build.py` hält sie fest, damit eine künftige
Auszeichnungsänderung auffällt statt still Kanten zu verlieren.
"""
from __future__ import annotations

import time
from collections import Counter
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from pathlib import Path

from lxml import etree

from .models import (
    RELATION_TYPES,
    BuildReport,
    FileReport,
    GraphData,
    GraphEdge,
    GraphMeta,
    GraphNode,
    NodeRole,
    RelationType,
)
from .source import XmlFileRef, make_parser

TEI_NS = "http://www.tei-c.org/ns/1.0"
XML_NS = "http://www.w3.org/XML/1998/namespace"

_ENTRY = f"{{{TEI_NS}}}entry"
_XR = f"{{{TEI_NS}}}xr"
_ETYM = f"{{{TEI_NS}}}etym"
_REF = f"{{{TEI_NS}}}ref"
_XML_ID = f"{{{XML_NS}}}id"

#: `xr/@subtype` → Kantentyp. `etymology` kommt nicht aus einem `xr`, sondern
#: aus `<etym>`, und steht deshalb nicht in dieser Abbildung.
_XR_SUBTYPES: dict[str, RelationType] = {
    "compound": "compound",
    "derivative": "derivative",
    "family": "family",
}


def label_from_id(node_id: str) -> str:
    """`bwb__Datschi` → `Datschi`.

    Alle gemessenen Ziel-ids tragen genau ein `__`; die Vorlagen wichen bei
    mehr als einem voneinander ab (`split('__')[1]` gegen das letzte Segment).
    Hier gilt das letzte Segment, wie im Frontend.
    """
    parts = node_id.split("__")
    return parts[-1] if len(parts) > 1 else node_id


def _top_level_entries(root) -> list:
    """Die `<entry>` eines Dokuments, die nicht selbst in einem `<entry>` liegen.

    TEI Lex-0 verschachtelt Unter-Einträge (in bwb hängen sie unter `<sense>`).
    Sie tragen **dokumentlokale** ids: `id2` kommt 284-mal im Bestand vor,
    `id11` 247-mal. Als Artikel gezählt blähen sie `entry_count` auf und machen
    `duplicate_ids` zu einer Aussage über `idN`-Kollisionen statt über echte
    Artikel-ids.

    Für die Kanten ändert die Auswahl nichts: `entry.iter(...)` steigt ohnehin
    in die Unter-Einträge hinab. Es geht allein um die Kennzahlen.

    **Nicht über `id(element)` gehen.** lxml erzeugt Element-Proxys bei Bedarf
    und sammelt sie wieder ein; Adressen werden dabei wiederverwendet. Eine
    Menge aus `id(...)` liefert deshalb bei jedem Lauf ein anderes, falsches
    Ergebnis — in `B/Bader.xml` galten so zwei von vier Unter-Einträgen als
    oberste Ebene. `iterancestors()` fragt den Baum selbst und ist stabil.
    """
    if root.tag == _ENTRY:
        return [root]
    return [
        entry
        for entry in root.iter(_ENTRY)
        if not any(ancestor.tag == _ENTRY for ancestor in entry.iterancestors())
    ]


@dataclass
class RawEdge:
    source: str
    target: str
    type: RelationType


@dataclass
class DocumentParse:
    """Ergebnis eines Dokuments, vor dem Zusammenführen."""

    entry_ids: list[str] = field(default_factory=list)
    edges: list[RawEdge] = field(default_factory=list)
    error: str | None = None


def parse_document(data: bytes, *, parser: etree.XMLParser | None = None) -> DocumentParse:
    """Ein TL0-Dokument auswerten. Reine Funktion, kein Dateizugriff.

    `data` bleibt bewusst `bytes`: Die Nutzlast aus der Datenbank ist `bytea`
    mit XML-Deklaration, und lxml weist einen `str` mit Kodierungsangabe ab
    (`ValueError: Unicode strings with encoding declaration are not supported`).
    """
    result = DocumentParse()
    try:
        root = etree.fromstring(data, parser or make_parser())
    except etree.XMLSyntaxError as e:
        result.error = f"XML nicht wohlgeformt: {e.msg}"
        return result
    except ValueError as e:
        result.error = str(e)
        return result

    for entry in _top_level_entries(root):
        source_id = entry.get(_XML_ID)
        if not source_id:
            # Kein Abbruch: ein <entry> ohne xml:id kann keine Quelle sein,
            # die übrigen im selben Dokument aber sehr wohl.
            if result.error is None:
                result.error = "entry ohne xml:id übersprungen"
            continue
        result.entry_ids.append(source_id)

        for xr in entry.iter(_XR):
            relation = _XR_SUBTYPES.get(xr.get("subtype") or "")
            if relation is None:
                continue
            for ref in xr.iter(_REF):
                target = ref.get("target")
                if target:
                    result.edges.append(RawEdge(source_id, target, relation))

        for etym in entry.iter(_ETYM):
            for ref in etym.iter(_REF):
                target = ref.get("target")
                if target:
                    result.edges.append(RawEdge(source_id, target, "etymology"))

    return result


def build_graph_data(edges: Iterable[RawEdge], entry_ids: Iterable[str]) -> GraphData:
    """Rohkanten zu Knoten mit Rolle, Grad und `resolved` verdichten."""
    edge_list = list(edges)
    present = set(entry_ids)

    outgoing: set[str] = set()
    incoming: set[str] = set()
    degree: Counter[str] = Counter()
    for e in edge_list:
        outgoing.add(e.source)
        incoming.add(e.target)
        degree[e.source] += 1
        degree[e.target] += 1

    def role(node_id: str) -> NodeRole:
        out, inc = node_id in outgoing, node_id in incoming
        if out and inc:
            return "bidirectional"
        return "source" if out else "target"

    # Knoten, die nur als <entry> vorkommen und keine Kante tragen, gehören
    # nicht in den Graphen: Sie würden als isolierte Punkte erscheinen und
    # bei ganzen Wörterbüchern die Darstellung dominieren (bwb: 35.080
    # Artikel, aber nur 30.513 Knoten mit mindestens einer Kante).
    node_ids = sorted(outgoing | incoming)
    nodes = [
        GraphNode(
            id=n,
            label=label_from_id(n),
            role=role(n),
            degree=degree[n],
            resolved=n in present,
        )
        for n in node_ids
    ]
    graph_edges = [GraphEdge(source=e.source, target=e.target, type=e.type) for e in edge_list]
    return GraphData(nodes=nodes, edges=graph_edges)


class GraphTooLarge(RuntimeError):
    """Der Bau hat eine Obergrenze gerissen — ausgelöst *während* des Laufs,
    nicht danach: Ein ganzes Wörterbuch soll nicht erst vollständig im Speicher
    liegen, bevor es abgelehnt wird."""


def build_graph(
    base: Path,
    refs: Iterable[XmlFileRef],
    *,
    max_nodes: int | None = None,
    max_edges: int | None = None,
    title: str = "",
    source_kind: str = "upload",
    on_progress: Callable[[int], None] | None = None,
) -> tuple[GraphData, BuildReport]:
    """Einen Graphen aus TL0-Dateien bauen.

    `on_progress(verarbeitete_dateien)` wird nach jeder Datei aufgerufen —
    Grundlage der Fortschrittsanzeige bei größeren Beständen.
    """
    started = time.monotonic()
    parser = make_parser()

    all_edges: list[RawEdge] = []
    entry_ids: list[str] = []
    files: list[FileReport] = []
    seen_nodes: set[str] = set()
    id_counts: Counter[str] = Counter()

    for processed, ref in enumerate(refs, start=1):
        path = ref.resolve(base)
        report = FileReport(filename=ref.display)
        try:
            parsed = parse_document(path.read_bytes(), parser=parser)
        except OSError as e:
            report.error = f"Datei nicht lesbar: {e}"
            files.append(report)
            if on_progress:
                on_progress(processed)
            continue

        report.error = parsed.error
        report.entry_count = len(parsed.entry_ids)
        report.edge_count = len(parsed.edges)
        report.node_count = len({e.source for e in parsed.edges} | {e.target for e in parsed.edges})

        entry_ids.extend(parsed.entry_ids)
        id_counts.update(parsed.entry_ids)
        all_edges.extend(parsed.edges)
        for e in parsed.edges:
            seen_nodes.add(e.source)
            seen_nodes.add(e.target)

        if max_edges is not None and len(all_edges) > max_edges:
            raise GraphTooLarge(
                f"Mehr als {max_edges:,} Kanten — Auswahl verkleinern.".replace(",", ".")
            )
        if max_nodes is not None and len(seen_nodes) > max_nodes:
            raise GraphTooLarge(
                f"Mehr als {max_nodes:,} Knoten — Auswahl verkleinern.".replace(",", ".")
            )

        files.append(report)
        if on_progress:
            on_progress(processed)

    data = build_graph_data(all_edges, entry_ids)
    by_type = Counter(e.type for e in all_edges)

    meta = GraphMeta(
        id="",
        title=title,
        source_kind=source_kind,  # type: ignore[arg-type]
        node_count=len(data.nodes),
        edge_count=len(data.edges),
        edge_counts_by_type={t: by_type.get(t, 0) for t in RELATION_TYPES},
        resolved_node_count=sum(1 for n in data.nodes if n.resolved),
        duplicate_ids=sum(1 for count in id_counts.values() if count > 1),
        file_count=len(files),
        entry_count=len(entry_ids),
        duration_ms=int((time.monotonic() - started) * 1000),
    )
    return data, BuildReport(meta=meta, files=files)
