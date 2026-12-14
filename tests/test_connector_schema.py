"""Tests for the canonical SKIN/LENS connector contract.

Exercises ``ucode_runtime/connector.py`` against the golden and malformed
fixtures in ``tests/fixtures/connectors``. The validator is hand-written
(there is no ``jsonschema`` dependency in the product environment), so these
tests pin the structured diagnostics as well as the pass/fail verdicts.
"""

from __future__ import annotations

from pathlib import Path

from ucode_runtime.connector import (
    DEFAULT_CONNECTOR_PERMISSIONS,
    PERMISSION_POLICY_CEILING,
    check_permissions_policy,
    match_edition,
    normalize_permissions,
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


# --- Connector permission policy (Sprint 10 productisation) -----------------
#
# ``validate_*`` pins the *shape* of a permissions block; the policy check
# enforces the *ceiling* the Library will grant. A shape-valid manifest can
# still ask for more than policy allows — that combination must refuse launch.


def test_normalize_permissions_defaults_are_the_safe_grant() -> None:
    assert normalize_permissions(None) == DEFAULT_CONNECTOR_PERMISSIONS
    assert normalize_permissions({}) == DEFAULT_CONNECTOR_PERMISSIONS
    assert normalize_permissions("not-a-mapping") == DEFAULT_CONNECTOR_PERMISSIONS


def test_normalize_permissions_keeps_declared_fields_and_defaults_rest() -> None:
    effective = normalize_permissions({"network": True, "timeout_sec": 60})
    assert effective["network"] is True
    assert effective["timeout_sec"] == 60
    assert effective["filesystem"] == DEFAULT_CONNECTOR_PERMISSIONS["filesystem"]
    assert effective["max_memory_mb"] == DEFAULT_CONNECTOR_PERMISSIONS["max_memory_mb"]


def test_normalize_permissions_drops_malformed_fields_to_defaults() -> None:
    effective = normalize_permissions(
        {"filesystem": "everything", "network": "yes", "max_memory_mb": -1, "timeout_sec": "soon"}
    )
    assert effective == DEFAULT_CONNECTOR_PERMISSIONS


def test_policy_accepts_the_canonical_grant() -> None:
    assert check_permissions_policy(
        {"filesystem": "read_only", "network": False, "max_memory_mb": 64, "timeout_sec": 30.0}
    ) == []
    assert check_permissions_policy(None) == []
    # Exactly at the ceiling is inside policy.
    assert check_permissions_policy(dict(PERMISSION_POLICY_CEILING)) == []


def test_policy_refuses_an_oversized_memory_grant() -> None:
    violations = check_permissions_policy({"max_memory_mb": PERMISSION_POLICY_CEILING["max_memory_mb"] + 1})
    assert [d.path for d in violations] == ["/permissions/max_memory_mb"]
    assert "exceeds the connector policy ceiling" in violations[0].message


def test_policy_reports_every_oversized_field() -> None:
    violations = check_permissions_policy({"max_memory_mb": 10_000, "timeout_sec": 86_400})
    assert {d.path for d in violations} == {"/permissions/max_memory_mb", "/permissions/timeout_sec"}


def test_top_level_edition_must_be_a_declared_candidate() -> None:
    """Version-matching consistency: the ``edition`` label must agree.

    ``compatible_editions`` is authoritative; a top-level ``edition`` naming
    something outside it contradicts the launch gate's own matching, so it is
    a validation error at ``/edition``. Absent either field stays valid.
    """
    base = {
        "format": "ucode-lens/1",
        "id": "demo",
        "name": "Demo",
        "version": "1.0",
        "coverage": "state-observed",
        "extractor": {"module": "demo_lens"},
        "compatible_editions": [{"edition": "demo-1.0", "version": "1.0"}],
    }
    agreeing = {**base, "edition": "demo-1.0"}
    assert validate_lens(agreeing).valid is True

    disagreeing = {**base, "edition": "other-2.0"}
    result = validate_lens(disagreeing)
    assert result.valid is False
    assert "/edition" in {d.path for d in result.errors()}
    assert any("not among compatible_editions" in d.message for d in result.errors())

    unlabelled = dict(base)
    assert validate_lens(unlabelled).valid is True


def test_shape_validation_still_accepts_what_policy_refuses() -> None:
    # The deliberate split: a huge-but-well-formed grant is a *valid* manifest
    # right up until the policy ceiling refuses to honour it.
    manifest = {
        "format": "ucode-skin/1",
        "id": "greedy",
        "name": "Greedy SKIN",
        "version": "1.0",
        "palette": {"0": "#000000"},
        "permissions": {"filesystem": "scoped_write", "network": True, "max_memory_mb": 4096, "timeout_sec": 30.0},
    }
    assert validate_skin(manifest).valid is True
    violations = check_permissions_policy(manifest["permissions"])
    assert [d.path for d in violations] == ["/permissions/max_memory_mb"]
