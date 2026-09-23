"""Index-Cache ohne laufende Datenbank.

`_current_scope` ist der einzige Punkt, an dem der Cache Postgres braucht —
ersetzt man ihn, lässt sich die gesamte Auswahl- und Filterlogik prüfen.
Genau dieser Trick steht in `pdl-lt-dictconsistency_v2/tests/test_index_store.py`.
"""
from __future__ import annotations

import pytest

from pdl_lt_dictgraph.wbdb import index_store, local_db

SCOPE = [("bwb", "bdo-public")]


@pytest.fixture
def seeded(monkeypatch: pytest.MonkeyPatch):
    """Ein Stand mit drei Artikeln: einer mit Relationen, einer ohne, einer
    ganz ohne TL0-Derivat. Dazu ein wbf-Artikel außerhalb des Scopes."""
    monkeypatch.setattr(index_store, "_current_scope", lambda principal: SCOPE)
    index_store.init_db()
    with local_db.connect() as conn:
        build_id = conn.execute(
            "INSERT INTO wbdb_index_build (status, row_count) VALUES ('ok', 4)").lastrowid
        conn.executemany(
            "INSERT INTO wbdb_index_article (build_id, resource_id, collection_id, letter, "
            "source_path, article_id, lemma, pos, has_tl0, relation_count) "
            "VALUES (?,?,?,?,?,?,?,?,?,?)",
            [
                (build_id, "bwb", "bdo-public", "A", "bwb/A/Aast.xml", "bwb__Aast", "Aas(t)", "Subst", 1, 6),
                (build_id, "bwb", "bdo-public", "A", "bwb/A/Adler.xml", "bwb__Adler", "Adler", "Subst", 1, 0),
                (build_id, "bwb", "bdo-public", "B", "bwb/B/Bader.xml", "bwb__Bader", "Bader", "Subst", 0, 0),
                (build_id, "wbf", "bdo-public", "A", "wbf/A/Ach.xml", "wbf__Ach", "Ach", "Interj", 1, 0),
            ])
        conn.execute("UPDATE wbdb_index_current SET build_id = ? WHERE id = 1", (build_id,))
    return build_id


@pytest.mark.parametrize(("path", "expected"), [
    ("bwb/A/Aast.xml", "A"),
    ("wbf/Ü/Ueber.xml", "Ü"),
    ("nur_zwei/teile.xml", index_store.NO_LETTER),
    ("einzeln.xml", index_store.NO_LETTER),
])
def test_derive_letter(path: str, expected: str) -> None:
    assert index_store.derive_letter(path) == expected


def test_tree_reports_three_numbers(seeded) -> None:
    """Artikel, davon mit TL0, davon mit Relationen — sonst wählt jemand ein
    halbes Wörterbuch und bekommt einen leeren Graphen."""
    tree = index_store.get_tree("anon")
    assert [r["resource_id"] for r in tree] == ["bwb"]
    bwb = tree[0]
    assert bwb["article_count"] == 3
    assert bwb["tl0_count"] == 2
    assert bwb["relation_article_count"] == 1
    assert bwb["relation_count"] == 6
    letters = {letter["letter"]: letter for letter in bwb["letters"]}
    assert letters["A"]["tl0_count"] == 2 and letters["B"]["tl0_count"] == 0


def test_tree_hides_resources_outside_the_scope(seeded) -> None:
    assert "wbf" not in {r["resource_id"] for r in index_store.get_tree("anon")}


def test_empty_scope_is_an_empty_list_not_an_error(seeded, monkeypatch: pytest.MonkeyPatch) -> None:
    """wbdb-Konvention: kein Grant heißt leeres Ergebnis, nicht Fehler."""
    monkeypatch.setattr(index_store, "_current_scope", lambda principal: [])
    assert index_store.get_tree("anon") == []
    assert index_store.resolve_selection("anon", ["bwb"], [], []) == set()


def test_unbuilt_index_is_distinguishable(monkeypatch: pytest.MonkeyPatch) -> None:
    """Der dritte unterscheidbare Zustand — weder leerer Scope noch leerer
    Bestand, sondern: nie aufgebaut."""
    monkeypatch.setattr(index_store, "_current_scope", lambda principal: SCOPE)
    index_store.init_db()
    assert index_store.get_status() is None
    with pytest.raises(index_store.IndexNotBuilt):
        index_store.get_tree("anon")


def test_letter_articles_carry_tl0_flag(seeded) -> None:
    articles = index_store.get_letter_articles("anon", "bwb", "B")
    assert articles[0]["has_tl0"] is False


def test_search_matches_lemma_and_article_id(seeded) -> None:
    assert {h["article_id"] for h in index_store.search("anon", "aas")} == {"bwb__Aast"}
    assert {h["article_id"] for h in index_store.search("anon", "BWB__AD")} == {"bwb__Adler"}
    assert index_store.search("anon", "wbf") == []


def test_selection_skips_articles_without_tl0(seeded) -> None:
    """Was sich nicht zeichnen lässt, wird auch nicht geladen — in allen drei
    Zweigen der Auswahl."""
    whole = index_store.resolve_selection("anon", ["bwb"], [], [])
    assert whole == {("bwb", "bwb/A/Aast.xml"), ("bwb", "bwb/A/Adler.xml")}

    by_letter = index_store.resolve_selection("anon", [], [("bwb", "B")], [])
    assert by_letter == set()

    single = index_store.resolve_selection("anon", [], [], [("bwb", "bwb/B/Bader.xml")])
    assert single == set()


def test_selection_dedupes_overlapping_picks(seeded) -> None:
    both = index_store.resolve_selection(
        "anon", ["bwb"], [("bwb", "A")], [("bwb", "bwb/A/Aast.xml")])
    assert len(both) == 2


def test_selection_ignores_out_of_scope_articles(seeded) -> None:
    assert index_store.resolve_selection("anon", ["wbf"], [], []) == set()


def test_status_reports_the_counts(seeded) -> None:
    status = index_store.get_status()
    assert status is not None
    assert (status["article_count"], status["tl0_count"], status["relation_article_count"]) == (4, 3, 1)
