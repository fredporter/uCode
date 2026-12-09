"""Contract tests for the Elite BASIC prototype capsule.

The capsule used to carry ``programs/elite/test/test_elite_core.py``: a 358-line
Python re-implementation of the game that set its own state and then asserted
what it had just set. It also lived outside ``testpaths``, so pytest never
collected it, and it asserted nothing about the shipped listing. Meanwhile the
listing could not be played past the first HUD: BBC BASIC does not
short-circuit ``AND``, so ``IF target_npc% >= 0 AND npc_hp%(target_npc%) > 0``
read ``npc_hp%(-1)`` with nothing targeted (``Bad subscript at line 3010``),
and ``IF npc_hp%(i%) <= 0 THEN NEXT`` terminated a ``FOR`` loop at the
executing ``NEXT`` (``Not in a FOR loop at line 2830``) after the first kill.

These tests read the committed artefacts instead, in two layers that fail for
different reasons:

* the default layer reads the source listing, the manifests and the evidence
  record, so it runs in every checkout and catches a capsule that drifts from
  its recorded facts;
* the engine layer boots the program on the Depot-pinned BBC BASIC Console and
  replays the recorded smoke script. It is opt-in through
  ``UCODE_TEST_DEPOT_BASIC`` for the same reason as
  ``tests/test_console_runtime_integration.py``: it needs the Depot artifact.
"""

from __future__ import annotations

import hashlib
import importlib.util
import json
import os
import re
import subprocess

import pytest
import yaml

import ucode_runtime.software_library as software_library
from ucode_runtime.basic_depot import resolve_console_executable
from ucode_runtime.software_library import launch_plan, verify_capsule

REPO_ROOT = software_library.REPO_ROOT
PROGRAM_DIR = REPO_ROOT / "programs/elite"
ENTRY = PROGRAM_DIR / "src/elite.bbc"
MANIFEST = PROGRAM_DIR / "program.yaml"
CAPSULE = PROGRAM_DIR / "capsule.yaml"
EVIDENCE_PATH = PROGRAM_DIR / "evidence/compatibility.json"
TITLE_ID = "elite-basic-prototype"


def _evidence() -> dict:
    return json.loads(EVIDENCE_PATH.read_text(encoding="utf-8"))


def _manifest() -> dict:
    return yaml.safe_load(MANIFEST.read_text(encoding="utf-8"))["program"]


def _capsule() -> dict:
    return yaml.safe_load(CAPSULE.read_text(encoding="utf-8"))


def _source() -> str:
    return ENTRY.read_text(encoding="utf-8")


_PROCEDURE_START = re.compile(r"^\s*\d+ DEF (\w+)")
_PROCEDURE_END = re.compile(r"^\s*\d+ ENDPROC\b")


def _procedure(name: str) -> str:
    """One DEF PROC/FN body from the listing, up to its closing ENDPROC.

    A definition and its closing ENDPROC are the only lines written with a
    single space after the line number; statements inside a body are indented,
    so an inline ``IF ... THEN ... : ENDPROC`` cannot end the block early.
    """
    lines = _source().splitlines()
    start = next(
        index
        for index, line in enumerate(lines)
        if (match := _PROCEDURE_START.match(line)) and match.group(1) == name
    )
    end = next(
        index
        for index, line in enumerate(lines[start + 1 :], start + 1)
        if _PROCEDURE_END.match(line)
    )
    return "\n".join(lines[start : end + 1])


def _unescaped(listing: str) -> str:
    """BASIC writes a literal quote as two, so snapshot keys arrive doubled."""
    return listing.replace('""', '"')


def _snapshot_keys() -> list[str]:
    return re.findall(r'"(\w+)":', _unescaped(_procedure("PROClens_snapshot")))


