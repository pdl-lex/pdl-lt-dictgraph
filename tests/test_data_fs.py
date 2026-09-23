"""Upload-Sessions, ZIP und Scan — die Sicherheitsfälle sind der Punkt."""
from __future__ import annotations

import io
import zipfile
from pathlib import Path

import pytest

from pdl_lt_dictgraph import settings
from pdl_lt_dictgraph.core import data

XML = b'<?xml version="1.0"?><TEI xmlns="http://www.tei-c.org/ns/1.0"><entry xml:id="x__a"/></TEI>'


def make_zip(entries: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, content in entries.items():
            z.writestr(name, content)
    return buf.getvalue()


def test_upload_accepts_wellformed_xml() -> None:
    _, dest = data.new_session()
    assert data.save_upload(dest, "gut.xml", XML) == []
    assert (dest / "gut.xml").is_file()


def test_upload_rejects_other_extensions() -> None:
    _, dest = data.new_session()
    errors = data.save_upload(dest, "boese.exe", b"MZ")
    assert errors and "nur XML" in errors[0]
    assert not (dest / "boese.exe").exists()


def test_upload_rejects_fake_xml() -> None:
    """Endung .xml allein genügt nicht — die Magic-Bytes entscheiden."""
    _, dest = data.new_session()
    errors = data.save_upload(dest, "getarnt.xml", b"MZ\x00binaer")
    assert errors and "keine gültige XML" in errors[0]
    assert not (dest / "getarnt.xml").exists()


def test_upload_rejects_oversized_file(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DICTGRAPH_MAX_FILE_MB", "1")
    _, dest = data.new_session()
    errors = data.save_upload(dest, "gross.xml", b"<" + b"x" * (2 * settings.MB))
    assert errors and "zu groß" in errors[0]


def test_folder_upload_keeps_subdirectories() -> None:
    """Ordner-Upload liefert Namen wie 'A/Aast.xml' über webkitRelativePath."""
    _, dest = data.new_session()
    assert data.save_upload(dest, "A/Aast.xml", XML) == []
    assert (dest / "A" / "Aast.xml").is_file()
    assert data.scan(dest)[0]["subdir"] == "A"


@pytest.mark.parametrize("name", ["../entkommen.xml", "a/../../entkommen.xml", "C:\\laufwerk.xml"])
def test_upload_rejects_path_traversal(name: str) -> None:
    _, dest = data.new_session()
    errors = data.save_upload(dest, name, XML)
    assert errors, f"{name} hätte abgelehnt werden müssen"
    assert not (dest.parent.parent / "entkommen.xml").exists()


def test_absolute_name_is_stripped_not_rejected() -> None:
    """Ein führender Schrägstrich wird abgestreift, nicht abgelehnt: die Datei
    landet in der Session, nicht im Wurzelverzeichnis. Browser schicken solche
    Namen gelegentlich; eine Ablehnung wäre unnötig streng, ein absoluter Pfad
    dagegen gefährlich."""
    _, dest = data.new_session()
    assert data.save_upload(dest, "/absolut.xml", XML) == []
    assert (dest / "absolut.xml").is_file()
    assert not Path("/absolut.xml").exists()


def test_no_upload_ever_leaves_its_session() -> None:
    """Die Eigenschaft, auf die es ankommt — unabhängig davon, ob ein Name
    abgelehnt oder entschärft wird."""
    _, dest = data.new_session()
    for name in ["../weg.xml", "/weg.xml", "a/../../weg.xml", "C:\\weg.xml", "./weg.xml"]:
        data.save_upload(dest, name, XML)
    written = {p.resolve() for p in dest.rglob("*.xml")}
    assert all(p.is_relative_to(dest.resolve()) for p in written)


def test_zip_is_extracted() -> None:
    _, dest = data.new_session()
    assert data.save_upload(dest, "paket.zip", make_zip({"A/eins.xml": XML, "A/zwei.xml": XML})) == []
    assert len(data.scan(dest)) == 2
    # Das ZIP selbst bleibt nicht liegen.
    assert not (dest / "paket.zip").exists()


def test_zip_slip_is_blocked() -> None:
    _, dest = data.new_session()
    data.save_upload(dest, "boese.zip", make_zip({"../../entkommen.xml": XML, "brav.xml": XML}))
    assert not (dest.parent.parent / "entkommen.xml").exists()
    assert [f["filename"] for f in data.scan(dest)] == ["brav.xml"]


def test_zip_with_fake_xml_member_is_dropped() -> None:
    _, dest = data.new_session()
    data.save_upload(dest, "gemischt.zip", make_zip({"echt.xml": XML, "getarnt.xml": b"MZbinaer"}))
    assert [f["filename"] for f in data.scan(dest)] == ["echt.xml"]


def test_zip_bomb_is_capped(monkeypatch: pytest.MonkeyPatch) -> None:
    """Das Limit greift auf den geschriebenen Bytes — die Angabe im ZIP-Kopf
    kann lügen."""
    monkeypatch.setenv("DICTGRAPH_MAX_ZIP_MB", "1")
    _, dest = data.new_session()
    errors = data.save_upload(dest, "bombe.zip", make_zip({"gross.xml": b"<" + b"x" * (3 * settings.MB)}))
    assert errors and "zu groß" in errors[0]


def test_session_id_must_be_hex() -> None:
    with pytest.raises(ValueError):
        data.session_path("../../etc")


def test_uploads_root_itself_is_not_a_valid_directory() -> None:
    """Sonst sähe eine Anfrage rekursiv die Sessions aller anderen."""
    data.new_session()
    with pytest.raises(PermissionError):
        data.resolve_session_directory(settings.uploads_root())


def test_resolve_rejects_paths_outside_uploads() -> None:
    with pytest.raises(PermissionError):
        data.resolve_session_directory(Path.home())


def test_resolve_accepts_own_session() -> None:
    _, dest = data.new_session()
    assert data.resolve_session_directory(dest) == dest.resolve()


def test_prune_removes_expired_sessions(monkeypatch: pytest.MonkeyPatch) -> None:
    import os
    import time

    _, old = data.new_session()
    _, fresh = data.new_session()
    past = time.time() - 10 * 3600
    os.utime(old, (past, past))
    monkeypatch.setenv("DICTGRAPH_SESSION_TTL_H", "6")
    assert data.prune_sessions() == 1
    assert not old.exists() and fresh.exists()
