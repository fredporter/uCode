"""Schema ↔ validator mirror tests for the canonical connector contract.

The declarative JSON Schema sources (``schemas/skin/ucode-skin-1.schema.json``
and ``schemas/lens/ucode-lens-1.schema.json``) and the hand-written runtime
validator in ``ucode_runtime/connector.py`` are two statements of one
contract. Nothing in the runtime evaluates JSON Schema (there is no
``jsonschema`` dependency in the product environment), so this drift risk is
real: editing one side without the other would silently split the contract.

These tests pin the mirror mechanically — required keys, the format
constants, the coverage enum, the permissions vocabulary, and the pattern
shapes — by reading both files, so a schema edit that forgets the validator
(or the reverse) fails here instead of in production.
"""

from __future__ import annotations

import json
from pathlib import Path

from ucode_runtime.connector import (
    DEFAULT_CONNECTOR_PERMISSIONS,
    EXTRACTOR_KINDS,
    FILESYSTEM_MODES,
    LENS_COVERAGE_LEVELS,
    PERMISSION_POLICY_CEILING,
    _HEX_COLOR,
    _SHA256,
    normalize_permissions,
    validate_lens,
    validate_skin,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
SCHEMAS = REPO_ROOT / "schemas"


def _load(*parts: str) -> dict:
    return json.loads((SCHEMAS.joinpath(*parts)).read_text(encoding="utf-8"))


def _valid_skin() -> dict:
    return {
        "format": "ucode-skin/1",
        "id": "mirror",
        "name": "Mirror SKIN",
        "version": "1.0",
        "palette": {"0": "#000000"},
    }


def _valid_lens() -> dict:
    return {
        "format": "ucode-lens/1",
        "id": "mirror",
        "name": "Mirror LENS",
        "version": "1.0",
        "coverage": "state-observed",
        "extractor": {"module": "mirror_lens"},
    }


def test_skin_required_keys_and_format_match_validator() -> None:
    schema = _load("skin", "ucode-skin-1.schema.json")
    assert set(schema["required"]) == {"format", "id", "name", "version", "palette"}
    assert schema["properties"]["format"]["const"] == "ucode-skin/1"

    # Every required key the schema names is enforced by the validator.
    for key in schema["required"]:
        if key == "format":
            continue  # pinned by the const above and the format check below
        manifest = _valid_skin()
        del manifest[key]
        result = validate_skin(manifest)
        assert result.valid is False, f"schema requires /{key} but the validator accepts its absence"
        assert f"/{key}" in {d.path for d in result.errors()}

    wrong_format = {**_valid_skin(), "format": "ucode-skin/2"}
    assert validate_skin(wrong_format).valid is False


def test_lens_required_keys_and_format_match_validator() -> None:
    schema = _load("lens", "ucode-lens-1.schema.json")
    assert set(schema["required"]) == {"format", "id", "name", "version", "coverage", "extractor"}
    assert schema["properties"]["format"]["const"] == "ucode-lens/1"

    for key in schema["required"]:
        if key == "format":
            continue
        manifest = _valid_lens()
        del manifest[key]
        result = validate_lens(manifest)
        assert result.valid is False, f"schema requires /{key} but the validator accepts its absence"
        assert f"/{key}" in {d.path for d in result.errors()}

    wrong_format = {**_valid_lens(), "format": "ucode-lens/2"}
    assert validate_lens(wrong_format).valid is False


def test_coverage_enum_matches_validator() -> None:
    schema = _load("lens", "ucode-lens-1.schema.json")
    assert schema["properties"]["coverage"]["enum"] == list(LENS_COVERAGE_LEVELS)
    for level in LENS_COVERAGE_LEVELS:
        assert validate_lens({**_valid_lens(), "coverage": level}).valid is True
    assert validate_lens({**_valid_lens(), "coverage": "mind-read"}).valid is False


def test_permissions_vocabulary_matches_both_schemas() -> None:
    for name in ("skin/ucode-skin-1.schema.json", "lens/ucode-lens-1.schema.json"):
        perms = _load(*name.split("/"))["definitions"]["connectorPermissions"]["properties"]
        assert set(perms) == {"filesystem", "network", "max_memory_mb", "timeout_sec"}
        assert perms["filesystem"]["enum"] == list(FILESYSTEM_MODES)
        assert perms["network"]["type"] == "boolean"
        assert perms["max_memory_mb"]["type"] == "integer"
        assert perms["max_memory_mb"]["minimum"] == 0
        assert perms["timeout_sec"]["minimum"] == 0

    # The runtime vocabulary is the same four keys, no more, no less.
    assert set(normalize_permissions({})) == {"filesystem", "network", "max_memory_mb", "timeout_sec"}
    assert set(DEFAULT_CONNECTOR_PERMISSIONS) == set(PERMISSION_POLICY_CEILING)


def test_pattern_shapes_match_validator_regexes() -> None:
    skin = _load("skin", "ucode-skin-1.schema.json")
    colour = skin["definitions"]["palette"]["additionalProperties"]["pattern"]
    assert colour == _HEX_COLOR.pattern

    lens = _load("lens", "ucode-lens-1.schema.json")
    sha = lens["definitions"]["fingerprints"]["properties"]["sha256"]["pattern"]
    assert sha == _SHA256.pattern


def test_palette_keys_and_ranges_match_validator() -> None:
    skin = _load("skin", "ucode-skin-1.schema.json")
    mappings = skin["definitions"]["characterMapping"]
    assert mappings["required"] == ["source", "target_char", "target_fg", "target_bg"]
    for key in ("target_fg", "target_bg"):
        prop = mappings["properties"][key]
        assert prop["type"] == "integer"
        assert (prop["minimum"], prop["maximum"]) == (0, 7)

    glyphs = skin["properties"]["teletext_glyphs"]["additionalProperties"]
    assert (glyphs["minimum"], glyphs["maximum"]) == (0, 255)
    # Out-of-range values the schema refuses are refused by the validator too.
    bad = {**_valid_skin(), "teletext_glyphs": {"wall": 256}}
    assert validate_skin(bad).valid is False


def test_skin_string_valued_maps_match_validator() -> None:
    """``glyphs``/``sounds`` are string-valued maps on both sides; ``sprites`` is legacy-untyped."""
    skin = _load("skin", "ucode-skin-1.schema.json")
    for key in ("glyphs", "sounds"):
        assert skin["properties"][key]["additionalProperties"] == {"type": "string"}
        assert validate_skin({**_valid_skin(), key: {"name": "value"}}).valid is True
        result = validate_skin({**_valid_skin(), key: {"name": 7}})
        assert result.valid is False
        assert f"/{key}/name" in {d.path for d in result.errors()}

    assert skin["properties"]["sprites"]["additionalProperties"] is True
    assert validate_skin({**_valid_skin(), "sprites": {"ship": {"frames": 4}}}).valid is True


def test_skin_edition_label_matches_validator() -> None:
    """SKIN declares the same optional top-level ``edition`` label the LENS schema does."""
    skin = _load("skin", "ucode-skin-1.schema.json")
    assert skin["properties"]["edition"] == {"type": "string"}

    labelled = {
        **_valid_skin(),
        "edition": "mirror-1.0",
        "compatible_editions": [{"edition": "mirror-1.0", "version": "1.0"}],
    }
    assert validate_skin(labelled).valid is True

    # A label outside the declared candidates is refused on both shapes.
    contradicting = {**labelled, "edition": "elsewhere-1.0"}
    result = validate_skin(contradicting)
    assert result.valid is False
    assert "/edition" in {d.path for d in result.errors()}

    assert validate_skin({**_valid_skin(), "edition": 7}).valid is False


def test_extractor_kind_enum_matches_validator() -> None:
    lens = _load("lens", "ucode-lens-1.schema.json")
    extractor = lens["definitions"]["extractor"]
    assert extractor["properties"]["kind"]["enum"] == list(EXTRACTOR_KINDS)
    for kind in EXTRACTOR_KINDS:
        manifest = {**_valid_lens(), "extractor": {"module": "mirror_lens", "kind": kind}}
        assert validate_lens(manifest).valid is True
    bad = {**_valid_lens(), "extractor": {"module": "mirror_lens", "kind": "x-ray"}}
    result = validate_lens(bad)
    assert result.valid is False
    assert "/extractor/kind" in {d.path for d in result.errors()}


def test_extractor_class_and_source_non_empty() -> None:
    lens = _load("lens", "ucode-lens-1.schema.json")
    extractor = lens["definitions"]["extractor"]
    for key in ("class", "source"):
        assert extractor["properties"][key]["minLength"] == 1
        bad = {**_valid_lens(), "extractor": {"module": "mirror_lens", key: ""}}
        result = validate_lens(bad)
        assert result.valid is False
        assert f"/extractor/{key}" in {d.path for d in result.errors()}


def test_output_target_matches_validator() -> None:
    lens = _load("lens", "ucode-lens-1.schema.json")
    output = lens["definitions"]["output"]
    assert output["required"] == ["kind"]
    assert output["properties"]["kind"]["const"] == "semantic-state"
    assert output["properties"]["target"] == {"type": "string"}

    good = {**_valid_lens(), "output": {"kind": "semantic-state", "target": "uvox/2"}}
    assert validate_lens(good).valid is True
    bad = {**_valid_lens(), "output": {"kind": "semantic-state", "target": 2}}
    result = validate_lens(bad)
    assert result.valid is False
    assert "/output/target" in {d.path for d in result.errors()}