def _lens_module():
    """Load the connector the capsule declares, without an emulator."""
    path = PROGRAM_DIR / _capsule()["lens"]["connector"]
    spec = importlib.util.spec_from_file_location("elite_state_lens", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_evidence_checksum_matches_the_committed_entry() -> None:
    expected = _evidence()["entrySha256"]
    actual = hashlib.sha256(ENTRY.read_bytes()).hexdigest()
    assert actual == expected, "the entry changed without the evidence record"


def test_capsule_verifies_and_launches() -> None:
    verification = verify_capsule(TITLE_ID)
    assert verification["verified"] is True
    assert verification["reason"] is None
    assert verification["entrySha256"] == _evidence()["entrySha256"]

    plan = launch_plan(TITLE_ID)
    assert plan["launchable"] is True
    assert plan["session"] == "capsule"
    assert plan["entry"].endswith("programs/elite/src/elite.bbc")


def test_the_user_supplied_edition_stays_blocked() -> None:
    assert launch_plan("elite") == {
        "id": "elite",
        "launchable": False,
        "reason": "User-supplied media required",
    }, "the 6502 record is a research pointer; only the BASIC prototype launches"


def test_evidence_answers_the_capsule_spec() -> None:
    evidence = _evidence()
    assert evidence["format"] == "ucode-compatibility-evidence/1"
    assert evidence["titleId"] == TITLE_ID
    assert evidence["engine"] == "BBC BASIC Console Mode"
    assert evidence["edition"] and evidence["licence"]
    assert evidence["redistribution"] == "catalogue-owned"
    assert evidence["provenance"]["kind"] == "original-adaptation"
    assert "no upstream Elite code" in evidence["provenance"]["note"]

    smoke = evidence["smoke"]
    assert smoke["procedure"], "the spec asks for a boot and smoke-test procedure"
    assert smoke["assertions"], "a smoke test with no assertions proves nothing"
    assert len(set(smoke["assertions"])) == len(smoke["assertions"])

    assert evidence["input"]["keyboard"] == "verified"
    assert evidence["lens"]["coverage"] == "state-observed"
    assert evidence["knownLimitations"], "a verified title still has limits to state"


def test_recorded_smoke_input_boots_the_entry_it_advertises() -> None:
    script = _evidence()["smoke"]["input"].split("\n")
    assert script[0].startswith("LOAD "), "CHAIN refuses a plain-text listing"
    assert script[1] == "RUN"
    loaded = re.search(r'LOAD "([^"]+)"', script[0]).group(1)
    assert (REPO_ROOT / loaded).resolve() == ENTRY.resolve()
    assert script[2] == " ", (
        "the title screen waits in `REPEAT UNTIL INKEY(0) = 32`, so the first "
        "recorded key has to be SPACE or the replay never starts"
    )
    assert script[-1] == "q", "the recorded script has to end the program itself"


def test_manifest_lens_capture_matches_the_printed_snapshot() -> None:
    keys = _snapshot_keys()
    assert keys, "PROClens_snapshot must print the state it claims to export"

    capture = _manifest()["lens"]["capture"]
    assert capture, "the manifest must declare what LENS observes"
    assert capture == keys, (
        "the manifest and PROClens_snapshot disagree: "
        f"manifest {capture} vs printed {keys}"
    )

    evidence = _evidence()["lens"]["variables"]
    assert evidence == capture, "the evidence and the manifest disagree about LENS"


def test_capsule_exports_only_snapshot_keys() -> None:
    exported = _capsule()["lens"]["export_symbols"]
    assert exported, "the capsule must name the state it exports"
    unknown = [name for name in exported if name not in _snapshot_keys()]
    assert unknown == [], (
        f"capsule.yaml exports names the program never prints: {unknown} "
        "(the old record exported ship_status/location/inventory/credits)"
    )
    assert exported == _snapshot_keys(), "the capsule and the listing disagree on order"


def test_connector_declares_the_manifest_capture_keys() -> None:
    module = _lens_module()
    assert list(module.CAPTURE_KEYS) == _manifest()["lens"]["capture"], (
        "the state connector and the manifest must declare the same keys"
    )
    snapshot = "{" + ",".join(f'"{key}":1' for key in module.CAPTURE_KEYS) + "}"
    lens = module.EliteStateLens(snapshot)
    assert lens.missing_keys() == []
    assert lens.unknown_keys() == []
    assert list(lens.capture_all()) == list(module.CAPTURE_KEYS)


def test_every_declared_command_is_handled_by_the_program() -> None:
    handlers = "\n".join(
        _procedure(name)
        for name in ("PROCstation_menu", "PROCflight_loop", "PROCcommodity_trading")
    )
    commands = _manifest()["control"]["commands"]
    assert commands, "the manifest must declare the keys the program accepts"
    missing = [key for key in commands if f'"{key}"' not in handlers]
    assert missing == [], f"manifest lists keys no menu or loop reads: {missing}"


def test_listing_has_no_goto() -> None:
    source = _source()
    assert "GOTO" not in source, "the branch structure must stay structured BASIC"
    for line in source.splitlines():
        condition = line.split(" THEN ")[0]
        if "INKEY(-1)" in condition:
            pytest.fail(
                "INKEY(-1) tests a scan code, so a blocking read behind it never "
                f"runs and no recorded key can reach the program: {line.strip()}"
            )


def test_no_subscript_is_read_through_an_unguarded_target() -> None:
    source = _source()
    assert "AND npc_hp%(target_npc%)" not in source, (
        "BBC BASIC does not short-circuit AND, so this reads npc_hp%(-1) when "
        "nothing is targeted: 'Bad subscript at line 3010'"
    )
    assert "tn% = target_npc%" in source, "each AND must clamp the index first"


def test_loop_guards_do_not_end_a_for_loop() -> None:
    assert "THEN NEXT" not in _source(), (
        "NEXT inside a single-line IF terminates the loop at the executing NEXT "
        "and the loop's own NEXT then reports 'Not in a FOR loop at line 2830'"
    )


def test_every_endless_loop_has_an_exit() -> None:
    menus = _procedure("PROCstation_menu")
    flight = _procedure("PROCflight_loop")
    assert "PROCgoodbye" in menus, "the station menu loops forever without a quit"
    assert "PROCgoodbye" in flight, "the flight loop loops forever without a quit"
    assert "9. Quit" in menus, "the quit key has to be advertised"
    assert re.search(r"^\s*\d+ +END\s*$", _procedure("PROCgoodbye"), re.M), (
        "PROCgoodbye has to END the program, not return to the loop that called it"
    )


def test_snapshot_is_committed_once_per_turn() -> None:
    for name in ("PROCstation_menu", "PROCflight_loop"):
        body = _procedure(name)
        assert "PROClens_snapshot" in body, f"{name} commits no LENS turn"
        assert body.count("PROClens_snapshot") == 1, (
            f"{name} prints the snapshot more than once per turn"
        )


def test_manifests_agree_on_the_skin() -> None:
    capsule_skin = _capsule()["skin"]
    assert _manifest()["skin"]["default"] == capsule_skin["default"], (
        "program.yaml and capsule.yaml must name the same skin"
    )
    assert capsule_skin["default"] in capsule_skin["available"]


def test_capsule_references_only_files_that_exist() -> None:
    manifest = _manifest()
    capsule = _capsule()
    referenced = [PROGRAM_DIR / manifest["entry"]]
    referenced += [PROGRAM_DIR / path for path in manifest["assets"].get("teletext", [])]
    referenced.append(PROGRAM_DIR / capsule["runtime"]["entry"])
    referenced.append(PROGRAM_DIR / capsule["lens"]["connector"])
    referenced.append(PROGRAM_DIR / capsule["media"]["verification"])

    catalogue = software_library.catalogue_title(TITLE_ID)
    referenced.append(REPO_ROOT / str(catalogue["entry"]))
    referenced.append(REPO_ROOT / str(catalogue["evidence"]))
    referenced += [REPO_ROOT / str(path) for path in catalogue.get("learning", [])]

    missing = [str(path.relative_to(REPO_ROOT)) for path in referenced if not path.is_file()]
    assert missing == [], f"the capsule references files that were never authored: {missing}"
    assert catalogue["skins"][0]["id"] == _capsule()["skin"]["default"]


def test_the_python_mirror_test_is_gone() -> None:
    mirror = PROGRAM_DIR / "test/test_elite_core.py"
    assert not mirror.exists(), (
        "the Python mirror set its own state, asserted what it had set and was "
        'never collected (pyproject testpaths = ["tests"])'
    )


@pytest.mark.skipif(
    not os.environ.get("UCODE_TEST_DEPOT_BASIC"),
    reason="set UCODE_TEST_DEPOT_BASIC for the real-engine capsule smoke",
)
def test_recorded_smoke_replays_on_the_real_console() -> None:
    evidence = _evidence()
    script = evidence["smoke"]["input"]
    # The program's own 'q' prints a farewell and ends the BASIC program, which
    # returns the interpreter to its prompt, where QUIT makes it exit.
    feed = "".join(line + "\r" for line in script.split("\n")) + "QUIT\rQUIT\r"
    executable = resolve_console_executable()
    try:
        completed = subprocess.run(
            [str(executable)],
            input=feed,
            capture_output=True,
            text=True,
            timeout=90,
            cwd=str(REPO_ROOT),
        )
        output = completed.stdout
    except subprocess.TimeoutExpired as exc:
        captured = exc.stdout or b""
        output = captured.decode("utf-8", "replace") if isinstance(captured, bytes) else captured

    missing = [line for line in evidence["smoke"]["assertions"] if line not in output]
    assert missing == [], f"recorded smoke assertions missing from the console run: {missing}"
    for error in ("Mistake", "Bad subscript", "Not in a FOR"):
        assert error not in output, f"the console reported '{error}' during the replay"

    module = _lens_module()
    snapshots = module.parse_snapshots(output)
    actions = [key for key in script.split("\n")[3:] if key]
    assert len(snapshots) >= len(actions), (
        "every recorded key press has to commit a LENS turn: "
        f"{len(snapshots)} snapshots for {len(actions)} keys"
    )
    for snapshot in snapshots:
        lens = module.EliteStateLens(json.dumps(snapshot))
        assert lens.missing_keys() == [], f"a snapshot omitted declared keys: {snapshot}"
        assert lens.unknown_keys() == [], f"a snapshot printed unknown keys: {snapshot}"
    assert snapshots[-1]["fuel"] == 69, "the last committed turn is the jump"
    assert snapshots[-1]["credits_total"] == 200, "the missile kill has to pay out"

