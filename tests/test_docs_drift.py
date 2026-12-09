"""Prove the documentation drift guard is live and that the repo is clean.

The positive test asserts the checked-out tree passes all six rules. The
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
    assert guard.run_checks(REPO / "docs") == []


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
