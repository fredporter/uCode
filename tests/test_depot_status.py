"""Read-only Sonic Depot status contract (Sprint 1, S1-11)."""

from __future__ import annotations

import json
from pathlib import Path

from ucode_runtime.depot_status import (
    DEPOT_STATUS_CONTRACT,
    DEFAULT_DEPOT_ROOT,
    depot_status,
    depot_status_lines,
    format_bytes,
    resolve_depot_root,
)


def _depot(tmp_path: Path, *, with_file: bool = True, raw: str | None = None) -> Path:
    root = tmp_path / "Depot"
    root.mkdir(parents=True, exist_ok=True)
    payload = root / "fixture-artifact.tar.gz"
    if with_file:
        payload.write_bytes(b"depot-fixture")
    record = {
        "fixture": {
            "id": "fixture",
            "kind": "package",
            "version": "1.0.0",
            "file_name": "fixture-artifact.tar.gz",
            "relative_path": "fixture-artifact.tar.gz",
            "size_bytes": 13,
            "sha256": "0" * 64,
        }
    }
    (root / "depot_manifest.json").write_text(
        raw if raw is not None else json.dumps(record), encoding="utf-8"
    )
    return root


def test_healthy_depot_reports_artifacts_and_retained_bytes(tmp_path: Path) -> None:
    root = _depot(tmp_path)

    status = depot_status(root)

    assert status["format"] == DEPOT_STATUS_CONTRACT
    assert status["state"] == "healthy"
    assert status["artifacts"] == 1
    assert status["retainedBytes"] == 13
    assert status["reclaimableBytes"] == 0
    assert status["missing"] == []
    assert status["root"] == str(root)


def test_missing_artifact_degrades_without_failing(tmp_path: Path) -> None:
    root = _depot(tmp_path, with_file=False)

    status = depot_status(root)

    assert status["state"] == "degraded"
    assert status["artifacts"] == 1
    assert status["retainedBytes"] == 0
    assert status["missing"] == ["fixture"]


def test_depot_counts_retained_directory_bundle(tmp_path: Path) -> None:
    root = _depot(tmp_path)
    bundle = root / "fonts"
    bundle.mkdir()
    (bundle / "font.woff").write_bytes(b"font")
    manifest = root / "depot_manifest.json"
    records = json.loads(manifest.read_text())
    records["fonts"] = {"kind": "bundle", "relative_path": "fonts", "size_bytes": 4}
    manifest.write_text(json.dumps(records))

    status = depot_status(root)
    assert status["state"] == "healthy"
    assert status["retainedBytes"] == 17

    (bundle / "font.woff").unlink()
    bundle.rmdir()
    bundle.touch()
    assert depot_status(root)["missing"] == ["fonts"]


def test_unavailable_states_name_the_reason(tmp_path: Path) -> None:
    absent = tmp_path / "not-a-depot"
    empty = tmp_path / "empty-depot"
    empty.mkdir()
    malformed = _depot(tmp_path / "malformed", raw="{not json")

    assert depot_status(absent)["state"] == "unavailable"
    assert "not found" in depot_status(absent)["reason"].lower()
    assert "manifest" in depot_status(empty)["reason"].lower()
    assert depot_status(malformed)["state"] == "unavailable"
    assert "unreadable" in depot_status(malformed)["reason"].lower()


def test_root_resolution_prefers_sonic_depot_root(monkeypatch, tmp_path: Path) -> None:
    assert resolve_depot_root({}) == DEFAULT_DEPOT_ROOT
    assert resolve_depot_root({"SONIC_DEPOT_ROOT": str(tmp_path)}) == tmp_path
    monkeypatch.setenv("SONIC_DEPOT_ROOT", str(tmp_path))
    assert depot_status()["root"] == str(tmp_path)


def test_status_is_read_only(tmp_path: Path) -> None:
    root = _depot(tmp_path)
    manifest = root / "depot_manifest.json"
    before = (manifest.read_bytes(), manifest.stat().st_mtime_ns)

    depot_status(root)

    assert (manifest.read_bytes(), manifest.stat().st_mtime_ns) == before


def test_prompt_lines_match_the_gridcore_wording(tmp_path: Path) -> None:
    lines = depot_status_lines(depot_status(_depot(tmp_path)))

    assert lines[0].startswith("Depot:")
    assert lines[1].startswith("Artifacts:")
    assert lines[2].startswith("Retained:")
    assert lines[3].startswith("Reclaimable:")
    assert format_bytes(4578459) == "4.4 MB"
    assert format_bytes(0) == "0 B"


def test_offline_transport_no_longer_owns_the_sonic_grammar(tmp_path: Path, monkeypatch) -> None:
    """The grammar lives once, in GridCore; the offline transport is a fallback."""
    from ucode_runtime.offline_terminal import TerminalInput

    monkeypatch.setenv("SONIC_DEPOT_ROOT", str(_depot(tmp_path)))
    output = TerminalInput().feed("SONIC DEPOT STATUS\r")
    assert "Artifacts:" not in output
