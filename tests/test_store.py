"""Graph-Katalog: ablegen, listen, filtern, veröffentlichen, aufräumen."""
from __future__ import annotations

import os
import time

import pytest

from pdl_lt_dictgraph.core import store
from pdl_lt_dictgraph.core.graph import RawEdge, build_graph_data
from pdl_lt_dictgraph.core.models import GraphMeta


def sample() -> tuple:
    # a–b–c–d als Kette, plus eine zweite Kante a–c: a und c haben Grad 2.
    edges = [
        RawEdge("a", "b", "compound"),
        RawEdge("a", "c", "derivative"),
        RawEdge("c", "d", "compound"),
    ]
    data = build_graph_data(edges, entry_ids=["a", "c"])
    return data, GraphMeta(id="", title="Probe", source_kind="upload")


def test_save_assigns_id_and_timestamp() -> None:
    data, meta = sample()
    saved = store.save(data, meta)
    assert saved.id and saved.created_at
    assert not saved.published
    assert store.load(saved.id).edges == data.edges


def test_get_meta_unknown_raises() -> None:
    with pytest.raises(store.GraphNotFound):
        store.get_meta("gibtsnicht")


@pytest.mark.parametrize("bad", ["../../etc/passwd", "a/b", "", "mit punkt.json"])
def test_ids_that_could_escape_the_directory_are_refused(bad: str) -> None:
    with pytest.raises(store.GraphNotFound):
        store.load(bad)


def test_list_is_newest_first() -> None:
    data, meta = sample()
    first = store.save(data, meta.model_copy(update={"title": "alt", "created_at": "2020-01-01T00:00:00+00:00"}))
    second = store.save(data, meta.model_copy(update={"title": "neu", "created_at": "2030-01-01T00:00:00+00:00"}))
    assert [m.id for m in store.list_metas()] == [second.id, first.id]


def test_filter_by_min_degree_happens_server_side() -> None:
    """Über ganz bwb stehen 30.513 Knoten bei min_degree=1 nur 5.574 bei 2
    gegenüber — dieser Filter darf nicht erst im Browser greifen."""
    data, meta = sample()
    saved = store.save(data, meta)
    all_nodes, _ = store.load_filtered(saved.id, min_degree=1)
    assert {n.id for n in all_nodes.nodes} == {"a", "b", "c", "d"}
    dense, dense_meta = store.load_filtered(saved.id, min_degree=2)
    assert {n.id for n in dense.nodes} == {"a", "c"}
    # Kanten zu weggefilterten Knoten dürfen nicht ins Leere zeigen.
    assert all(e.source in {"a", "c"} and e.target in {"a", "c"} for e in dense.edges)
    assert dense_meta.node_count == 2


def test_filter_by_type() -> None:
    data, meta = sample()
    saved = store.save(data, meta)
    only, only_meta = store.load_filtered(saved.id, types={"derivative"})
    assert [e.type for e in only.edges] == ["derivative"]
    assert only_meta.edge_counts_by_type["compound"] == 0


def test_response_cap_refuses_instead_of_sending() -> None:
    data, meta = sample()
    saved = store.save(data, meta)
    with pytest.raises(store.GraphTooLargeToSend) as exc:
        store.load_filtered(saved.id, max_nodes=2)
    assert "Mindestgrad" in str(exc.value)


def test_publish_moves_out_of_ephemeral() -> None:
    data, meta = sample()
    saved = store.save(data, meta)
    published = store.publish(saved.id, title="Bayerisches Wörterbuch A", label_en="Bavarian A")
    assert published.published and published.id == "bayerisches_worterbuch_a"
    assert published.label_en == "Bavarian A"
    assert store.load(published.id).edges == data.edges
    with pytest.raises(store.GraphNotFound):
        store.load(saved.id)


def test_publish_twice_does_not_overwrite() -> None:
    data, meta = sample()
    first = store.publish(store.save(data, meta).id, title="Gleicher Titel")
    second = store.publish(store.save(data, meta).id, title="Gleicher Titel")
    assert first.id != second.id
    assert store.load(first.id) and store.load(second.id)


def test_seed_graphs_are_copied_once(isolated_data_dir, monkeypatch: pytest.MonkeyPatch) -> None:
    """Der Startbestand füllt einen leeren Katalog — überschreibt aber nie,
    und holt Gelöschtes nicht zurück."""
    from pathlib import Path

    from pdl_lt_dictgraph import settings

    seed = isolated_data_dir.parent / "seed"
    seed.mkdir()
    (seed / "probe.json").write_text('{"nodes":[],"edges":[]}', encoding="utf-8")
    (seed / "probe.meta.json").write_text(
        GraphMeta(id="probe", title="Probe", source_kind="seed").model_dump_json(), encoding="utf-8")
    monkeypatch.setattr(settings, "seed_dir", lambda: Path(seed))

    store.init()
    assert store.get_meta("probe").title == "Probe"

    store.save(store.load("probe"), store.get_meta("probe").model_copy(update={"title": "geändert"}),
               published=True)
    store.init()
    assert store.get_meta("probe").title == "geändert"

    store.delete("probe")
    store.init()
    assert store.get_meta("probe").title == "Probe"


def test_prune_spares_the_catalogue(monkeypatch: pytest.MonkeyPatch) -> None:
    data, meta = sample()
    ephemeral = store.save(data, meta)
    published = store.publish(store.save(data, meta).id, title="Bleibt")
    past = time.time() - 100 * 3600
    for path in (store.settings.ephemeral_dir(), store.settings.published_dir()):
        for f in path.glob("*.json"):
            os.utime(f, (past, past))
    monkeypatch.setenv("DICTGRAPH_GRAPH_TTL_H", "24")
    assert store.prune() == 1
    with pytest.raises(store.GraphNotFound):
        store.load(ephemeral.id)
    assert store.load(published.id)


def test_export_roundtrips_through_the_importer() -> None:
    """Das Austauschformat des Vorgängers (nodes + links) bleibt gültig."""
    from pdl_lt_dictgraph.core.importer import from_json

    data, _ = sample()
    reimported, notes = from_json(store.to_export_json(data))
    assert notes == []
    assert {(e.source, e.target, e.type) for e in reimported.edges} == \
           {(e.source, e.target, e.type) for e in data.edges}


def test_csv_export_quotes_fields_with_commas() -> None:
    from pdl_lt_dictgraph.core.importer import from_csv

    data = build_graph_data([RawEdge("a", "b, mit Komma", "compound")], entry_ids=["a"])
    back, _ = from_csv(store.to_export_csv(data))
    assert back.edges[0].target == "b, mit Komma"
