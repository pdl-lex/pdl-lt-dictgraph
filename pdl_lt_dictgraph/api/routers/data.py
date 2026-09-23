"""Stufe 1: Dateien hinein, ein Verzeichnis heraus."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
# Bewusst Starlettes UploadFile, nicht das von FastAPI: Letzteres ist eine
# *Unterklasse*, und ein selbst geparstes Formular liefert die Basisklasse.
# `isinstance(v, fastapi.UploadFile)` wäre hier also immer falsch — und der
# Upload scheiterte mit „Keine Dateien empfangen", obwohl Dateien ankamen.
from starlette.datastructures import UploadFile

from ... import settings
from ...core import data
from ..schemas import DatasetResponse

router = APIRouter(prefix="/data", tags=["data"])


@router.post("/upload", response_model=DatasetResponse)
async def upload(request: Request, session_id: str | None = None) -> DatasetResponse:
    """XML-, ZIP- oder Ordner-Upload in eine Session.

    Das Formular wird **von Hand** gelesen, nicht über `files: list[UploadFile]`:
    Starlette begrenzt Multipart-Teile standardmäßig auf 1000. Ein Ordner-Upload
    mit mehr Dateien stirbt sonst mitten im Strom als Verbindungsabbruch
    (im Browser „NetworkError"), nicht als saubere 4xx-Antwort.

    `form.multi_items()` statt `form.values()`: Letzteres entdoppelt nach
    Feldname und liefert bei gleichnamigen Feldern nur einen Teil.
    """
    limit = settings.max_upload_files()
    form = await request.form(
        max_files=limit, max_fields=limit, max_part_size=settings.max_file_bytes()
    )
    try:
        uploads = [v for _, v in form.multi_items() if isinstance(v, UploadFile)]
        if not uploads:
            raise HTTPException(422, "Keine Dateien empfangen.")

        if session_id:
            try:
                dest = data.session_path(session_id)
            except ValueError as e:
                raise HTTPException(404, str(e)) from e
        else:
            session_id, dest = data.new_session()

        errors: list[str] = []
        for upload_file in uploads:
            content = await upload_file.read()
            # webkitRelativePath reist im Dateinamen mit, damit Unterordner
            # (Buchstabenordner) erhalten bleiben.
            errors.extend(data.save_upload(dest, upload_file.filename or "unbenannt", content))

        files = data.scan(dest)
        if not files:
            errors.append("Keine verwertbaren XML-Dateien im Upload.")
        return DatasetResponse(
            directory=str(dest), session_id=session_id,
            file_count=len(files), files=files, errors=errors,
        )
    finally:
        await form.close()


@router.get("/scan", response_model=DatasetResponse)
def scan_session(directory: str) -> DatasetResponse:
    """Eine bestehende Session erneut ansehen."""
    try:
        base = data.resolve_session_directory(directory)
    except PermissionError as e:
        raise HTTPException(403, str(e)) from e
    except FileNotFoundError as e:
        raise HTTPException(404, f"Verzeichnis nicht gefunden: {e}") from e
    files = data.scan(base)
    return DatasetResponse(
        directory=str(base), session_id=base.name, file_count=len(files), files=files,
    )


@router.delete("/upload/{session_id}", status_code=204)
def delete_session(session_id: str) -> None:
    try:
        data.clear_session(session_id)
    except ValueError as e:
        raise HTTPException(404, str(e)) from e
