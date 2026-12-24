"""Prove the documentation drift guard is live and that the repo is clean.

The positive test asserts the checked-out tree passes all nine rules. The
negative tests inject synthetic violations into `tmp_path` and assert the guard
reports them, so a neutered rule cannot pass vacuously.
"""
from __future__ import annotations

import importlib.util
import pathlib

REPO = pathlib.Path(__file__).resolve().parents[1]


def _load_guard():
    spec = importlib.util.spec_from_file_location(
        "check_docs_drift", REPO / "scripts" / "check_docs_drift.py"
    )
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


guard = _load_guard()


def test_repo_is_drift_free():
    assert guard.run_checks(REPO / "docs", REPO) == []


def test_index_links_catches_dangling(tmp_path):
    (tmp_path / "README.md").write_text("[gone](gone.md)\n", encoding="utf-8")
    problems = guard.check_index_links(tmp_path)
    assert problems, "a dangling index link must be reported"
    assert any("gone.md" in problem for problem in problems)


def test_generation_tokens_catches_leak(tmp_path):
    (tmp_path / "README.md").write_text("# index\n", encoding="utf-8")
    (tmp_path / "LEAK.md").write_text("sprites are a uCode2 profile\n", encoding="utf-8")
    problems = guard.check_generation_tokens(tmp_path)
    assert problems, "a uCode 2 token outside the allowlist must be reported"
    assert any("LEAK.md" in problem for problem in problems)


def test_home_paths_catches_absolute(tmp_path):
    (tmp_path / "README.md").write_text("# index\n", encoding="utf-8")
    (tmp_path / "ACTIVE.md").write_text(
        "rooted at /Users/fredbook/Vault\n", encoding="utf-8"
    )
    problems = guard.check_home_paths(tmp_path)
    assert problems, "an absolute home path in an active doc must be reported"
    assert any("ACTIVE.md" in problem for problem in problems)


def test_historical_classification_covers_sprint0_closeout_additions():
    # Subtask 1 of the Sprint 0 closeout bannered these pre-lattice docs;
    # the guard must keep treating them as historical.
    for rel in (
        "spatial/UDOS_SPATIAL_ALGEBRA_LOCKED_v1.2.md",
        "spatial/UDOS_UCELL_VOXEL_MAPPING_v1.md",
        "gridcore/12_v2_render_theme_and_gui_pipeline.md",
        "gridcore/TERMINAL_BACKEND_UNIFICATION_PLAN.md",
    ):
        assert guard.is_historical(rel), f"{rel} must stay classified historical"
    assert not guard.is_historical("UCODE_ARCHITECTURE.md")


def test_active_links_catches_dangling_and_skips_fences(tmp_path):
    (tmp_path / "ACTIVE.md").write_text(
        "[gone](gone.md) and [ok](ACTIVE.md)\n"
        "```markdown\n[example](link)\n```\n",
        encoding="utf-8",
    )
    problems = guard.check_active_links(tmp_path)
    assert any("gone.md" in problem for problem in problems)
    assert not any("link)" in problem or problem.endswith(" link")
                   for problem in problems), "fenced examples are not links"


def test_mirror_parity_catches_divergence_and_missing(tmp_path):
    left = tmp_path / "docs" / "basic"
    right = tmp_path / "runtimes" / "basic" / "docs"
    left.mkdir(parents=True)
    right.mkdir(parents=True)
    # Same target spelled from different depths: parity holds.
    (left / "README.md").write_text(
        "[examples](../../runtimes/basic/examples/)\n", encoding="utf-8")
    (right / "README.md").write_text(
        "[examples](../examples/)\n", encoding="utf-8")
    assert guard.check_mirror_parity(tmp_path) == []
    # Editing one copy only: divergence reported.
    (right / "README.md").write_text(
        "[examples](../examples/) plus drift\n", encoding="utf-8")
    problems = guard.check_mirror_parity(tmp_path)
    assert any("diverged" in problem for problem in problems)
    # A page added to one tree only: missing counterpart reported.
    (right / "README.md").write_text(
        "[examples](../examples/)\n", encoding="utf-8")
    (left / "NEW_PAGE.md").write_text("# new\n", encoding="utf-8")
    problems = guard.check_mirror_parity(tmp_path)
    assert any("NEW_PAGE.md" in problem and "no counterpart" in problem
               for problem in problems)


def test_mirror_files_catches_lesson_divergence_and_missing(tmp_path):
    left = tmp_path / "docs" / "tutorials"
    right = tmp_path / "runtimes" / "basic" / "lessons"
    left.mkdir(parents=True)
    right.mkdir(parents=True)
    for name in ("README.md", "lesson_01.md", "lesson_02.md"):
        (left / name).write_text("# same\n", encoding="utf-8")
        (right / name).write_text("# same\n", encoding="utf-8")
    # Extra tutorials with no runtime counterpart are not mirrors.
    (left / "lesson_03.md").write_text("# docs only\n", encoding="utf-8")
    assert guard.check_mirror_parity(tmp_path) == []
    (right / "lesson_01.md").write_text("# drifted\n", encoding="utf-8")
    problems = guard.check_mirror_parity(tmp_path)
    assert any("lesson_01.md" in problem and "diverged" in problem
               for problem in problems)
    (right / "lesson_01.md").write_text("# same\n", encoding="utf-8")
    (right / "lesson_02.md").unlink()
    problems = guard.check_mirror_parity(tmp_path)
    assert any("lesson_02.md" in problem and "no counterpart" in problem
               for problem in problems)


def test_mode_manifests_catches_missing_path_and_double_default(tmp_path):
    import json as _json
    (tmp_path / "library" / "devices").mkdir(parents=True)
    (tmp_path / "library" / "devices" / "mode1-terminal.md").write_text(
        "48x27 live, 80x24 legacy\n", encoding="utf-8")
    (tmp_path / "home").mkdir()
    base = {
        "schema": "ucode.mode/1", "id": "mode1", "mode": 1,
        "name": "Mode 1", "kind": "mode", "version": "0.1.0",
        "description": "terminal",
        "geometry": [{"register": "live", "columns": 48, "rows": 27,
                      "default": True}],
        "homes": ["home"], "device": "library/devices/mode1-terminal.md",
        "skills": [], "optional": False,
    }
    for rel in guard.MODE_MANIFESTS:
        target = tmp_path / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(_json.dumps(base), encoding="utf-8")
    problems = guard.check_mode_manifests(tmp_path)
    assert any("also in" in p for p in problems), "duplicate id/mode must fail"
    # A manifest naming a missing path must fail (MODE_MANIFESTS queue 2).
    broken = dict(base, id="mode7", mode=7, homes=["no/such/home"],
                  geometry=[{"register": "a", "columns": 48, "rows": 27,
                             "default": True},
                            {"register": "b", "columns": 80, "rows": 24,
                             "default": True}])
    (tmp_path / guard.MODE_MANIFESTS[1]).write_text(
        _json.dumps(broken), encoding="utf-8")
    problems = guard.check_mode_manifests(tmp_path)
    assert any("missing path no/such/home" in p for p in problems)
    assert any("2 default registers" in p for p in problems)
