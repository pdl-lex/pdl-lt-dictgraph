"""Graphen auf der Platte — flüchtig und veröffentlicht.

Dieses Modul weiß, wie ein Graph gespeichert und gefunden wird; wie er
entstanden ist, hat es nie gehört. `save()` rufen drei Stellen auf, die sonst
keinen Code teilen: der Bau aus Dateien, der Import einer fertigen Datei und
das Übernehmen in den Katalog.

Dateien statt SQLite-Blobs: Die Nutzlasten reichen von 80 KB bis mehrere MB;
als `FileResponse` erledigt Starlette ETag, Range und gzip, ohne dass irgendwo
serialisiert wird. Je Graph liegen zwei Dateien nebeneinander — `<id>.json`
mit den Daten und `<id>.meta.json` mit den Kopfdaten. Das Auflisten liest nur
die kleinen Meta-Dateien.

Zwei Ablagen:
  published/  der Katalog. Bleibt, bis jemand ihn löscht.
  ephemeral/  gerade berechnet. Wird nach DICTGRAPH_GRAPH_TTL_H aufgeräumt.
"""
from __future__ import annotations

import json
import re
import shutil
import time
import unicodedata
import uuid
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from .. import settings
from .models import RELATION_TYPES, GraphData, GraphMeta

_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}")


class GraphNotFound(LookupError):
    pass


class GraphTooLargeToSend(RuntimeError):
    """Die Antwort überschriebe `DICTGRAPH_MAX_RESPONSE_NODES`. Der Aufrufer
    bekommt einen Vorschlag für einen höheren `min_degree` statt eines
    Graphen, den der Browser nicht zeichnen kann."""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def make_id(title: str) -> str:
    """Aus einem Titel eine dateisystemtaugliche id machen."""
    folded = unicodedata.normalize("NFKD", title)
    ascii_only = folded.encode("ascii", "ignore").decode("ascii").lower()
    slug = re.sub(r"[^a-z0-9]+", "_", ascii_only).strip("_")
    return slug[:64] or uuid.uuid4().hex


def _check_id(graph_id: str) -> str:
    """Pfad-Escape ausschließen: die id wird zu einem Dateinamen."""
    if not _ID.fullmatch(graph_id or ""):
        raise GraphNotFound(f"Ungültige Graph-Kennung: {graph_id!r}")
    return graph_id


def _dir_for(published: bool) -> Path:
    return settings.published_dir() if published else settings.ephemeral_dir()


def _paths(graph_id: str, published: bool) -> tuple[Path, Path]:
    base = _dir_for(published)
    return base / f"{graph_id}.json", base / f"{graph_id}.meta.json"


def init() -> None:
    """Ablagen anlegen und den Startbestand übernehmen.

    Kopiert wird nur, was im Katalog noch fehlt — ein gelöschter oder
    geänderter Graph kommt nicht zurück und wird nicht überschrieben.
    """
    for directory in (settings.published_dir(), settings.ephemeral_dir()):
        directory.mkdir(parents=True, exist_ok=True)

    seed = settings.seed_dir()
    if not seed.is_dir():
        return
    for meta_file in sorted(seed.glob("*.meta.json")):
        graph_id = meta_file.name[: -len(".meta.json")]
        data_file = seed / f"{graph_id}.json"
        target_data, target_meta = _paths(graph_id, published=True)
        if target_meta.exists() or not data_file.is_file():
            continue
        shutil.copyfile(data_file, target_data)
        shutil.copyfile(meta_file, target_meta)


def save(data: GraphData, meta: GraphMeta, *, published: bool = False) -> GraphMeta:
    """Einen Graphen ablegen. Ohne id bekommt er eine."""
    graph_id = _check_id(meta.id or uuid.uuid4().hex)
    meta = meta.model_copy(update={
        "id": graph_id,
        "published": published,
        "created_at": meta.created_at or _now(),
    })
    _dir_for(published).mkdir(parents=True, exist_ok=True)
    data_path, meta_path = _paths(graph_id, published)
    data_path.write_text(data.model_dump_json(), encoding="utf-8")
    meta_path.write_text(meta.model_dump_json(indent=2), encoding="utf-8")
    return meta


