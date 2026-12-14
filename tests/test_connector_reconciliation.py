"""Reconcile every committed SKIN/LENS connector against the canonical contract.

After Sprint 10 every ``*.skin.yaml`` and ``*.lens.yaml`` in the repository
must validate against ``ucode_runtime/connector.py``. This guards against a
connector drifting back into one of the pre-canonical shapes.
"""

from __future__ import annotations

from pathlib import Path

from ucode_runtime.connector import (
    check_permissions_policy,
    discover_lens_files,
    discover_skin_files,
    load_manifest,
    validate_lens_file,
    validate_skin_file,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
PROGRAMS = REPO_ROOT / "programs"


def test_every_skin_manifest_validates() -> None:
    files = discover_skin_files(PROGRAMS)
    assert len(files) == 9, f"expected the nine committed skin manifests, got {files}"
    for path in files:
        result = validate_skin_file(path)
        assert result.valid is True, f"{path.relative_to(REPO_ROOT)}: {result.to_dict()}"


def test_every_lens_manifest_validates() -> None:
    files = discover_lens_files(PROGRAMS)
    assert len(files) == 8, f"expected the eight program LENS sidecars, got {files}"
    for path in files:
        result = validate_lens_file(path)
        assert result.valid is True, f"{path.relative_to(REPO_ROOT)}: {result.to_dict()}"


def test_every_connector_permissions_within_policy() -> None:
    """Sprint 10: every committed connector's declared grant fits the ceiling.

    Validation alone would accept an oversized grant; the Library launch gate
    additionally runs ``check_permissions_policy``. This sweeps both manifest
    sets so a committed connector can never drift outside policy unnoticed.
    """
    for path in discover_skin_files(PROGRAMS) + discover_lens_files(PROGRAMS):
        manifest = load_manifest(path)
        violations = check_permissions_policy(manifest.get("permissions"))
        assert violations == [], (
            f"{path.relative_to(REPO_ROOT)}: permissions exceed policy: "
            f"{[v.to_dict() for v in violations]}"
        )


def test_legacy_named_palettes_report_a_migration_warning() -> None:
    for name in ("retro_pixel.skin.yaml", "teletext_classic.skin.yaml"):
        result = validate_skin_file(PROGRAMS / "apple-panic" / "skin" / name)
        assert result.valid is True
        assert result.errors() == []
        assert any("named palettes are the legacy" in w.message for w in result.warnings())
