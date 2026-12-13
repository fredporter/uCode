"""GridSmith Python bridge contract (S6, [8410b] CP5).

Two halves:

1. Argv construction against a fake ``gridsmith`` executable (JSON on
   stdout, argv recorded to a file) — proves ``export_uvox(fmt=...)``
   forwards ``--format``/``--export-id``/``--created-at`` only when
   supplied, and that the default call is byte-identical to before.
2. Two-process persistence through the real CLI: a fresh ``tsup`` build
   of ``agents/gridsmith/dist/cli.js`` is invoked via separate
   subprocesses (the bridge's own execution model, with
   ``GRIDSMITH_WORKSPACE_ROOT`` pinned to a temp dir) and
   edit-then-export preserves the cell edit. This half skips when the
   repo ``tsup`` binary is unavailable so minimal checkouts stay green.
"""

from __future__ import annotations

import importlib.util
import json
import os
import subprocess
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[1]
BRIDGE_PATH = REPO_ROOT / "runtimes" / "basic" / "bridge" / "gridsmith_bridge.py"
CLI_ENTRY = REPO_ROOT / "agents" / "gridsmith" / "dist" / "cli.js"
TSUP_BIN = REPO_ROOT / "node_modules" / ".bin" / "tsup"


def _load_bridge():
    spec = importlib.util.spec_from_file_location("gridsmith_bridge", BRIDGE_PATH)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


bridge = _load_bridge()

FAKE_CLI = """#!/usr/bin/env python3
import json, os, sys
record = os.environ.get("FAKE_RECORD")
if record:
    with open(record, "a", encoding="utf-8") as fh:
        fh.write(json.dumps(sys.argv[1:]) + "\\n")
print(json.dumps({"ok": True, "argv": sys.argv[1:]}))
"""


@pytest.fixture()
def fake_gridsmith(tmp_path, monkeypatch):
    record = tmp_path / "argv.log"
    bindir = tmp_path / "bin"
    bindir.mkdir()
    exe = bindir / "gridsmith"
    exe.write_text(FAKE_CLI, encoding="utf-8")
    exe.chmod(0o755)
    monkeypatch.setenv("PATH", f"{bindir}:{os.environ.get('PATH', '')}")
    monkeypatch.setenv("FAKE_RECORD", str(record))
    return record


def _recorded(record: Path) -> list[list[str]]:
    return [json.loads(line) for line in record.read_text(encoding="utf-8").splitlines() if line.strip()]


def test_export_uvox_default_argv_unchanged(fake_gridsmith):
    result = bridge.export_uvox("g1", "out.uvox")
    assert result.success is True, result.error
    assert _recorded(fake_gridsmith) == [["uvox", "export", "--grid-id", "g1", "--output", "out.uvox"]]


def test_export_uvox_forwards_format_and_pins(fake_gridsmith):
    result = bridge.export_uvox(
        "g2", "out2.uvox", fmt="v2",
        export_id="exp-1", created_at="2026-12-13T00:00:00.000Z",
    )
    assert result.success is True, result.error
    assert _recorded(fake_gridsmith) == [[
        "uvox", "export", "--grid-id", "g2", "--output", "out2.uvox",
        "--format", "v2", "--export-id", "exp-1",
        "--created-at", "2026-12-13T00:00:00.000Z",
    ]]


def test_export_uvox_format_only(fake_gridsmith):
    result = bridge.export_uvox("g3", "out3.uvox", fmt="v2")
    assert result.success is True, result.error
    (argv,) = _recorded(fake_gridsmith)
    assert argv[-2:] == ["--format", "v2"]
    assert "--export-id" not in argv and "--created-at" not in argv


def test_missing_gridsmith_binary_maps_to_error(tmp_path, monkeypatch):
    monkeypatch.setenv("PATH", str(tmp_path / "empty"))
    (tmp_path / "empty").mkdir(exist_ok=True)
    result = bridge.list_tools()
    assert result.success is False
    assert "gridsmith CLI not found" in (result.error or "")


def _build_cli() -> None:
    subprocess.run(
        [str(TSUP_BIN), "src/cli.ts", "--format", "esm", "--out-dir", "dist"],
        cwd=REPO_ROOT / "agents" / "gridsmith",
        check=True,
        capture_output=True,
        text=True,
        timeout=180,
    )


@pytest.mark.skipif(not TSUP_BIN.exists(), reason="repo tsup binary unavailable")
def test_two_process_persistence_through_real_cli(tmp_path):
    _build_cli()
    assert CLI_ENTRY.exists()
    workspace = tmp_path / "ws"
    workspace.mkdir()
    env = {**os.environ, "GRIDSMITH_WORKSPACE_ROOT": str(workspace)}

    def run(*args: str) -> subprocess.CompletedProcess:
        return subprocess.run(
            ["node", str(CLI_ENTRY), *args],
            cwd=str(workspace), env=env, capture_output=True, text=True, timeout=60,
        )

    created = run("grid", "create", "--grid-id", "bp1", "--cols", "6", "--rows", "4")
    assert created.returncode == 0, created.stderr
    assert json.loads(created.stdout)["gridId"] == "bp1"

    edited = run("cell", "edit", "--grid-id", "bp1", "--x", "1", "--y", "2", "--char", "@")
    assert edited.returncode == 0, edited.stderr
    assert json.loads(edited.stdout)["cell"]["char"] == "@"

    out = tmp_path / "export.uvox"
    exported = run("uvox", "export", "--grid-id", "bp1", "--output", str(out), "--format", "v2")
    assert exported.returncode == 0, exported.stderr
    payload = json.loads(exported.stdout)
    assert payload["format"] == "v2"
    manifest = json.loads(out.read_text(encoding="utf-8"))
    assert manifest["format"] == "uvox/2"
    cells = manifest["layerMaps"][0]["cells"]
    assert any(c.get("char") == "@" for c in cells)
