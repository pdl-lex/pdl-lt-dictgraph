"""Dateien hinein — Upload (XML/ZIP/Ordner), Entpacken, Scan, Aufräumen.

Übernommen aus `pdl-lt-dictconsistency_v2` (core/data.py). Dieses Modul kennt
Dateien und Sessions; von TEI, Graphen und der Datenbank hat es nie gehört.
Sein Ergebnis ist ein Verzeichnis — dieselbe Naht wie dort, und eine
wbdb-Auswahl wird später in genau so eine Session materialisiert.

Zwei Abweichungen von der Vorlage:

- Das Upload-Wurzelverzeichnis liegt unter `DICTGRAPH_DATA_DIR`, nicht unter
  `tempfile.gettempdir()`. Im Container wäre das die beschreibbare
  Container-Schicht — unbegrenzt und bei jedem Neustart weg.
- `prune_sessions()` gibt es hier. Die Vorlage räumt nur auf, wenn jemand
  DELETE aufruft; auf einer lange laufenden VM wächst das sonst unbegrenzt.
"""
from __future__ import annotations

import re
import shutil
import time
import uuid
import zipfile
from pathlib import Path

from .. import settings

_SESSION_ID = re.compile(r"[0-9a-f]{32}")


# ── Sessions ────────────────────────────────────────────────────────────────

def new_session() -> tuple[str, Path]:
    session_id = uuid.uuid4().hex
    path = settings.uploads_root() / session_id
    path.mkdir(parents=True, exist_ok=True)
    return session_id, path


def session_path(session_id: str) -> Path:
    """Pfad einer bestehenden Session; wirft bei ungültiger id."""
    if not _SESSION_ID.fullmatch(session_id or ""):
        raise ValueError("Ungültige Session-ID.")
    root = settings.uploads_root().resolve()
    path = (root / session_id).resolve()
    if not path.is_relative_to(root) or not path.is_dir():
        raise ValueError("Session nicht gefunden.")
    return path


def clear_session(session_id: str) -> None:
    shutil.rmtree(session_path(session_id), ignore_errors=True)


def prune_sessions() -> int:
    """Abgelaufene Upload-Sessions löschen; gibt die Anzahl zurück."""
    root = settings.uploads_root()
    if not root.is_dir():
        return 0
    cutoff = time.time() - settings.session_ttl_hours() * 3600
    removed = 0
    for entry in root.iterdir():
        if not entry.is_dir() or not _SESSION_ID.fullmatch(entry.name):
            continue
        if entry.stat().st_mtime < cutoff:
            shutil.rmtree(entry, ignore_errors=True)
            removed += 1
    return removed


def resolve_session_directory(directory: str | Path) -> Path:
    """Ein `directory` aus einer Anfrage auf eine eigene Upload-Session
    einschränken.

    Anders als in dictconsistency gibt es hier **keine** freie Pfadeingabe:
    jedes Verzeichnis stammt aus einem Upload oder aus dem Laden aus der
    Datenbank. Damit ist die nicht erratbare Session-id die Zugriffsgrenze —
    und `UPLOADS_ROOT` selbst darf nie durchgehen, sonst sähe eine Anfrage
    rekursiv die Sessions aller anderen.
    """
    root = settings.uploads_root().resolve()
    base = Path(directory).expanduser().resolve()
    if base == root or not base.is_relative_to(root):
        raise PermissionError(f"Kein gültiges Datenverzeichnis: {base}")
    if not _SESSION_ID.fullmatch(base.relative_to(root).parts[0]):
        raise PermissionError(f"Kein gültiges Datenverzeichnis: {base}")
    if not base.is_dir():
        raise FileNotFoundError(str(base))
    return base


# ── Dateien annehmen ────────────────────────────────────────────────────────

def is_valid_xml(file_path: Path) -> bool:
    """Magic-Bytes-Prüfung: beginnt die Datei überhaupt mit XML?"""
    try:
        with open(file_path, "rb") as f:
            header = f.read(100).lstrip()
        return header.startswith(b"<?xml") or header.startswith(b"<")
    except OSError:
        return False


