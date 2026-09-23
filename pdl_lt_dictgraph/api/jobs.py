"""Fortschrittsverfolgung für längere Läufe.

Ein ganzes Wörterbuch zu laden und zu parsen dauert (gemessen: 34.494
bwb-Dateien in ~3 s Parsen, das Materialisieren aus wbdb kam in
dictconsistency auf ~70 s). Ohne Fortschrittsanzeige wartet niemand darauf.

Rein im Prozess, ein `dict`: Aufträge gehören zu genau einer Interaktion, ein
Neustart verliert sie, und dann klickt man eben erneut.

Übernommen aus `pdl-lt-dictconsistency_v2/wbdb/load_jobs.py`, ohne
`owner_user_id`: Dieses Werkzeug hat keine Anmeldung, die Prüfung dort wäre
`None != None` und damit immer wahr — eine Zugangsprüfung, die keine ist. Die
nicht erratbare Auftrags-id trägt die Absicherung allein.
"""
from __future__ import annotations

import threading
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

_MAX_AGE_SECONDS = 3600
_MAX_RUNNING = 4


@dataclass
class Job:
    id: str
    total: int
    done: int = 0
    phase: str = ""
    status: str = "running"  # running | ok | error
    error: str | None = None
    result: Any = None
    created_at: float = field(default_factory=time.time)


class TooManyJobs(RuntimeError):
    """Mehr gleichzeitige Läufe, als die Maschine verträgt."""


_jobs: dict[str, Job] = {}
_lock = threading.Lock()


def _prune_locked() -> None:
    now = time.time()
    for job_id in [j for j, job in _jobs.items() if now - job.created_at > _MAX_AGE_SECONDS]:
        del _jobs[job_id]


def create_job(total: int, *, phase: str = "") -> Job:
    job = Job(id=uuid.uuid4().hex, total=total, phase=phase)
    with _lock:
        _prune_locked()
        running = sum(1 for j in _jobs.values() if j.status == "running")
        if running >= _MAX_RUNNING:
            raise TooManyJobs(
                f"Es laufen bereits {running} Vorgänge. Bitte kurz warten."
            )
        _jobs[job.id] = job
    return job


def get_job(job_id: str) -> Job | None:
    with _lock:
        return _jobs.get(job_id)


def run(job: Job, work: Callable[[Callable[[int], None]], Any]) -> None:
    """`work` bekommt `on_progress(n)` und liefert das Ergebnis oder wirft."""
    try:
        job.result = work(lambda n: setattr(job, "done", n))
        job.status = "ok"
    except Exception as e:  # noqa: BLE001 — die Ursache gehört in die Oberfläche
        job.error = str(e)
        job.status = "error"
