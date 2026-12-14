"""Sprint 8 contract tests for the enhanced legacy vertical slice.

The fixture (``tile-fixture``) is the first title that launches through a
*pinned emulator capsule adapter* rather than the BBC Console. These tests
hold the whole slice together:

* the catalogue verifies and launches the title with the engine pin intact;
* the media and LENS connector are version-fingerprinted (SHA-256) and the
  launch predicate refuses a tampered media image or a stale engine pin;
* original / corrected / enhanced SKINs validate, render deterministically
  and reversibly, and the original presentation is always recoverable;
* save/restore, controls (keyboard-equivalent commands), state inspection,
  learning mode and deterministic replay are demonstrated end to end.
"""

from __future__ import annotations

import copy
import hashlib
import importlib.util
import json
from pathlib import Path

import pytest
import yaml

import ucode_runtime.software_library as software_library
from ucode_runtime.connector import validate_lens_file, validate_skin_file
from ucode_runtime.software_library import (
    catalogue_title,
    launch_plan,
    probe_capsule,
    title_detail,
    verify_capsule,
)
from ucode_runtime.tile_emulator import (
    TileEmulatorCapsule,
    emulator_fingerprint,
    replay_media,
    snapshot_sha256,
)

REPO_ROOT = software_library.REPO_ROOT
PROGRAM_DIR = REPO_ROOT / "programs/tile-fixture"
MEDIA_PATH = PROGRAM_DIR / "src/level1.tiles"
TITLE_ID = "tile-fixture"

SOLVE = [
    "down", "down", "right", "right", "right", "up", "up",
    "right", "right", "right", "down", "down", "right",
]


def _load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _evidence() -> dict:
    return json.loads(
        (PROGRAM_DIR / "evidence/compatibility.json").read_text(encoding="utf-8")
    )


def _capsule() -> dict:
    return yaml.safe_load((PROGRAM_DIR / "capsule.yaml").read_text(encoding="utf-8"))


def _lens_module():
    return _load_module("tile_fixture_lens", PROGRAM_DIR / "lens/tile_fixture_lens.py")


def _render_module():
    return _load_module("tile_fixture_render", PROGRAM_DIR / "skin/render.py")


# --- catalogue / launch predicate -------------------------------------------


def test_capsule_verifies_and_launches_through_the_pinned_adapter() -> None:
    verification = verify_capsule(TITLE_ID)
    assert verification["verified"] is True
    assert verification["reason"] is None
    assert verification["evidenceRecord"]["titleId"] == TITLE_ID

    plan = launch_plan(TITLE_ID)
    assert plan["launchable"] is True
    assert plan["runtime"] == "pinned-tile-emulator"
    assert plan["adapter"] == "ucode_runtime/tile_emulator.py"
    assert plan["entry"].endswith("programs/tile-fixture/src/level1.tiles")

    probe = probe_capsule(TITLE_ID)
    assert probe["runtime"] == "pinned-tile-emulator"
    assert probe["launchable"] is True
    assert probe["entry"] is True


def test_engine_pin_matches_the_adapter_source() -> None:
    capsule = _capsule()
    assert capsule["runtime"]["engineSha256"] == emulator_fingerprint()
    assert capsule["runtime"]["source"] == "ucode_runtime/tile_emulator.py"
    assert capsule["media"]["sha256"] == hashlib.sha256(
        MEDIA_PATH.read_bytes()
    ).hexdigest()


