"""Semantic runtime-state export contract for uCode 2.

A LENS extractor's ``capture_all()`` dict is wrapped into a uvox/2 manifest by
``runtimes/basic/bridge/lens.export_semantic_state_uvox2``. This test pins that
the emitted document satisfies the required envelope of
``uCode2/schemas/uvox-2.schema.json`` and that the captured key/value pairs are
carried in a ``semantic-state`` behaviour reference for uCode 2 to import.
"""

from __future__ import annotations

import json
from pathlib import Path

from runtimes.basic.bridge.lens import export_semantic_state_uvox2, validate_uvox_v2

REPO_ROOT = Path(__file__).resolve().parents[1]
UVOX_SCHEMA = REPO_ROOT / "uCode2" / "schemas" / "uvox-2.schema.json"


def test_capture_all_exports_as_a_valid_uvox2_manifest() -> None:
    state = {
        "ship_status": "docked",
        "score_low": 0x2A,
        "score_high": 0x01,
        "lives": 3,
        "inventory": {"food": 10, "textiles": 4},
    }
    exported = export_semantic_state_uvox2(
        state,
        lens_id="repton",
        source_version="1.0",
        exported_by="repton_lens",
        export_id="00000000-0000-0000-0000-000000000000",
        created_at="2026-12-09T00:00:00+00:00",
    )

    result = validate_uvox_v2(exported)
    assert result["valid"] is True, result["errors"]

    # The emitted document satisfies the schema's required envelope exactly.
    schema = json.loads(UVOX_SCHEMA.read_text(encoding="utf-8"))
    for key in schema["required"]:
        assert key in exported, f"missing required uvox/2 key: {key}"
    assert exported["format"] == schema["properties"]["format"]["const"]


def test_semantic_state_is_carried_for_uvox2_import() -> None:
    state = {"level_state": 7, "map_data": [1, 2, 3]}
    exported = export_semantic_state_uvox2(
        state,
        lens_id="repton",
        source_version="1.0",
        exported_by="repton_lens",
    )

    refs = exported["behaviorRefs"]
    assert len(refs) == 1
    assert refs[0]["type"] == "semantic-state"
    assert refs[0]["params"] == state


def test_uvox2_validator_rejects_a_missing_envelope() -> None:
    result = validate_uvox_v2({"format": "uvox/2"})
    assert result["valid"] is False
    assert any("exportId" in error for error in result["errors"])
    assert any("geography" in error for error in result["errors"])


def test_uvox2_validator_rejects_a_wrong_format() -> None:
    result = validate_uvox_v2({"format": "uvox/1.0"})
    assert result["valid"] is False
    assert any("format" in error for error in result["errors"])
