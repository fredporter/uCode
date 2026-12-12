"""Sprint 9 contract tests for the Elite/Amiga research capsules.

Negative-proof guards: Sprint 9 validates harder engines *without
overclaiming compatibility*, so most tests pin that the research records
still refuse claims the evidence cannot support:

* the 6502 ``elite`` catalogue record stays blocked, user-supplied and
  research-only, with no selected edition, no connector and no media in repo;
* ``lens/elite_lens.py`` (the unwired scaffold extractor) is never presented
  as a verified memory map, and never wired as the catalogue connector;
* the wireframe/status SKIN experiment validates as ``ucode-skin/1``, targets
  only the verified BASIC prototype edition, and preserves the original
  presentation (it never replaces the wired prototype skin defaults);
* the Amiga spike record stays an unpublished research capsule: no media or
  Kickstart committed, core not pinned, input/video/audio probes blocked.

No test boots an emulator: none is pinned or present on this host. The
probes under ``programs/elite/research/`` and ``programs/amiga/`` report the
host facts these tests rest on.
"""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import yaml

import ucode_runtime.software_library as software_library
from ucode_runtime.connector import validate_skin_file
from ucode_runtime.software_library import catalogue_title, launch_plan

REPO_ROOT = software_library.REPO_ROOT
ELITE_DIR = REPO_ROOT / "programs/elite"
AMIGA_DIR = REPO_ROOT / "programs/amiga"


def _load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _yaml(path: Path) -> dict:
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def _catalogue_titles() -> list[dict]:
    return json.loads(
        (REPO_ROOT / "library/catalogue.json").read_text(encoding="utf-8")
    )["titles"]


# --- Elite 6502 record: edition, media, emulator, LENS --------------------


def test_elite_6502_record_stays_blocked_and_unselected() -> None:
    record = catalogue_title("elite")
    assert record["status"] == "research"
    assert record["mediaPolicy"] == "user-supplied"
    assert record["launchable"] is False
    assert launch_plan("elite") == {
        "id": "elite",
        "launchable": False,
        "reason": "User-supplied media required",
    }
    assert "no exact BBC Micro Elite media edition selected" in record["edition"]
    assert record["media"]["checksums"] == [], (
        "no media fingerprint may be recorded before a lawful image is supplied"
    )
    missing = " ".join(record["missingCapabilities"]).lower()
    assert "exact bbc micro elite media edition is not selected" in missing
    assert "compatibility evidence is not recorded" in missing


def test_elite_media_is_absent_from_the_repository() -> None:
    title = catalogue_title("elite")
    entry = REPO_ROOT / str(title["entry"])
    assert entry.name == "elite.ssd"
    assert not entry.is_file(), (
        "the user-supplied Elite image must never be committed; if it appears, "
        "the research record stops being true"
    )
    assert set(title["media"]["acceptedExtensions"]) == {".ssd", ".dsd"}


def test_no_emulator_is_pinned_or_claimed_for_elite() -> None:
    record = catalogue_title("elite")
    # `bbc-emulator` names the intended adapter; it is not an installed engine.
    assert record["runtime"] == "bbc-emulator"
    capsule = _yaml(ELITE_DIR / "capsule.yaml")
    assert capsule["id"] == "elite-basic-prototype", (
        "the only capsule under programs/elite is the BASIC prototype; the "
        "6502 edition has no capsule of its own"
    )
    assert capsule["runtime"]["engine"] == "bbc-console"
    probe = _load_module("elite_research_probes", ELITE_DIR / "research/probes.py")
    on_path = probe._on_path(probe.BBC_EMULATOR_CANDIDATES)
    assert not any(on_path.values()), {
        "on_path": on_path,
        "note": "an emulator binary appeared; pin it in capsule.yaml and "
        "update edition-selection.md before claiming anything",
    }


def test_invented_6502_addresses_are_not_a_memory_map() -> None:
    extractor = _load_module("elite_lens_scaffold", ELITE_DIR / "lens/elite_lens.py")
    captured: list[int] = []

    class FakeEmu:
        def read_byte(self, addr: int) -> int:
            captured.append(addr)
            return 0

        def read_uint16(self, addr: int) -> int:
            captured.append(addr)
            return 0

        def read_uint32(self, addr: int) -> int:
            captured.append(addr)
            return 0

    extractor.EliteLensExtractor(FakeEmu()).capture_all()
    assert captured, "the scaffold extractor must read through the fake emulator"
    assert 0x222 in captured and 0x11B9 in captured, (
        "the invented scaffold addresses are the known-unverified set; this "
        "test guards that they stay labelled as such"
    )

    # The scaffold header must keep saying so, and nothing may wire it up.
    source = (ELITE_DIR / "lens/elite_lens.py").read_text(encoding="utf-8")
    assert "invented" in source
    for title in _catalogue_titles():
        connector = str(title.get("lens", {}).get("connector") or "")
        assert "elite_lens.py" not in connector, (
            f"{title['id']} wires the scaffold extractor as its connector"
        )
    assert catalogue_title("elite")["lens"].get("connector") is None, (
        "the 6502 record declares no connector until a verified map exists"
    )