def test_stale_engine_pin_blocks_launch(tmp_path, monkeypatch) -> None:
    """An edited adapter (stale pin) must refuse the launch plan."""
    capsule = copy.deepcopy(_capsule())
    capsule["runtime"]["engineSha256"] = "0" * 64
    programs = tmp_path / "programs/tile-fixture"
    programs.mkdir(parents=True)
    (programs / "capsule.yaml").write_text(
        yaml.safe_dump(capsule), encoding="utf-8"
    )
    (programs / "level1.tiles").write_bytes(MEDIA_PATH.read_bytes())
    library = tmp_path / "library"
    library.mkdir()
    entry_hash = hashlib.sha256(MEDIA_PATH.read_bytes()).hexdigest()
    (tmp_path / "evidence.json").write_text(
        json.dumps({"entrySha256": entry_hash}), encoding="utf-8"
    )
    (library / "catalogue.json").write_text(
        json.dumps(
            {
                "format": "ucode-library/1",
                "titles": [
                    {
                        "id": TITLE_ID,
                        "status": "enhanced",
                        "runtime": "pinned-tile-emulator",
                        "entry": "programs/tile-fixture/level1.tiles",
                        "evidence": "evidence.json",
                        "mediaPolicy": "catalogue-owned",
                        "capsule": "programs/tile-fixture/capsule.yaml",
                        "lens": {},
                        "skins": [],
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(software_library, "REPO_ROOT", tmp_path)
    monkeypatch.setattr(software_library, "CATALOGUE_PATH", library / "catalogue.json")
    plan = launch_plan(TITLE_ID)
    assert plan["launchable"] is False
    assert plan["reason"] == (
        "Emulator engine checksum does not match the capsule record"
    )


def test_media_fingerprint_matches_evidence() -> None:
    evidence = _evidence()
    assert evidence["media"]["sha256"] == hashlib.sha256(
        MEDIA_PATH.read_bytes()
    ).hexdigest()
    assert evidence["entrySha256"] == evidence["media"]["sha256"]


# --- LENS ---------------------------------------------------------------------


def test_lens_connector_validates_with_media_fingerprint() -> None:
    result = validate_lens_file(PROGRAM_DIR / "lens/tile_fixture.lens.yaml")
    assert result.valid, [d.to_dict() for d in result.errors()]

    manifest = yaml.safe_load(
        (PROGRAM_DIR / "lens/tile_fixture.lens.yaml").read_text(encoding="utf-8")
    )
    assert manifest["coverage"] == "world-extracted"
    assert manifest["extractor"]["kind"] == "emulator-memory-map"
    fingerprint = manifest["compatible_editions"][0]["fingerprints"]["sha256"]
    assert fingerprint == _evidence()["media"]["sha256"]
    assert fingerprint == hashlib.sha256(MEDIA_PATH.read_bytes()).hexdigest()

    detail = catalogue_title(TITLE_ID)
    assert detail["lens"]["coverage"] == "world-extracted"
    assert detail["launchable"] is True


def test_extractor_fields_match_the_connector_declaration() -> None:
    module = _lens_module()
    manifest = yaml.safe_load(
        (PROGRAM_DIR / "lens/tile_fixture.lens.yaml").read_text(encoding="utf-8")
    )
    assert list(module.CAPTURE_KEYS) == manifest["output"]["fields"]
    assert _evidence()["lens"]["variables"] == list(module.CAPTURE_KEYS)


def test_extractor_reads_world_state_from_the_capsule() -> None:
    module = _lens_module()
    capsule = TileEmulatorCapsule(MEDIA_PATH.read_bytes())
    state = module.TileFixtureLensExtractor(capsule).capture_all()
    assert state["grid_width"] == 10 and state["grid_height"] == 6
    assert state["player_x"] == 1 and state["player_y"] == 1
    assert state["diamonds_total"] == 3
    assert state["diamonds_remaining"] == 3
    assert state["exit_reachable"] is True
    assert state["mode"] == "playing"
    assert module.TileFixtureLensExtractor.validate(state) == []


# --- SKINs --------------------------------------------------------------------


@pytest.mark.parametrize("skin_id", ["original", "corrected", "enhanced"])
def test_every_skin_validates_and_fingerprints_the_media(skin_id: str) -> None:
    path = PROGRAM_DIR / f"skin/{skin_id}.skin.yaml"
    result = validate_skin_file(path)
    assert result.valid, [d.to_dict() for d in result.errors()]
    manifest = yaml.safe_load(path.read_text(encoding="utf-8"))
    assert manifest["format"] == "ucode-skin/1"
    assert manifest["id"] == skin_id
    fingerprint = manifest["compatible_editions"][0]["fingerprints"]["sha256"]
    assert fingerprint == _evidence()["media"]["sha256"]


def test_catalogue_lists_all_three_skins_with_corrected_default() -> None:
    title = catalogue_title(TITLE_ID)
    assert [skin["id"] for skin in title["skins"]] == [
        "original",
        "corrected",
        "enhanced",
    ]
    assert _capsule()["skin"]["default"] == "corrected"
    assert _capsule()["skin"]["available"] == [
        "original", "corrected", "enhanced"
    ]

    detail = title_detail(TITLE_ID)
    assert detail["lens"]["valid"] is True
    assert detail["lens"]["editionMatch"]["matched"] is True
    assert detail["lens"]["originalAvailable"] is True
    for skin in detail["skins"]:
        assert skin["valid"] is True


def test_skins_render_deterministically_and_reversibly() -> None:
    render = _render_module()
    capsule = TileEmulatorCapsule(MEDIA_PATH.read_bytes())
    state = _lens_module().TileFixtureLensExtractor(capsule).capture_all()
    before = copy.deepcopy(state)

    original = render.render(state, "original")
    assert original == "\n".join(state["map_rows"])
    assert render.original_presentation(state) == original

    corrected = render.render(state, "corrected")
    assert corrected.count("##########") >= 2  # framed map, tiles unchanged
    assert "SCORE 0 MOVES 0 DIAMONDS 0/3 EXIT LOCKED" in corrected

    enhanced = render.render(state, "enhanced")
    assert "PATH: exit reachable from player" in enhanced
    assert "+----------+" in enhanced

    assert render.render(state, "enhanced") == enhanced
    assert state == before  # rendering never mutates the LENS state


def test_enhanced_skin_surfaces_learning_hints() -> None:
    render = _render_module()
    capsule = TileEmulatorCapsule(MEDIA_PATH.read_bytes())
    capsule.input("learn")
    panel = render.render_inspection(capsule.state_inspection(), "enhanced")
    assert "HINT: You are at (1, 1)" in panel
    assert "Collect 3 more" in panel
    original = render.original_presentation(capsule.state_inspection())
    assert "HINT" not in original


# --- lifecycle: controls, inspection, learning, save/restore, replay --------


def test_controls_move_dig_collect_and_lock_the_exit() -> None:
    capsule = TileEmulatorCapsule(MEDIA_PATH.read_bytes())
    capsule.start()
    events = capsule.input("right")  # dig earth at (2,1)
    assert [e["type"] for e in events] == ["dig", "move"]
    capsule.input("right")  # dig earth at (3,1)
    events = capsule.input("right")  # dig earth at (4,1)
    assert [e["type"] for e in events] == ["dig", "move"]
    events = capsule.input("right")  # collect diamond at (5,1)
    assert [e["type"] for e in events] == ["collect", "move"]
    assert capsule.state_inspection()["score"] == 13

    blocked = capsule.input("up")
    assert blocked[0]["type"] == "blocked" and blocked[0]["reason"] == "wall"


def test_state_inspection_and_learning_mode() -> None:
    capsule = TileEmulatorCapsule(MEDIA_PATH.read_bytes())
    capsule.start()
    assert capsule.state_inspection()["hints"] == []
    capsule.input("learn")
    inspection = capsule.state_inspection()
    assert inspection["learning"] is True
    assert inspection["hints"] == [
        "You are at (1, 1) with 0 points.",
        "Collect 3 more diamond(s) to unlock the exit.",
    ]
    capsule.input("learn")
    assert capsule.state_inspection()["moves"] == 0


def test_save_restore_and_replay_agree_with_evidence() -> None:
    media = MEDIA_PATH.read_bytes()
    capsule = TileEmulatorCapsule(media)
    capsule.start()
    for command in SOLVE[:6]:
        capsule.input(command)
    halfway = capsule.snapshot()
    for command in SOLVE[6:]:
        capsule.input(command)
    won = capsule.snapshot()

    restored = TileEmulatorCapsule(media)
    restored.restore(halfway)
    for command in SOLVE[6:]:
        restored.input(command)
    assert restored.snapshot() == won

    replayed = replay_media(media, SOLVE)
    assert replayed == won
    assert snapshot_sha256(won) == _evidence()["smoke"]["finalSnapshotSha256"]
    final_state = TileEmulatorCapsule(media)
    final_state.restore(won)
    extracted = _lens_module().TileFixtureLensExtractor(final_state).capture_all()
    canonical = json.dumps(
        extracted, sort_keys=True, separators=(",", ":"), ensure_ascii=False
    ).encode("utf-8")
    assert hashlib.sha256(canonical).hexdigest() == (
        _evidence()["smoke"]["finalExtractedStateSha256"]
    )
    assert extracted["mode"] == "won"
    assert extracted["score"] == 39


def test_evidence_records_every_sprint8_demonstration() -> None:
    evidence = _evidence()
    assert evidence["format"] == "ucode-compatibility-evidence/1"
    assert evidence["titleId"] == TITLE_ID
    assert evidence["edition"] == "1.0.0"
    assert evidence["emulatorSha256"] == emulator_fingerprint()
    assert evidence["licence"] == "CC0-1.0"
    assert evidence["redistribution"] == "catalogue-owned"
    assert evidence["lens"]["coverage"] == "world-extracted"
    smoke = evidence["smoke"]
    assert smoke["input"].splitlines() == SOLVE
    assert smoke["assertions"]
    assert set(evidence["skins"]) == {"original", "corrected", "enhanced"}
    lifecycle = evidence["lifecycle"]
    for key in (
        "keyboard",
        "saveRestore",
        "deterministicReplay",
        "stateInspection",
        "learningMode",
    ):
        assert "verified" in lifecycle[key]
    assert evidence["knownLimitations"]
