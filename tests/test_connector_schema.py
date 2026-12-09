"""Tests for the canonical SKIN/LENS connector contract.

Exercises ``ucode_runtime/connector.py`` against the golden and malformed
fixtures in ``tests/fixtures/connectors``. The validator is hand-written
(there is no ``jsonschema`` dependency in the product environment), so these
tests pin the structured diagnostics as well as the pass/fail verdicts.
"""

from __future__ import annotations

from pathlib import Path

from ucode_runtime.connector import (
    match_edition,
    validate_lens,
    validate_lens_file,
    validate_skin,
    validate_skin_file,
)

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "connectors"

GOLDEN_SHA = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"


def test_golden_skin_validates() -> None:
    result = validate_skin_file(FIXTURES / "golden.skin.yaml")
    assert result.valid is True
    assert result.errors() == []
    assert result.warnings() == []


def test_golden_lens_validates() -> None:
    result = validate_lens_file(FIXTURES / "golden.lens.yaml")
    assert result.valid is True
    assert result.errors() == []
    assert result.warnings() == []


def test_malformed_skin_reports_actionable_diagnostics() -> None:
    result = validate_skin_file(FIXTURES / "malformed.skin.yaml")
    assert result.valid is False
    paths = {d.path for d in result.errors()}
    assert "/id" in paths, "missing id should be reported"
    assert "/palette/0" in paths, "invalid hex colour should be reported"
    messages = " ".join(d.message for d in result.errors())
    assert "non-empty string" in messages
    assert "#RRGGBB" in messages


def test_malformed_lens_reports_coverage_and_extractor() -> None:
    result = validate_lens_file(FIXTURES / "malformed.lens.yaml")
    assert result.valid is False
    paths = {d.path for d in result.errors()}
    assert "/coverage" in paths, "invalid coverage enum should be reported"
    assert "/extractor/module" in paths, "missing extractor module should be reported"
    messages = " ".join(d.message for d in result.errors())
    assert "state-observed" in messages, "the error should name the allowed coverage levels"


def test_named_palette_validates_with_a_migration_warning() -> None:
    result = validate_skin_file(FIXTURES / "named-palette.skin.yaml")
    assert result.valid is True, "legacy named palettes must still validate"
    assert result.errors() == []
    assert any("named palettes are the legacy" in w.message for w in result.warnings())


def test_non_mapping_input_is_rejected() -> None:
    assert validate_skin([]).valid is False
    assert validate_lens(None).valid is False


def test_match_edition_accepts_version_only_when_undeclared() -> None:
    result = match_edition({"id": "x"}, "some-edition", version="1.0")
    assert result.matched is True
    assert result.fingerprint_verified is False
    assert any("no compatible_editions" in d.message for d in result.diagnostics)


def test_match_edition_verifies_a_fingerprint() -> None:
    connector = {
        "compatible_editions": [
            {"edition": "repton-1.0", "version": "1.0", "fingerprints": {"sha256": GOLDEN_SHA}}
        ]
    }
    good = match_edition(connector, "repton-1.0", version="1.0", sha256=GOLDEN_SHA)
    assert good.matched is True
    assert good.fingerprint_verified is True

    bad = match_edition(connector, "repton-1.0", version="1.0", sha256="f" * 64)
    assert bad.matched is False
    assert any("fingerprint mismatch" in d.message for d in bad.diagnostics)


def test_match_edition_rejects_an_unlisted_edition() -> None:
    connector = {"compatible_editions": [{"edition": "repton-1.0", "version": "1.0"}]}
    result = match_edition(connector, "elite-1.0", version="9.9")
    assert result.matched is False
    assert any("no compatible edition matches" in d.message for d in result.diagnostics)