def _load_meta(path: Path) -> GraphMeta | None:
    try:
        return GraphMeta.model_validate_json(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def get_meta(graph_id: str) -> GraphMeta:
    _check_id(graph_id)
    for published in (False, True):
        _, meta_path = _paths(graph_id, published)
        if meta_path.is_file():
            meta = _load_meta(meta_path)
            if meta is not None:
                return meta
    raise GraphNotFound(graph_id)


def list_metas(*, published_only: bool = False) -> list[GraphMeta]:
    """Kopfdaten aller Graphen, neueste zuerst."""
    metas: list[GraphMeta] = []
    scopes = (True,) if published_only else (True, False)
    for published in scopes:
        directory = _dir_for(published)
        if not directory.is_dir():
            continue
        for meta_path in directory.glob("*.meta.json"):
            meta = _load_meta(meta_path)
            if meta is not None:
                metas.append(meta)
    return sorted(metas, key=lambda m: m.created_at, reverse=True)


def load(graph_id: str) -> GraphData:
    _check_id(graph_id)
    for published in (False, True):
        data_path, _ = _paths(graph_id, published)
        if data_path.is_file():
            return GraphData.model_validate_json(data_path.read_text(encoding="utf-8"))
    raise GraphNotFound(graph_id)


def load_filtered(
    graph_id: str,
    *,
    min_degree: int = 1,
    types: set[str] | None = None,
    max_nodes: int | None = None,
) -> tuple[GraphData, GraphMeta]:
    """Einen Graphen gefiltert ausliefern.

    Der Filter gehört auf den Server, nicht in den Browser: Über ganz bwb
    stehen 30.513 Knoten bei `min_degree=1` nur 5.574 bei 2 und 2.665 bei 3
    gegenüber. Ohne serverseitigen Filter lädt der Browser das Zehnfache
    dessen herunter, was er anschließend zeichnet.
    """
    data = load(graph_id)
    meta = get_meta(graph_id)

    edges = data.edges
    if types is not None:
        edges = [e for e in edges if e.type in types]

    degree: Counter[str] = Counter()
    for e in edges:
        degree[e.source] += 1
        degree[e.target] += 1

    keep = {n for n, d in degree.items() if d >= max(min_degree, 1)}
    nodes = [n.model_copy(update={"degree": degree[n.id]}) for n in data.nodes if n.id in keep]
    # Kanten zu weggefilterten Knoten würden ins Leere zeigen.
    edges = [e for e in edges if e.source in keep and e.target in keep]

    cap = max_nodes if max_nodes is not None else settings.max_response_nodes()
    if len(nodes) > cap:
        raise GraphTooLargeToSend(
            f"{len(nodes):,} Knoten überschreiten die Anzeigegrenze von {cap:,}. "
            f"Mindestgrad erhöhen oder Relationstypen einschränken.".replace(",", ".")
        )

    by_type = Counter(e.type for e in edges)
    filtered_meta = meta.model_copy(update={
        "node_count": len(nodes),
        "edge_count": len(edges),
        "edge_counts_by_type": {t: by_type.get(t, 0) for t in RELATION_TYPES},
        "resolved_node_count": sum(1 for n in nodes if n.resolved),
    })
    return GraphData(nodes=nodes, edges=edges), filtered_meta


def publish(graph_id: str, *, title: str | None = None, label_en: str | None = None) -> GraphMeta:
    """Einen flüchtigen Graphen in den Katalog übernehmen."""
    _check_id(graph_id)
    src_data, src_meta_path = _paths(graph_id, published=False)
    if not src_data.is_file():
        if _paths(graph_id, published=True)[0].is_file():
            raise ValueError("Dieser Graph liegt bereits im Katalog.")
        raise GraphNotFound(graph_id)

    meta = _load_meta(src_meta_path) or GraphMeta(id=graph_id, title=title or graph_id,
                                                  source_kind="imported")
    new_id = make_id(title) if title else graph_id
    if _paths(new_id, published=True)[1].exists():
        new_id = f"{new_id}_{uuid.uuid4().hex[:6]}"

    meta = meta.model_copy(update={
        "id": new_id,
        "title": title or meta.title,
        "label_en": label_en if label_en is not None else meta.label_en,
        "published": True,
    })
    dst_data, dst_meta = _paths(new_id, published=True)
    settings.published_dir().mkdir(parents=True, exist_ok=True)
    shutil.move(str(src_data), dst_data)
    dst_meta.write_text(meta.model_dump_json(indent=2), encoding="utf-8")
    src_meta_path.unlink(missing_ok=True)
    return meta


def delete(graph_id: str) -> None:
    _check_id(graph_id)
    found = False
    for published in (False, True):
        for path in _paths(graph_id, published):
            if path.is_file():
                path.unlink()
                found = True
    if not found:
        raise GraphNotFound(graph_id)


def prune() -> int:
    """Abgelaufene flüchtige Graphen löschen; gibt die Anzahl zurück.
    Der Katalog bleibt unangetastet."""
    directory = settings.ephemeral_dir()
    if not directory.is_dir():
        return 0
    cutoff = time.time() - settings.graph_ttl_hours() * 3600
    removed = 0
    for data_path in directory.glob("*.json"):
        if data_path.name.endswith(".meta.json"):
            continue
        if data_path.stat().st_mtime < cutoff:
            graph_id = data_path.stem
            data_path.unlink(missing_ok=True)
            (directory / f"{graph_id}.meta.json").unlink(missing_ok=True)
            removed += 1
    return removed


def to_export_json(data: GraphData) -> str:
    """Das Austauschformat des Vorgängers: `nodes` + `links`, ohne role/degree.
    So bleiben bestehende Dateien und Fremdwerkzeuge kompatibel."""
    return json.dumps({
        "nodes": [{"id": n.id, "label": n.label} for n in data.nodes],
        "links": [{"source": e.source, "target": e.target, "type": e.type} for e in data.edges],
    }, ensure_ascii=False, indent=2)


def to_export_csv(data: GraphData) -> str:
    import csv
    import io

    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(["source_node", "target_node", "type"])
    for e in data.edges:
        writer.writerow([e.source, e.target, e.type])
    return buf.getvalue()
