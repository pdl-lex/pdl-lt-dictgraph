"""Datenmodell des Graphen — reine Formen, keine Abhängigkeit auf lxml,
psycopg oder FastAPI. Das Frontend spiegelt diese Typen in api/types.ts."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

RelationType = Literal["compound", "derivative", "family", "etymology"]

#: Reihenfolge ist die Anzeigereihenfolge in Legende und Statistik.
RELATION_TYPES: tuple[RelationType, ...] = ("compound", "derivative", "family", "etymology")

NodeRole = Literal["source", "target", "bidirectional"]

SourceKind = Literal["upload", "database", "imported", "seed"]


class GraphNode(BaseModel):
    id: str
    label: str
    role: NodeRole
    degree: int
    #: True, wenn im verarbeiteten Bestand ein eigener <entry> mit dieser id lag.
    #: False heißt: der Knoten ist nur Ziel eines Verweises. Über einen
    #: Buchstaben-Ausschnitt ist das der Normalfall (Verweise über
    #: Buchstabengrenzen), über ein ganzes Wörterbuch die Ausnahme (~3 % in bwb).
    resolved: bool = True


class GraphEdge(BaseModel):
    source: str
    target: str
    type: RelationType


class GraphData(BaseModel):
    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[GraphEdge] = Field(default_factory=list)


class FileReport(BaseModel):
    """Was eine einzelne Datei beigetragen hat — speist die Importtabelle."""

    filename: str
    entry_count: int = 0
    node_count: int = 0
    edge_count: int = 0
    error: str | None = None


class GraphMeta(BaseModel):
    """Kopfdaten eines Graphen. Klein genug, um sie zu listen, ohne die
    Nutzlast anzufassen."""

    id: str
    title: str
    source_kind: SourceKind
    node_count: int = 0
    edge_count: int = 0
    edge_counts_by_type: dict[str, int] = Field(default_factory=dict)
    #: Knoten mit eigenem <entry> im Bestand (siehe GraphNode.resolved).
    resolved_node_count: int = 0
    #: Anzahl mehrfach vergebener xml:id. In bwb sind es 362 — zwei Artikel
    #: werden dabei zu einem Knoten mit zusammengelegten Kanten.
    duplicate_ids: int = 0
    file_count: int = 0
    entry_count: int = 0
    duration_ms: int = 0
    created_at: str = ""
    published: bool = False
    label_en: str | None = None
    truncated: bool = False
    notes: list[str] = Field(default_factory=list)


class BuildReport(BaseModel):
    """Ergebnis eines Graphaufbaus, ohne die Nutzlast."""

    meta: GraphMeta
    files: list[FileReport] = Field(default_factory=list)
