"""Der Parser ist eine Portierung — diese Tests halten fest, was er liefern muss.

Die Erwartungswerte stammen aus dem echten TL0-Bestand
(`Wörterbuchdaten/bdo-tl0/bwb`) und wurden gegen die Semantik des abgelösten
Browser-Parsers (`src/hooks/useXmlParser.ts`) geprüft: über alle 34.494
bwb-Dateien liefern beide dieselben 30.853 Kanten, bei null abweichenden
Dateien. Wer hier etwas ändert, ändert diese Gleichheit.
"""
from __future__ import annotations

from pathlib import Path

import pytest

from pdl_lt_dictgraph.core.graph import (
    GraphTooLarge,
    RawEdge,
    build_graph,
    build_graph_data,
    label_from_id,
    parse_document,
)
from pdl_lt_dictgraph.core.source import XmlFileRef, scan_xml_files

FIXTURES = Path(__file__).parent / "fixtures" / "tl0"

TEI = '<TEI xmlns="http://www.tei-c.org/ns/1.0"><text><body>{}</body></text></TEI>'


def tei(body: str) -> bytes:
    return TEI.format(body).encode("utf-8")


# ── label_from_id ──────────────────────────────────────────────────────────

@pytest.mark.parametrize(
    ("node_id", "expected"),
    [
        ("bwb__Datschi", "Datschi"),
        ("bwb__Aß1", "Aß1"),
        ("ohne-trenner", "ohne-trenner"),
        # Alle gemessenen Ziel-ids tragen genau ein "__"; bei mehreren gilt das
        # letzte Segment (so hielt es das Frontend, anders als parse_bdo_xml.py).
        ("a__b__c", "c"),
    ],
)
def test_label_from_id(node_id: str, expected: str) -> None:
    assert label_from_id(node_id) == expected


# ── parse_document ─────────────────────────────────────────────────────────

def test_parse_extracts_all_four_relation_types() -> None:
    doc = tei(
        '<entry xml:id="x__a">'
        '<xr type="related" subtype="compound"><ref target="x__k"/></xr>'
        '<xr type="related" subtype="derivative"><ref target="x__d"/></xr>'
        '<xr type="related" subtype="family"><ref target="x__f"/></xr>'
        '<etym><ref target="x__e"/></etym>'
        "</entry>"
    )
    edges = parse_document(doc).edges
    assert {(e.target, e.type) for e in edges} == {
        ("x__k", "compound"), ("x__d", "derivative"),
        ("x__f", "family"), ("x__e", "etymology"),
    }


def test_relation_types_are_never_filtered_at_build_time() -> None:
    """Der Bau nimmt immer alles auf; die Typauswahl ist reiner Anzeigefilter.

    In der Vorlage war sie beides — ein mit `family: false` gebauter Graph
    konnte Wortfamilien nie zeigen, obwohl das Häkchen weiter angeboten wurde.
    """
    doc = tei('<entry xml:id="x__a"><xr subtype="family"><ref target="x__f"/></xr></entry>')
    assert [e.type for e in parse_document(doc).edges] == ["family"]


def test_xr_without_known_subtype_is_ignored() -> None:
    doc = tei('<entry xml:id="x__a"><xr subtype="synonym"><ref target="x__s"/></xr></entry>')
    assert parse_document(doc).edges == []


def test_ref_without_target_is_ignored() -> None:
    doc = tei('<entry xml:id="x__a"><xr subtype="compound"><ref/></xr></entry>')
    assert parse_document(doc).edges == []


def test_all_entries_are_read_not_only_the_first() -> None:
    """`useXmlParser.ts:35` nahm `entry[0]`. Über bwb kostete das 587 Artikel."""
    doc = tei(
        '<entry xml:id="x__a"><xr subtype="compound"><ref target="x__1"/></xr></entry>'
        '<entry xml:id="x__b"><xr subtype="compound"><ref target="x__2"/></xr></entry>'
    )
    parsed = parse_document(doc)
    assert parsed.entry_ids == ["x__a", "x__b"]
    assert len(parsed.edges) == 2


