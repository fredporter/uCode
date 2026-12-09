"""Round-trip proof: GridSmith SDK envelopes validate through the Python connector.

The fixtures under ``tests/fixtures/connectors/gridsmith/`` are emitted by the
TypeScript GridSmith tools (``SKIN-Weaver`` / ``LENS-Craft``), regenerated with
``node scripts/emit-connector-envelopes.js``. This test proves the cross-language
contract: an envelope written by the TS SDK validates unchanged through
``ucode_runtime.connector`` and declares the semantic-state output that targets
``uvox/2``.
"""

from __future__ import annotations

from pathlib import Path

from ucode_runtime.connector import (
    load_manifest,
    validate_lens_file,
    validate_skin_file,
)

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "connectors" / "gridsmith"


def test_gridsmith_emitted_skin_validates() -> None:
    result = validate_skin_file(FIXTURES / "gfx_sprites_ship.skin.yaml")
    assert result.valid is True, result.to_dict()
    assert result.errors() == []
    assert result.warnings() == []


def test_gridsmith_emitted_lens_validates_and_targets_uvox2() -> None:
    lens_path = FIXTURES / "repton.lens.yaml"
    result = validate_lens_file(lens_path)
    assert result.valid is True, result.to_dict()
    assert result.errors() == []

    manifest = load_manifest(lens_path)
    assert manifest["output"]["kind"] == "semantic-state"
    assert manifest["output"]["target"] == "uvox/2"
    assert manifest["output"]["fields"], "a semantic-state LENS must declare its fields"
