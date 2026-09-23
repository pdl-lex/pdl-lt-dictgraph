"""Antwortformen der API. Das Frontend spiegelt sie in `api/types.ts`."""
from __future__ import annotations

from pydantic import BaseModel, Field

from ..core.models import FileReport, GraphMeta


class DatasetResponse(BaseModel):
    """Ein aufgelöstes Datenverzeichnis — das Ergebnis der ersten Stufe.

    Upload und Datenbankauswahl liefern beide diese Form; danach sind sie
    nicht mehr zu unterscheiden.
    """

    directory: str
    session_id: str
    file_count: int
    files: list[dict] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)


class BuildRequest(BaseModel):
    """Zweite Stufe. Kein Relationsfilter: Der Bau nimmt immer alle Typen auf,
    die Auswahl ist reiner Anzeigefilter (siehe core/graph.py)."""

    directory: str
    title: str = ""


class JobHandle(BaseModel):
    job_id: str
    total: int


class JobStatus(BaseModel):
    status: str  # running | ok | error
    done: int
    total: int
    phase: str = ""
    error: str | None = None
    meta: GraphMeta | None = None
    files: list[FileReport] = Field(default_factory=list)


class PublishRequest(BaseModel):
    title: str
    label_en: str | None = None


class Limits(BaseModel):
    """Damit die Oberfläche **vor** einem Lauf warnen kann statt danach."""

    max_file_mb: int
    max_zip_mb: int
    max_upload_files: int
    max_nodes: int
    max_edges: int
    max_response_nodes: int
    max_db_articles: int
    strict_limits: bool
