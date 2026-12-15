"""CLI contract tests for ``scripts/check_connectors.py`` (Sprint 10 closeout).

Pins the ``--all`` scope documented in ``docs/CONNECTOR_AUTHORING.md``:
every committed connector under ``programs/`` plus the valid fixtures
under ``tests/fixtures/connectors/`` — with the intentionally malformed
fixtures excluded from ``--all`` but still failing when passed explicitly.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPT = REPO_ROOT / "scripts" / "check_connectors.py"
FIXTURES = REPO_ROOT / "tests" / "fixtures" / "connectors"

# 17 committed program manifests + 5 valid fixtures (golden skin/lens,
# named-palette skin, gridsmith skin/lens); malformed.* stay excluded.
EXPECTED_ALL_COUNT = 22


def _run(*args: str) -> tuple[int, str]:
    completed = subprocess.run(
        [sys.executable, str(SCRIPT), *args],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    return completed.returncode, completed.stdout + completed.stderr


def test_all_covers_programs_and_valid_fixtures() -> None:
    code, out = _run("--all")
    assert code == 0, out
    assert f"checked {EXPECTED_ALL_COUNT} manifest(s): OK" in out
    assert "malformed" not in out


def test_default_no_args_matches_all_scope() -> None:
    code, out = _run()
    assert code == 0, out
    assert f"checked {EXPECTED_ALL_COUNT} manifest(s): OK" in out


def test_malformed_fixtures_still_fail_explicitly() -> None:
    code, out = _run(
        str(FIXTURES / "malformed.skin.yaml"),
        str(FIXTURES / "malformed.lens.yaml"),
    )
    assert code == 1, out
    assert "checked 2 manifest(s): FAILED" in out


def test_valid_fixtures_pass_explicitly() -> None:
    code, out = _run(
        str(FIXTURES / "golden.skin.yaml"),
        str(FIXTURES / "golden.lens.yaml"),
        str(FIXTURES / "gridsmith" / "gfx_sprites_ship.skin.yaml"),
        str(FIXTURES / "gridsmith" / "repton.lens.yaml"),
    )
    assert code == 0, out
    assert "checked 4 manifest(s): OK" in out
