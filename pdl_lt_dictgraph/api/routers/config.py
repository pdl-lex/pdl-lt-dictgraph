"""Was die Oberfläche über die Grenzen des Servers wissen muss."""
from __future__ import annotations

from fastapi import APIRouter

from ... import settings
from ..schemas import Limits

router = APIRouter(tags=["meta"])


@router.get("/config", response_model=Limits)
def config() -> Limits:
    """Ersetzt `public/settings.json`.

    Die Grenzen wirken serverseitig; hier stehen sie, damit die Oberfläche
    **vor** einem Upload warnen kann statt hinterher abzulehnen. Was sie
    anzeigt, ist ein Hinweis — durchgesetzt wird es hier.
    """
    return Limits(
        max_file_mb=settings.max_file_bytes() // settings.MB,
        max_zip_mb=settings.max_zip_bytes() // settings.MB,
        max_upload_files=settings.max_upload_files(),
        max_nodes=settings.max_nodes(),
        max_edges=settings.max_edges(),
        max_response_nodes=settings.max_response_nodes(),
        max_db_articles=settings.max_db_articles(),
        strict_limits=settings.strict_limits(),
    )
