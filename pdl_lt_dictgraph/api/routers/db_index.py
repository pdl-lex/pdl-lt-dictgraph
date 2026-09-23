"""Die Datenbank durchsehen und eine Auswahl laden — Weg b.

Zwei Schichten, wie in wbdb vorgesehen: Der lokale Cache entscheidet, was im
Baum **angeboten** wird; das Lesen selbst bleibt live und RLS-geprüft. Jede
Browse-Anfrage filtert gegen ein frisch gelesenes `auth.current_scope`, nie
gegen einen beim Reindex eingefrorenen Stand — ein entzogener Grant wirkt
damit sofort.
"""
from __future__ import annotations

import threading

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ... import settings
from ...wbdb import index_store, tl0
from ...wbdb import connection as wbdb_connection
from .. import jobs
from ..schemas import DatasetResponse, JobHandle
from .graphs import require_admin

router = APIRouter(prefix="/data", tags=["database"])


class LetterSummary(BaseModel):
    letter: str
    article_count: int
    tl0_count: int = 0
    relation_article_count: int = 0
    relation_count: int = 0


class ResourceSummary(BaseModel):
    resource_id: str
    label: str = ""
    article_count: int
    tl0_count: int = 0
    relation_article_count: int = 0
    relation_count: int = 0
    letters: list[LetterSummary] = Field(default_factory=list)


class ArticleSummary(BaseModel):
    source_path: str
    article_id: str
    lemma: str | None = None
    pos: str | None = None
    has_tl0: bool = False
    relation_count: int = 0


class SearchHit(ArticleSummary):
    resource_id: str
    letter: str


class IndexStatus(BaseModel):
    """Unterscheidbare Zustände, damit ein leerer Baum erklärbar ist:
    nicht eingerichtet → nicht erreichbar → erreicht, aber keine TL0-Daten →
    kein Index → bereit.

    `reachable`/`tl0_available` kommen aus einer **Live**-Prüfung, nicht aus
    dem Index-Cache; `None` heißt „nicht geprüft" (nicht eingerichtet)."""

    configured: bool
    reachable: bool | None = None
    tl0_available: bool | None = None
    db_error: str | None = None
    built: bool
    build_id: int | None = None
    finished_at: str | None = None
    article_count: int = 0
    tl0_count: int = 0
    relation_article_count: int = 0
    error: str | None = None


class DbSelection(BaseModel):
    resource_ids: list[str] = Field(default_factory=list)
    resource_letters: list[tuple[str, str]] = Field(default_factory=list)
    articles: list[tuple[str, str]] = Field(default_factory=list)


def _principal() -> str:
    return settings.wbdb_principal()


def _require_configured() -> None:
    if not wbdb_connection.configured():
        raise HTTPException(503, "Kein Datenbankzugang eingerichtet (WBDB_READER_USER/_PASSWORD).")


def _not_built() -> HTTPException:
    return HTTPException(409, "Noch kein Artikelindex aufgebaut (tools/reindex.py).")


@router.get("/db-index/status", response_model=IndexStatus)
def status() -> IndexStatus:
    """Auch ohne Datenbank beantwortbar — die Oberfläche muss den Tab
    beschriften können, bevor irgendetwas eingerichtet ist."""
    if not wbdb_connection.configured():
        return IndexStatus(configured=False, built=False)
    live = tl0.probe(_principal())
    probed = dict(reachable=live["reachable"], tl0_available=live["tl0_available"],
                  db_error=live["error"])
    raw = index_store.get_status()
    if raw is None:
        return IndexStatus(configured=True, built=False, **probed)
    return IndexStatus(
        configured=True, **probed, built=raw["status"] == "ok", build_id=raw["build_id"],
        finished_at=raw["finished_at"], article_count=raw["article_count"],
        tl0_count=raw["tl0_count"], relation_article_count=raw["relation_article_count"],
        error=raw["error"],
    )


