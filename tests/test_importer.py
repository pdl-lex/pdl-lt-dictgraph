"""Vorberechnete Graphen einlesen — die Vorlage nahm jede Datei, wie sie kam."""
from __future__ import annotations

import pytest

from pdl_lt_dictgraph.core.importer import ImportError_, from_csv, from_json, from_upload


def test_json_reads_links_and_labels() -> None:
    data, notes = from_json(
        '{"nodes":[{"id":"x__a","label":"Aa"},{"id":"x__b","label":"Bb"}],'
        ' "links":[{"source":"x__a","target":"x__b","type":"compound"}]}')
    assert notes == []
    assert {n.label for n in data.nodes} == {"Aa", "Bb"}


def test_json_also_accepts_edges_key() -> None:
    """Der Export des Vorgängers schrieb 'links', las aber auch 'edges'."""
    data, _ = from_json('{"nodes":[],"edges":[{"source":"a","target":"b","type":"compound"}]}')
    assert len(data.edges) == 1


def test_json_accepts_d3_resolved_endpoints() -> None:
    """Nach einem d3-Lauf sind source/target Objekte, keine Strings — ein
    versehentlich so exportierter Graph soll trotzdem lesbar sein."""
    data, _ = from_json(
        '{"nodes":[],"links":[{"source":{"id":"a"},"target":{"id":"b"},"type":"compound"}]}')
    assert (data.edges[0].source, data.edges[0].target) == ("a", "b")


def test_unknown_relation_type_is_reported_not_silently_drawn() -> None:
    """Die Vorlage übernahm `type` ungeprüft: ein 'synonym' ergab eine Kante
    ohne Farbe und ohne Pfeilspitze — unsichtbar statt gemeldet."""
    data, notes = from_json(
        '{"nodes":[],"links":[{"source":"a","target":"b","type":"synonym"},'
        '{"source":"a","target":"c","type":"compound"}]}')
    assert len(data.edges) == 1
    assert notes and "synonym" in notes[0]


def test_missing_type_defaults_to_compound() -> None:
    data, _ = from_json('{"nodes":[],"links":[{"source":"a","target":"b"}]}')
    assert data.edges[0].type == "compound"


@pytest.mark.parametrize("payload", [
    "kein json",
    "[1,2,3]",
    '{"nodes":[]}',
    '{"nodes":[],"links":[]}',
])
def test_unusable_json_raises_with_a_reason(payload: str) -> None:
    with pytest.raises(ImportError_):
        from_json(payload)


def test_csv_handles_quoting() -> None:
    """`parseCsvData` zerlegte mit split(',') — ein Komma im Feld zerstörte
    den Datensatz still."""
    data, notes = from_csv('source_node,target_node,type\na,"b, mit Komma",compound\n')
    assert notes == []
    assert data.edges[0].target == "b, mit Komma"


def test_csv_without_header() -> None:
    data, _ = from_csv("a,b,compound\n")
    assert len(data.edges) == 1


def test_csv_skips_short_rows_with_a_note() -> None:
    data, notes = from_csv("source_node,target_node,type\na\na,b,compound\n")
    assert len(data.edges) == 1
    assert notes and "Zeile 1" in notes[0]


def test_upload_rejects_other_extensions() -> None:
    with pytest.raises(ImportError_):
        from_upload("graph.txt", b"a,b,compound")


def test_upload_meta_counts_by_type() -> None:
    data, meta = from_upload("mein_graph.json", b'{"nodes":[],"links":['
                             b'{"source":"a","target":"b","type":"compound"},'
                             b'{"source":"a","target":"c","type":"etymology"}]}')
    assert meta.title == "mein_graph"
    assert meta.source_kind == "imported"
    assert meta.edge_counts_by_type == {"compound": 1, "derivative": 0, "family": 0, "etymology": 1}
    assert meta.node_count == len(data.nodes) == 3


def test_shipped_example_roundtrips() -> None:
    """Der mitgelieferte Startbestand muss durch Export und Import gehen, ohne
    Kanten zu verlieren — das ist der Vertrag mit bestehenden Dateien."""
    from pdl_lt_dictgraph import settings
    from pdl_lt_dictgraph.core import store
    from pdl_lt_dictgraph.core.models import GraphData

    seed = settings.seed_dir() / "bwb_a.json"
    data = GraphData.model_validate_json(seed.read_text(encoding="utf-8"))
    reimported, meta = from_upload("bwb_a.json", store.to_export_json(data).encode("utf-8"))

    assert meta.edge_count == 411
    assert meta.edge_counts_by_type["compound"] == 370
    assert {(e.source, e.target, e.type) for e in reimported.edges} == \
           {(e.source, e.target, e.type) for e in data.edges}
