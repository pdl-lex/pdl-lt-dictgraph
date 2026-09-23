"""Dateizugriff für die Graph-Kernlogik — übernommen aus
pdl-lt-dictconsistency_v2 (core/source.py), ohne `get_quelle`: die
Quellenangabe ist eine Sache der Prüfungen, nicht des Graphen."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from lxml import etree


@dataclass(frozen=True)
class XmlFileRef:
    """Verweis auf eine XML-Datei relativ zu einem Basisverzeichnis."""

    subdir: str
    filename: str

    def resolve(self, base_path: Path) -> Path:
        if self.subdir == ".":
            return base_path / self.filename
        return base_path / self.subdir / self.filename

    @property
    def display(self) -> str:
        """Anzeigename mit Unterverzeichnis — Dateinamen wiederholen sich über
        Buchstabenordner hinweg, der blanke Name wäre mehrdeutig."""
        return self.filename if self.subdir == "." else f"{self.subdir}/{self.filename}"

    @classmethod
    def from_dict(cls, data: dict) -> "XmlFileRef":
        return cls(subdir=data["subdir"], filename=data["filename"])


def scan_xml_files(base_path: str | Path) -> list[XmlFileRef]:
    """Alle *.xml unter base_path rekursiv auflisten (subdir = relativer
    Elternpfad, "." für Dateien direkt im Basisverzeichnis)."""
    base = Path(base_path).expanduser()
    refs: list[XmlFileRef] = []
    for file_path in sorted(base.rglob("*.xml")):
        rel_parent = file_path.relative_to(base).parent
        subdir = str(rel_parent) if rel_parent != Path(".") else "."
        refs.append(XmlFileRef(subdir=subdir, filename=file_path.name))
    return refs


def make_parser() -> etree.XMLParser:
    """Sicherer XML-Parser (keine DTD, kein Netzwerk, keine Entity-Auflösung)."""
    return etree.XMLParser(
        dtd_validation=False,
        load_dtd=False,
        no_network=True,
        resolve_entities=False,
    )