@router.get("/db-index/tree", response_model=list[ResourceSummary])
def tree() -> list[ResourceSummary]:
    _require_configured()
    try:
        raw = index_store.get_tree(_principal())
    except index_store.IndexNotBuilt:
        raise _not_built() from None
    try:
        labels = tl0.resource_labels(_principal())
    except Exception:  # noqa: BLE001 — die Beschriftung ist Beiwerk
        labels = {}
    return [ResourceSummary(**r, label=labels.get(r["resource_id"], "")) for r in raw]


@router.get("/db-index/letter", response_model=list[ArticleSummary])
def letter(resource_id: str, letter: str) -> list[ArticleSummary]:
    _require_configured()
    try:
        return [ArticleSummary(**a) for a in
                index_store.get_letter_articles(_principal(), resource_id, letter)]
    except index_store.IndexNotBuilt:
        raise _not_built() from None


@router.get("/db-index/search", response_model=list[SearchHit])
def search(q: str = Query(min_length=1)) -> list[SearchHit]:
    _require_configured()
    try:
        return [SearchHit(**h) for h in index_store.search(_principal(), q)]
    except index_store.IndexNotBuilt:
        raise _not_built() from None


@router.post("/db-load", response_model=JobHandle, status_code=202)
def db_load(selection: DbSelection) -> JobHandle:
    """Eine Auswahl als TL0-Dateien in eine Session schreiben.

    Ergebnis ist ein `DatasetResponse` wie beim Upload — danach geht es auf
    demselben Weg weiter (`POST /api/graph/build`).
    """
    _require_configured()
    if not (selection.resource_ids or selection.resource_letters or selection.articles):
        raise HTTPException(422, "Keine Artikel ausgewählt.")
    try:
        pairs = index_store.resolve_selection(
            _principal(), selection.resource_ids,
            selection.resource_letters, selection.articles)
    except index_store.IndexNotBuilt:
        raise _not_built() from None

    if not pairs:
        raise HTTPException(
            422, "Kein Artikel der Auswahl hat ein TL0-Derivat — es gibt nichts zu zeichnen.")
    if len(pairs) > settings.max_db_articles():
        raise HTTPException(
            422,
            f"{len(pairs):,} Artikel überschreiten die Obergrenze von "
            f"{settings.max_db_articles():,}. Bitte die Auswahl verkleinern.".replace(",", "."))

    try:
        job = jobs.create_job(len(pairs), phase="Artikel laden")
    except jobs.TooManyJobs as e:
        raise HTTPException(429, str(e)) from e

    principal = _principal()
    threading.Thread(
        target=jobs.run,
        args=(job, lambda on_progress: tl0.materialize_selection(
            pairs, principal=principal, on_progress=on_progress)),
        daemon=True,
    ).start()
    return JobHandle(job_id=job.id, total=job.total)


class DbLoadStatus(BaseModel):
    status: str
    done: int
    total: int
    error: str | None = None
    result: DatasetResponse | None = None


@router.get("/db-load/{job_id}", response_model=DbLoadStatus)
def db_load_status(job_id: str) -> DbLoadStatus:
    job = jobs.get_job(job_id)
    if job is None:
        raise HTTPException(404, "Vorgang nicht gefunden (oder bereits verfallen).")
    return DbLoadStatus(
        status=job.status, done=job.done, total=job.total, error=job.error,
        result=DatasetResponse(**job.result) if job.status == "ok" and job.result else None,
    )


@router.post("/db-index/rebuild", response_model=IndexStatus, dependencies=[Depends(require_admin)])
def rebuild(count_relations: bool = True) -> IndexStatus:
    """Den Index neu aufbauen — liest den **kompletten** Bestand.

    Deshalb hinter dem Admin-Token: Ohne Schranke wäre das ein kostenloser
    Weg, den Server zu beschäftigen. Im Alltag läuft stattdessen
    `tools/reindex.py`.
    """
    _require_configured()
    try:
        index_store.rebuild_index(triggered_by="api", count_relations=count_relations)
    except index_store.RebuildInProgress as e:
        raise HTTPException(409, str(e)) from e
    return status()