def test_elite_research_record_names_its_blockers() -> None:
    note = (ELITE_DIR / "research/edition-selection.md").read_text(encoding="utf-8")
    for phrase in (
        "no edition is selected",
        "no emulator is pinned",
        "not** a memory map",
        "LENS proof",
        "user-supplied",
    ):
        assert phrase in note



# --- Wireframe/status SKIN experiment --------------------------------------


def test_wireframe_skin_experiment_validates_and_targets_the_prototype() -> None:
    skin_path = ELITE_DIR / "skin/wireframe-status.skin.yaml"
    result = validate_skin_file(skin_path)
    assert result.valid, [d.to_dict() for d in result.errors()]

    skin = _yaml(skin_path)
    assert skin["format"] == "ucode-skin/1"
    assert skin["id"] == "enhanced-wireframe"
    editions = {entry["edition"] for entry in skin["compatible_editions"]}
    assert editions == {"elite-basic-prototype"}, (
        "the experiment renders the prototype's printed snapshot; it must not "
        "claim compatibility with the unselected 6502 editions"
    )
    for entry in skin["compatible_editions"]:
        assert "fingerprints" not in entry, (
            "no media fingerprint may be asserted before an edition exists"
        )


def test_original_presentation_is_preserved() -> None:
    capsule = _yaml(ELITE_DIR / "capsule.yaml")
    assert capsule["skin"]["default"] == "teletext-classic"
    assert "enhanced-wireframe" not in capsule["skin"]["available"], (
        "the experiment is opt-in research; it must not become a wired default"
    )
    prototype = catalogue_title("elite-basic-prototype")
    skin_ids = {skin["id"] for skin in prototype["skins"]}
    assert skin_ids == {"teletext-classic", "dark-mode"}
    assert prototype["launchable"] is True, (
        "the verified prototype launch path must not regress because of the "
        "research experiment"
    )


def test_wireframe_experiment_is_deterministic_and_reversible() -> None:
    experiment = _load_module(
        "elite_wireframe_status", ELITE_DIR / "skin/wireframe_status.py"
    )
    state_lens = _load_module(
        "elite_state_lens_for_skin", ELITE_DIR / "lens/elite_state_lens.py"
    )
    snapshot = {key: 1 for key in state_lens.CAPTURE_KEYS}
    snapshot.update(
        {
            "ship_status": 1,
            "credits_total": 200,
            "fuel": 69,
            "ship_energy": 128,
            "ship_shields": 64,
            "laser_temp": 10,
            "missile_count": 3,
            "target_npc": 2,
            "government": 4,
            "economy": 5,
            "tech_level": 9,
        }
    )
    line = json.dumps(snapshot)
    first = experiment.render_status(lens_snapshot=line)
    second = experiment.render_status(lens_snapshot=line)
    assert first == second, "same snapshot must render the same status page"
    assert "200" in first and "69" in first
    assert len({len(row) for row in first.splitlines()}) == 1

    original = experiment.original_presentation(line)
    assert "credits_total: 200" in original

    # Reversibility: rendering never mutates the lens state it was handed.
    lens = state_lens.EliteStateLens(line)
    before = dict(lens.capture_all())
    experiment.render_status(lens=lens)
    assert lens.capture_all() == before



# --- Amiga spike: research capsule, user-supplied Kickstart/media ----------


def test_amiga_spike_is_research_only_and_not_catalogued_as_launchable() -> None:
    titles = {title["id"]: title for title in _catalogue_titles()}
    if "amiga" in titles:
        spike = catalogue_title("amiga")
        assert spike["status"] == "research"
        assert spike["mediaPolicy"] == "user-supplied"
        assert spike["launchable"] is False
        assert launch_plan("amiga") == {
            "id": "amiga",
            "launchable": False,
            "reason": "User-supplied media required",
        }

    note = (AMIGA_DIR / "research.md").read_text(encoding="utf-8")
    for phrase in (
        "Kickstart",
        "user-supplied",
        "Not pinned",
        "not launchable",
    ):
        assert phrase in note
    assert not list(AMIGA_DIR.rglob("*.adf")), "no disk media may be committed"
    assert not list(AMIGA_DIR.rglob("*.rom")), "no Kickstart ROM may be committed"
    assert not list(AMIGA_DIR.rglob("*.kick")), "no Kickstart image may be committed"
    assert not list(AMIGA_DIR.rglob("*.hdf")), "no hardfile media may be committed"


def test_amiga_probe_reports_honest_absence() -> None:
    probe = _load_module("amiga_research_probe", AMIGA_DIR / "probe.py")
    report = probe.probe_host()
    assert report["format"] == "ucode-amiga-research-probe/1"
    assert report["kickstart_present"] is False
    assert report["media_present"] is False
    assert isinstance(report["emulator_on_path"], dict)
    if not any(report["emulator_on_path"].values()):
        assert report["verdict"] == "blocked-no-emulator-no-media"
    for value in report["probes"].values():
        assert value["status"] in {"absent", "present", "blocked"}
        assert value["note"]
    assert report["probes"]["input_video_audio"]["status"] == "blocked"

