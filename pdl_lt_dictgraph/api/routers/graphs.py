"""Der Graph-Katalog — vorberechnete Graphen hochladen, listen, abrufen."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Header, HTTPException, Query, UploadFile
from fastapi.responses import PlainTextResponse

from ... import settings
from ...core import importer, store
from ...core.models import RELATION_TYPES, GraphData, GraphMeta
from ..schemas import PublishRequest

router = APIRouter(prefix="/graphs", tags=["graphs"])


def require_admin(x_admin_token: str = Header(default="")) -> None:
    """Schreibende Zugriffe auf den Katalog.

    Der Katalog liegt auf einem dauerhaften Mount. Ohne Schranke könnte jeder,
    der die Seite erreicht, ihn unbegrenzt vollschreiben. Kein gesetztes Token
    heißt **gesperrt**, nicht offen.
    """
    expected = settings.admin_token()
    if not expected:
        raise HTTPException(503, "Schreibzugriff ist nicht eingerichtet (DICTGRAPH_ADMIN_TOKEN).")
    if x_admin_token != expected:
        raise HTTPException(403, "Kein Schreibzugriff auf den Katalog.")


@router.get("", response_model=list[GraphMeta])
def list_graphs(published_only: bool = True) -> list[GraphMeta]:
    """Kopfdaten, nicht Nutzlasten — eine Liste darf nicht megabyteweise wiegen."""
    return store.list_metas(published_only=published_only)


@router.get("/{graph_id}", response_model=GraphData)
def get_graph(
    graph_id: str,
    min_degree: int = Query(1, ge=0),
    types: str | None = Query(None, description="Kommaliste, z. B. compound,etymology"),
    max_nodes: int | None = Query(None, ge=1),
) -> GraphData:
    """Den Graphen ausliefern — gefiltert, bevor er über die Leitung geht."""
    selected = None
    if types is not None:
        selected = {t.strip() for t in types.split(",") if t.strip()}
        unknown = selected - set(RELATION_TYPES)
        if unknown:
            raise HTTPException(422, f"Unbekannte Relationstypen: {', '.join(sorted(unknown))}")
    try:
        graph_data, _ = store.load_filtered(
            graph_id, min_degree=min_degree, types=selected, max_nodes=max_nodes)
    except store.GraphNotFound as e:
        raise HTTPException(404, f"Graph nicht gefunden: {e}") from e
    except store.GraphTooLargeToSend as e:
        raise HTTPException(413, str(e)) from e
    return graph_data


@router.get("/{graph_id}/meta", response_model=GraphMeta)
def get_graph_meta(graph_id: str) -> GraphMeta:
    try:
        return store.get_meta(graph_id)
    except store.GraphNotFound as e:
        raise HTTPException(404, f"Graph nicht gefunden: {e}") from e


@router.get("/{graph_id}/export", response_class=PlainTextResponse)
def export_graph(graph_id: str, format: str = Query("json", pattern="^(json|csv)$")):
    """Ein Export-Endpunkt statt zweier Kopien im Browser.

    Die Hilfsfunktionen lagen im Vorgänger wörtlich doppelt vor
    (`DataImportPanel.tsx:39-75` und `GraphPanel.tsx:12-48`).
    """
    try:
        graph_data = store.load(graph_id)
    except store.GraphNotFound as e:
        raise HTTPException(404, f"Graph nicht gefunden: {e}") from e
    if format == "csv":
        return PlainTextResponse(
            store.to_export_csv(graph_data), media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{graph_id}.csv"'})
    return PlainTextResponse(
        store.to_export_json(graph_data), media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{graph_id}.json"'})


@router.post("/import", response_model=GraphMeta, status_code=201)
async def import_graph(file: UploadFile) -> GraphMeta:
    """Einen fertigen Graphen hochladen (JSON oder CSV) — Punkt 2c.

    Springt an Stufe 1 vorbei direkt in den Store: Hier ist nichts zu parsen
    und nichts zu bauen.
    """
    content = await file.read()
    if len(content) > settings.max_file_bytes():
        raise HTTPException(413, f"Datei zu groß (mehr als {settings.max_file_bytes() // settings.MB} MB).")
    try:
        graph_data, meta = importer.from_upload(file.filename or "graph.json", content)
    except importer.ImportError_ as e:
        raise HTTPException(422, str(e)) from e
    return store.save(graph_data, meta, published=False)


@router.post("/{graph_id}/publish", response_model=GraphMeta, dependencies=[Depends(require_admin)])
def publish_graph(graph_id: str, req: PublishRequest) -> GraphMeta:
    """Einen berechneten Graphen in den Katalog übernehmen — Punkt 2d."""
    try:
        return store.publish(graph_id, title=req.title, label_en=req.label_en)
    except store.GraphNotFound as e:
        raise HTTPException(404, f"Graph nicht gefunden: {e}") from e
    except ValueError as e:
        raise HTTPException(409, str(e)) from e


@router.delete("/{graph_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_graph(graph_id: str) -> None:
    try:
        store.delete(graph_id)
    except store.GraphNotFound as e:
        raise HTTPException(404, f"Graph nicht gefunden: {e}") from e