def test_nested_subentries_do_not_count_as_articles() -> None:
    """Unter-Einträge tragen dokumentlokale ids (`id2` kommt 284-mal im Bestand
    vor). Ihre Kanten gehören dem umgebenden Artikel, sie selbst sind keiner."""
    doc = tei(
        '<entry xml:id="bwb__Bader">'
        '<xr subtype="compound"><ref target="x__k"/></xr>'
        '<sense><entry xml:id="id15"><xr subtype="compound"><ref target="x__u"/></xr></entry></sense>'
        "</entry>"
    )
    parsed = parse_document(doc)
    assert parsed.entry_ids == ["bwb__Bader"]
    # Die Kante des Unter-Eintrags bleibt erhalten und hängt am Artikel …
    assert {(e.source, e.target) for e in parsed.edges} == {
        ("bwb__Bader", "x__k"), ("bwb__Bader", "x__u"),
    }
    # … und wird nicht doppelt gezählt.
    assert len(parsed.edges) == 2


def test_malformed_xml_is_reported_not_raised() -> None:
    parsed = parse_document(b"<TEI><entry>")
    assert parsed.error is not None
    assert parsed.edges == []


def test_bytes_with_encoding_declaration_are_accepted() -> None:
    """Die Nutzlast aus wbdb ist `bytea` mit XML-Deklaration. lxml weist einen
    dekodierten `str` mit Kodierungsangabe ab — deshalb bleibt alles `bytes`."""
    doc = b"<?xml version='1.0' encoding='UTF-8'?>" + tei('<entry xml:id="x__a"/>')
    assert parse_document(doc).entry_ids == ["x__a"]


# ── build_graph_data ───────────────────────────────────────────────────────

def test_roles_degree_and_resolved() -> None:
    edges = [RawEdge("a", "b", "compound"), RawEdge("b", "c", "compound")]
    data = build_graph_data(edges, entry_ids=["a", "b"])
    by_id = {n.id: n for n in data.nodes}
    assert by_id["a"].role == "source"
    assert by_id["b"].role == "bidirectional"
    assert by_id["c"].role == "target"
    assert by_id["b"].degree == 2
    # c hat keinen eigenen <entry> im Bestand — reines Verweisziel.
    assert by_id["a"].resolved and by_id["b"].resolved
    assert not by_id["c"].resolved


def test_articles_without_edges_are_not_nodes() -> None:
    """Sonst dominieren isolierte Punkte die Darstellung: bwb hat 34.494
    Artikel, aber nur 30.513 Knoten mit mindestens einer Kante."""
    data = build_graph_data([], entry_ids=["a", "b"])
    assert data.nodes == []


# ── build_graph über echte TL0-Dateien ─────────────────────────────────────

def test_golden_real_tl0_files() -> None:
    refs = scan_xml_files(FIXTURES)
    data, report = build_graph(FIXTURES, refs, title="fixtures")
    m = report.meta

    assert m.file_count == 2
    assert m.entry_count == 2
    assert sorted(f.filename for f in report.files) == ["Aast.xml", "Bader.xml"]
    assert all(f.error is None for f in report.files)

    # Aast: 4 compound + 1 derivative + 1 etymology; Bader: 10 compound + 1 etymology.
    assert m.edge_counts_by_type == {
        "compound": 14, "derivative": 1, "family": 0, "etymology": 2,
    }
    assert m.edge_count == 17
    assert m.node_count == len(data.nodes)
    # Beide Artikel verweisen nach außen, keiner wird im Ausschnitt getroffen.
    assert m.resolved_node_count == 2
    assert m.duplicate_ids == 0


def test_unreadable_file_is_reported_not_fatal() -> None:
    data, report = build_graph(FIXTURES, [XmlFileRef(".", "gibtsnicht.xml")])
    assert report.files[0].error is not None
    assert data.nodes == []


# ── Obergrenzen ────────────────────────────────────────────────────────────

def test_edge_limit_aborts_during_the_run() -> None:
    """Nicht erst nach dem Parsen prüfen: ein ganzes Wörterbuch soll nicht
    vollständig im Speicher liegen, bevor es abgelehnt wird."""
    with pytest.raises(GraphTooLarge):
        build_graph(FIXTURES, scan_xml_files(FIXTURES), max_edges=5)


def test_node_limit_aborts_during_the_run() -> None:
    with pytest.raises(GraphTooLarge):
        build_graph(FIXTURES, scan_xml_files(FIXTURES), max_nodes=3)


def test_progress_is_reported_per_file() -> None:
    seen: list[int] = []
    build_graph(FIXTURES, scan_xml_files(FIXTURES), on_progress=seen.append)
    assert seen == [1, 2]
