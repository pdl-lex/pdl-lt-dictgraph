"""FastAPI-Einstiegspunkt des Wörterbuch-Graphen.

Start:  uv run uvicorn pdl_lt_dictgraph.api.main:app --reload
Docs:   http://localhost:8000/docs
"""
from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from ..core import data as core_data
from ..core import store
from ..wbdb import index_store
from ..wbdb.connection import close_pool, init_pool
from .routers import config, data, db_index, graph, graphs


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    # Ablagen anlegen und den Startbestand des Katalogs übernehmen.
    store.init()
    # Beim Start aufräumen statt per Zeitplan: Der Prozess wird ohnehin
    # regelmäßig neu gestartet, und ein Aufräumer, der nie läuft, ist schlimmer
    # als keiner. Was hier liegen bleibt, holt der nächste Start.
    core_data.prune_sessions()
    store.prune()
    # Der Index-Cache; ohne Zugangsdaten bleibt der Pool aus, und die
    # Datenbank-Auswahl meldet das sauber statt zu scheitern.
    index_store.init_db()
    init_pool()
    yield
    close_pool()


app = FastAPI(
    title="LexoTerm Tools — Wörterbuch-Graph",
    description="Verweisstruktur von TEI-Lex-0-Artikeln als Netzwerk.",
    version="0.1.0",
    lifespan=lifespan,
)

# Keine CORS-Middleware: der Vite-Dev-Server proxyt /api auf :8000, und in
# Produktion kommen Frontend und API vom selben Origin (siehe Mount unten).


@app.get("/health", tags=["meta"], include_in_schema=False)
@app.get("/api/health", tags=["meta"])
def health() -> dict:
    """Liveness-Check (auch unter /health, für den Container-Healthcheck)."""
    return {"status": "ok"}


for module in (config, data, db_index, graph, graphs):
    app.include_router(module.router, prefix="/api")


class _HttpOnlyStaticFiles(StaticFiles):
    """StaticFiles lehnt Nicht-HTTP-Scopes (etwa WebSocket-Handshakes) sonst mit
    einem unbehandelten AssertionError ab, statt sauber abzulehnen — etwa wenn
    eine Browser-Erweiterung einen WS-Verbindungsversuch auf einen nicht
    gerouteten Pfad macht. Ein vor dem `accept()` gesendetes `websocket.close`
    lässt uvicorn den Handshake stattdessen mit HTTP 403 beantworten."""

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http":
            if scope["type"] == "websocket":
                await send({"type": "websocket.close", "code": 1000})
            return
        await super().__call__(scope, receive, send)


# In Produktion das gebaute Frontend (frontend/dist) unter "/" ausliefern.
# Nur mounten, wenn der Build existiert — im Dev läuft das Frontend separat.
_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if _DIST.is_dir():
    app.mount("/", _HttpOnlyStaticFiles(directory=str(_DIST), html=True), name="frontend")
