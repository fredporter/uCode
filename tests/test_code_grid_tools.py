"""Prove `code.grid.tools.list` serves the manifests without upgrading claims.

Positive: the checked-out tree lists modes 1/7 as available (homes
present, no api_prefix) and mode 9 as declared (api_prefix unprobed).
Negative: absent manifests, missing homes and a dead probe all stay
below `available`, so discovery cannot pass vacuously.
"""
from __future__ import annotations

import importlib.util
import json
import pathlib

REPO = pathlib.Path(__file__).resolve().parents[1]


def _load():
    spec = importlib.util.spec_from_file_location(
        "code_grid_tools", REPO / "scripts" / "code_grid_tools.py"
    )
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


tools = _load()


def _by_mode(payload):
    return {entry["mode"]: entry for entry in payload["tools"] if "mode" in entry}


def test_repo_listing_statuses():
    payload = tools.list_tools(REPO)
    assert payload["method"] == "code.grid.tools.list"
    by_mode = _by_mode(payload)
    assert sorted(by_mode) == [1, 7, 9]
    assert by_mode[1]["status"] == "available"
    assert by_mode[7]["status"] == "available"
    # Mode 9 declares /api/vector; unprobed it must not claim available.
    assert by_mode[9]["status"] == "declared"
    assert "not probed" in by_mode[9]["status_reason"]


def test_manifests_returned_verbatim():
    payload = tools.list_tools(REPO)
    for entry in payload["tools"]:
        shipped = json.loads((REPO / entry["manifest"]).read_text(encoding="utf-8"))
        for key, value in shipped.items():
            assert entry[key] == value


def test_absent_and_missing_home_stay_below_available(tmp_path):
    payload = tools.list_tools(tmp_path)
    assert [entry["status"] for entry in payload["tools"]] == ["absent"] * 3

    manifest = tmp_path / "packages" / "gridcore" / "mode.json"
    manifest.parent.mkdir(parents=True)
    manifest.write_text(
        json.dumps(
            {
                "schema": "ucode.mode/1",
                "id": "mode1",
                "mode": 1,
                "homes": ["does/not/exist"],
            }
        ),
        encoding="utf-8",
    )
    entry = tools.list_tools(tmp_path)["tools"][0]
    assert entry["status"] == "declared"
    assert "home is missing" in entry["status_reason"]


def test_dead_probe_keeps_mode9_declared():
    payload = tools.list_tools(REPO, probe_base="http://127.0.0.1:1")
    entry = _by_mode(payload)[9]
    assert entry["status"] == "declared"
    assert "did not answer" in entry["status_reason"]
