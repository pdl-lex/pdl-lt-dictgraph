"""Stufe 2: aus einem Verzeichnis wird ein Graph."""
from __future__ import annotations

import threading

from fastapi import APIRouter, HTTPException

from ... import settings
from ...core import data, store
from ...core.graph import GraphTooLarge, build_graph
from ...core.source import scan_xml_files
from .. import jobs
from ..schemas import BuildRequest, JobHandle, JobStatus

router = APIRouter(prefix="/graph", tags=["graph"])


@router.post("/build", response_model=JobHandle, status_code=202)
def build(req: BuildRequest) -> JobHandle:
    """Einen Graphen aus einer Upload- oder Datenbank-Session bauen.

    Läuft als Auftrag: Ein ganzes Wörterbuch sind zehntausende Dateien, und
    eine Antwort, auf die der Browser stumm wartet, sieht aus wie ein Hänger.
    """
    try:
        base = data.resolve_session_directory(req.directory)
    except PermissionError as e:
        raise HTTPException(403, str(e)) from e
    except FileNotFoundError as e:
        raise HTTPException(404, f"Verzeichnis nicht gefunden: {e}") from e

    refs = scan_xml_files(base)
    if not refs:
        raise HTTPException(422, "Keine XML-Dateien in diesem Verzeichnis.")

    try:
        job = jobs.create_job(len(refs), phase="Dateien lesen")
    except jobs.TooManyJobs as e:
        raise HTTPException(429, str(e)) from e

    def work(on_progress):
        graph_data, report = build_graph(
            base, refs,
            max_nodes=settings.max_nodes(),
            max_edges=settings.max_edges(),
            title=req.title or base.name,
            source_kind="upload",
            on_progress=on_progress,
        )
        meta = store.save(graph_data, report.meta, published=False)
        return {"meta": meta, "files": report.files}

    threading.Thread(target=jobs.run, args=(job, work), daemon=True).start()
    return JobHandle(job_id=job.id, total=job.total)


@router.get("/build/{job_id}", response_model=JobStatus)
def build_status(job_id: str) -> JobStatus:
    job = jobs.get_job(job_id)
    if job is None:
        raise HTTPException(404, "Vorgang nicht gefunden (oder bereits verfallen).")
    result = job.result or {}
    return JobStatus(
        status=job.status, done=job.done, total=job.total, phase=job.phase,
        error=job.error,
        meta=result.get("meta"),
        # Die Dateiliste eines ganzen Wörterbuchs sind zehntausende Zeilen und
        # würde bei jeder Abfrage mitgeschickt. Nur im Endzustand, und nur die
        # auffälligen: fehlerfreie Dateien sagen nichts, was die Kennzahlen
        # nicht schon sagen.
        files=[f for f in result.get("files", []) if f.error] if job.status == "ok" else [],
    )
