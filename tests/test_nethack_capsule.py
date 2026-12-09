"""Contract tests for the NetHack BASIC prototype capsule.

The capsule used to carry a test that could not fail: ``programs/nethack/test/
test_nethack_dungeon.py`` re-implemented the dungeon in Python, set a tile and
then asserted the tile it had just set. It also lived outside ``testpaths``, so
pytest never collected it. Meanwhile the shipped listing could not run: ``RUN``
printed only the LENS snapshot because ``PROCinit`` never called ``PROCrender``,
``PROCrender`` jumped with ``GOTO`` into the middle of ``PROCmove``, and the
main loop gated a blocking ``INKEY(0)`` behind ``INKEY(-1)``, so no key could
ever reach the program.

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
PROGRAM_DIR = REPO_ROOT / "programs/nethack"
ENTRY = PROGRAM_DIR / "src/nethack.bbc"
MANIFEST = PROGRAM_DIR / "program.yaml"
CAPSULE = PROGRAM_DIR / "capsule.yaml"
EVIDENCE_PATH = PROGRAM_DIR / "evidence/compatibility.json"
TITLE_ID = "nethack-basic-prototype"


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

    A procedure definition and its closing ENDPROC are the only lines written
    with a single space after the line number; statements inside a body are
    indented, so an inline ``IF ... THEN ENDPROC`` cannot end the block early.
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
    assert plan["entry"].endswith("programs/nethack/src/nethack.bbc")


def test_evidence_answers_the_capsule_spec() -> None:
    evidence = _evidence()
    assert evidence["format"] == "ucode-compatibility-evidence/1"
    assert evidence["titleId"] == TITLE_ID
    assert evidence["engine"] == "BBC BASIC Console Mode"
    assert evidence["edition"] and evidence["licence"]
    assert evidence["redistribution"] == "catalogue-owned"
    assert evidence["provenance"]["note"]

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
        "(the old record exported HACK.HP% style symbols that do not exist)"
    )


def test_every_declared_command_is_handled_by_the_program() -> None:
    input_proc = _procedure("PROCinput")
    commands = _manifest()["control"]["commands"]
    assert commands, "the manifest must declare the keys the program accepts"
    missing = [key for key in commands if f'ASC("{key}")' not in input_proc]
    assert missing == [], f"manifest lists keys PROCinput never reads: {missing}"


def test_listing_has_no_goto() -> None:
    source = _source()
    assert "GOTO" not in source, (
        "the old listing jumped from PROCrender into the body of PROCmove"
    )
    for line in source.splitlines():
        condition = line.split(" THEN ")[0]
        if "INKEY(-1)" in condition:
            pytest.fail(
                "INKEY(-1) tests a scan code, so a blocking PROCinput behind it "
                f"never runs and no recorded key can reach the program: {line.strip()}"
            )


def test_boot_renders_before_any_key() -> None:
    assert "PROCrender" in _procedure("PROCinit"), (
        "RUN printed only the LENS line, so the banner, map and message were "
        "invisible until the player pressed a key"
    )


def test_render_draws_exactly_one_player_glyph() -> None:
    render = _procedure("PROCrender")
    assert render.count('"@"') == 1, "the player must have one drawing site"
    monster = render.index('"m"')
    player = render.index('"@"')
    assert player > monster, "the player has to be drawn last, over the tile"


def test_message_outcomes_are_rendered() -> None:
    move = _procedure("PROCmove")
    assert 'msg$="You bump into a wall.":PROCrender' in move, (
        "a blocked move set msg$ and returned without a render, so the player "
        "never saw the message"
    )
    assert "PROCcommit_turn" in move


def test_descent_is_exercised_not_denied() -> None:
    assert "dungeon_level%=dungeon_level%+1" in _procedure("PROCdescend")
    assert "You descend to level " in _procedure("PROCdescend")

    limitations = " ".join(_evidence()["knownLimitations"])
    assert "No level descent" not in limitations, (
        "PROCdescend exists and the recorded script walks to the stairs; the "
        "evidence must not claim descent is unexercised"
    )
    assert "regenerates that same layout" in limitations, (
        "descent reuses the four-room layout, and a verified record has to say so"
    )
    assertions = _evidence()["smoke"]["assertions"]
    assert "You descend to level 2" in assertions, "descent has to be exercised"


def test_manifests_agree_on_the_skin() -> None:
    capsule_skin = _capsule()["skin"]
    assert _manifest()["skin"]["default"] == capsule_skin["default"], (
        "program.yaml said teletext_classic while capsule.yaml said teletext-classic"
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


def test_the_python_mirror_test_is_gone() -> None:
    mirror = PROGRAM_DIR / "test/test_nethack_dungeon.py"
    assert not mirror.exists(), (
        "the Python mirror asserted on tiles it had just set and was never "
        'collected (pyproject testpaths = ["tests"])'
    )


@pytest.mark.skipif(
    not os.environ.get("UCODE_TEST_DEPOT_BASIC"),
    reason="set UCODE_TEST_DEPOT_BASIC for the real-engine capsule smoke",
)
def test_recorded_smoke_replays_on_the_real_console() -> None:
    evidence = _evidence()
    script = evidence["smoke"]["input"]
    # The program's own 'q' ends the BASIC program and returns to the console
    # prompt, where QUIT makes the interpreter exit, so the replay terminates
    # instead of waiting for input that will never arrive.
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
    assert "Mistake" not in output, "the console reported a BASIC error during the replay"

    map_lines = [line for line in output.splitlines() if "@" in line]
    assert map_lines, "the replay never drew the player"
    assert all(line.count("@") == 1 for line in map_lines), "more than one player glyph"