def _safe_relative_path(filename: str) -> Path | None:
    """Client-Dateinamen (bei Ordner-Upload mit Unterordnern aus
    `webkitRelativePath`) in einen sicheren relativen Pfad wandeln: keine
    `..`-Segmente, keine absoluten Pfade, kein Laufwerksbuchstabe.
    None = unsicher."""
    normalized = filename.replace("\\", "/")
    parts = [p for p in normalized.split("/") if p not in ("", ".")]
    if not parts or ":" in parts[0] or any(p == ".." for p in parts):
        return None
    return Path(*parts)


def extract_zip(zip_path: Path, extract_to: Path) -> int:
    """XML-Dateien aus einem ZIP entpacken — mit Zip-Slip- und Zip-Bomb-Schutz.

    Das Größenlimit greift auf den **tatsächlich geschriebenen** Bytes; die im
    ZIP-Kopf angegebene Größe kann lügen.
    """
    limit = settings.max_zip_bytes()
    xml_count = 0
    total_size = 0
    try:
        with zipfile.ZipFile(zip_path, "r") as zip_ref:
            for member in zip_ref.namelist():
                if ".." in member or member.startswith("/") or member.startswith("\\"):
                    continue
                if not member.lower().endswith(".xml"):
                    continue
                target = extract_to / Path(member)
                if not target.resolve().is_relative_to(extract_to.resolve()):
                    continue
                target.parent.mkdir(parents=True, exist_ok=True)
                try:
                    with zip_ref.open(member) as src, open(target, "wb") as dst:
                        while chunk := src.read(1024 * 1024):
                            total_size += len(chunk)
                            if total_size > limit:
                                raise ValueError(
                                    f"ZIP zu groß (mehr als {limit // 1024 // 1024} MB entpackt)."
                                )
                            dst.write(chunk)
                except ValueError:
                    target.unlink(missing_ok=True)
                    raise
                if is_valid_xml(target):
                    xml_count += 1
                else:
                    target.unlink()
    except zipfile.BadZipFile as e:
        raise ValueError("Ungültige oder beschädigte ZIP-Datei.") from e
    return xml_count


def save_upload(dest: Path, filename: str, content: bytes) -> list[str]:
    """Eine hochgeladene Datei (XML oder ZIP) sicher in `dest` ablegen.

    `filename` darf Unterordner enthalten (Ordner-Upload) — die werden
    unterhalb von `dest` nachgebildet, damit Buchstabenordner erhalten bleiben.
    Gibt Fehlermeldungen zurück; leer heißt: angenommen.
    """
    rel = _safe_relative_path(filename)
    if rel is None:
        return [f"Ungültiger Dateiname übersprungen: {filename}"]
    safe_name = rel.name
    max_bytes = settings.max_file_bytes()
    if len(content) > max_bytes:
        return [f"{safe_name} ist zu groß (mehr als {max_bytes // 1024 // 1024} MB)."]

    dest_resolved = dest.resolve()
    file_path = dest / rel
    if not file_path.resolve().is_relative_to(dest_resolved):
        return [f"Ungültiger Pfad übersprungen: {filename}"]
    file_path.parent.mkdir(parents=True, exist_ok=True)
    file_path.write_bytes(content)

    errors: list[str] = []
    lower = safe_name.lower()
    if lower.endswith(".zip"):
        try:
            extract_zip(file_path, file_path.parent)
        except ValueError as e:
            errors.append(str(e))
        finally:
            file_path.unlink(missing_ok=True)
    elif lower.endswith(".xml"):
        if not is_valid_xml(file_path):
            file_path.unlink(missing_ok=True)
            errors.append(f"{safe_name} ist keine gültige XML-Datei.")
    else:
        file_path.unlink(missing_ok=True)
        errors.append(f"{safe_name}: nur XML- oder ZIP-Dateien.")
    return errors


# ── Verzeichnis ansehen ─────────────────────────────────────────────────────

def scan(directory: str | Path) -> list[dict]:
    """Alle gültigen *.xml rekursiv als {subdir, filename, size_kb}."""
    base = Path(directory).expanduser()
    out: list[dict] = []
    for file_path in sorted(base.rglob("*.xml")):
        if not is_valid_xml(file_path):
            continue
        rel_parent = file_path.relative_to(base).parent
        out.append({
            "subdir": str(rel_parent) if rel_parent != Path(".") else ".",
            "filename": file_path.name,
            "size_kb": round(file_path.stat().st_size / 1024, 2),
        })
    return out
