"""CP1 contract tests: the pinned tile-emulator adapter and its fixture.

The adapter's determinism is the evidence: the same media bytes plus the
same command log must always produce the same snapshot fingerprint, in any
checkout, with no engine, clock or RNG involved.
"""

from __future__ import annotations

import pytest

from ucode_runtime.tile_emulator import (
    MediaError,
    SnapshotError,
    TileEmulatorCapsule,
    emulator_fingerprint,
    media_fingerprint,
    parse_media,
    replay_media,
    snapshot_sha256,
)

MEDIA = (
    b"##########\n"
    b"#P...*...#\n"
    b"#.##.##..#\n"
    b"#.*..#.*E#\n"
    b"#....#...#\n"
    b"##########\n"
)

SOLVE = [
    "down", "down", "right", "right", "right", "up", "up",
    "right", "right", "right", "down", "down", "right",
]


def test_media_fingerprint_is_stable() -> None:
    assert media_fingerprint(MEDIA) == media_fingerprint(bytes(MEDIA))
    assert media_fingerprint(MEDIA) != media_fingerprint(MEDIA + b"\n")


def test_parse_media_gates_malformed_images() -> None:
    with pytest.raises(MediaError):
        parse_media(b"#P#\n#..#\n")  # ragged rows
    with pytest.raises(MediaError):
        parse_media(b"###\n#P#\n###\n")  # no exit, no diamond, no earth
    with pytest.raises(MediaError):
        parse_media(b"#####\n#PP.#\n#*E.#\n#####\n")  # two players
    with pytest.raises(MediaError):
        parse_media(b"#####\n#P?.#\n#*E.#\n#####\n")  # unknown tile


def test_probe_reports_the_pin_and_capabilities() -> None:
    probe = TileEmulatorCapsule(MEDIA).probe()
    assert probe["format"] == "ucode-tile-emulator/1"
    assert probe["emulator"]["sha256"] == emulator_fingerprint()
    assert probe["emulator"]["pinned"] is True
    assert probe["media"]["sha256"] == media_fingerprint(MEDIA)
    assert probe["media"]["gridWidth"] == 10
    assert probe["media"]["gridHeight"] == 6
    assert probe["media"]["diamonds"] == 3
    assert probe["capabilities"] == {
        "deterministic": True,
        "saveRestore": True,
        "stateInspection": True,
        "learningMode": True,
        "replay": True,
    }


def test_solve_replay_is_deterministic() -> None:
    first = replay_media(MEDIA, SOLVE)
    second = replay_media(MEDIA, SOLVE)
    assert first == second
    assert snapshot_sha256(first) == snapshot_sha256(second)
    assert first["mode"] == "won"
    assert first["moves"] == 13
    assert first["diamondsCollected"] == 3
    assert first["player"] == [8, 3]


def test_save_restore_round_trip() -> None:
    capsule = TileEmulatorCapsule(MEDIA)
    capsule.start()
    for command in SOLVE[:5]:
        capsule.input(command)
    saved = capsule.snapshot()
    for command in SOLVE[5:]:
        capsule.input(command)
    won = capsule.snapshot()

    restored = TileEmulatorCapsule(MEDIA)
    restored.restore(saved)
    assert restored.snapshot() == saved
    for command in SOLVE[5:]:
        restored.input(command)
    assert restored.snapshot() == won


def test_restore_refuses_foreign_or_tampered_snapshots() -> None:
    capsule = TileEmulatorCapsule(MEDIA)
    saved = capsule.snapshot()
    saved["mediaSha256"] = "0" * 64
    with pytest.raises(SnapshotError):
        TileEmulatorCapsule(MEDIA).restore(saved)

    saved = capsule.snapshot()
    saved["player"] = [0, 0]  # inside a wall
    with pytest.raises(SnapshotError):
        TileEmulatorCapsule(MEDIA).restore(saved)


def test_pause_and_stop_gate_input() -> None:
    capsule = TileEmulatorCapsule(MEDIA)
    capsule.start()
    capsule.pause()
    with pytest.raises(RuntimeError):
        capsule.input("right")
    capsule.resume()
    capsule.input("right")
    capsule.stop()
    with pytest.raises(RuntimeError):
        capsule.input("right")


def test_unknown_command_is_refused() -> None:
    capsule = TileEmulatorCapsule(MEDIA)
    capsule.start()
    with pytest.raises(ValueError):
        capsule.input("jump")


def test_verify_detects_media_drift() -> None:
    capsule = TileEmulatorCapsule(MEDIA)
    assert capsule.verify()["verified"] is True
    drifted = MEDIA.replace(b"P...*", b"P....")
    assert capsule.verify(drifted)["verified"] is False
