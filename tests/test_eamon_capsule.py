"""Contract tests for the eamon Software Library capsule.

Two layers that fail for different reasons, mirroring
``tests/test_knight_orc_capsule.py``:

* the default layer reads the source listing, the manifest and the evidence
  record, so it runs in every checkout and catches a capsule that drifts from
  its recorded facts;
* the engine layer boots the program on the Depot-pinned BBC BASIC Console and
  replays the recorded smoke script. It is opt-in through
  ``UCODE_TEST_DEPOT_BASIC``: it needs the Depot artifact.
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
PROGRAM_DIR = REPO_ROOT / "programs/eamon"
ENTRY = PROGRAM_DIR / "src/eamon.bbc"
MANIFEST = PROGRAM_DIR / "program.yaml"
EVIDENCE_PATH = PROGRAM_DIR / "evidence/compatibility.json"


def _evidence() -> dict:
    return json.loads(EVIDENCE_PATH.read_text(encoding="utf-8"))


def _manifest() -> dict:
    return yaml.safe_load(MANIFEST.read_text(encoding="utf-8"))["program"]


def _source() -> str:
    return ENTRY.read_text(encoding="utf-8")


_PROCEDURE_START = re.compile(r"^\s*\d+ DEF (\w+)")
_PROCEDURE_END = re.compile(r"^\s*\d+ ENDPROC\b")


def _procedure(name: str) -> str:
    """One DEF PROC/FN body from the listing, up to its closing ENDPROC."""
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
    """BASIC writes a literal quote as two, so the snapshot keys arrive doubled."""
    return listing.replace('""', '"')


def test_evidence_checksum_matches_the_committed_entry() -> None:
    expected = _evidence()["entrySha256"]
    actual = hashlib.sha256(ENTRY.read_bytes()).hexdigest()
    assert actual == expected, "the entry changed without the evidence record"


def test_capsule_verifies_and_launches() -> None:
    verification = verify_capsule("eamon")
    assert verification["verified"] is True
    assert verification["reason"] is None
    assert verification["entrySha256"] == _evidence()["entrySha256"]

    plan = launch_plan("eamon")
    assert plan["launchable"] is True
    assert plan["session"] == "capsule"
    assert plan["entry"].endswith("programs/eamon/src/eamon.bbc")


def test_evidence_answers_the_capsule_spec() -> None:
    evidence = _evidence()
    assert evidence["format"] == "ucode-compatibility-evidence/1"
    assert evidence["titleId"] == "eamon"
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


def test_manifest_lens_capture_matches_the_printed_snapshot() -> None:
    snapshot = _unescaped(_procedure("PROClens_snapshot"))
    capture = _manifest()["lens"]["capture"]
    assert capture, "the manifest must declare what LENS observes"
    missing = [field for field in capture if f'"{field}":' not in snapshot]
    assert missing == [], f"manifest promises LENS fields the snapshot never prints: {missing}"

    evidence = _evidence()["lens"]["variables"]
    assert evidence == capture, "the evidence and the manifest disagree about LENS"


def test_monster_state_is_initialised_before_first_use() -> None:
    source = _source()
    # The scaffold assigned goblin_alive%/troll_alive%/quest_done after END,
    # unreachable, so the first PROCroom_look died on line 1730.
    assert source.index("goblin_alive%=1") < source.index("DEF PROCroom_look")
    assert "4280 REM ---- Global Monster State ----\n 4290 goblin_alive%=1" not in source


def test_command_loop_prints_the_message_it_collected() -> None:
    loop = _procedure("PROCcommand_loop")
    assert 'msg$=""' in loop, "a stale msg$ must not be re-printed every turn"
    assert re.search(r'IF msg\$<>"" THEN PRINT msg\$', loop), (
        "msg$ carries every TAKE/blocked-exit outcome; without a PRINT the commands are silent"
    )
    assert "PROClens_snapshot" in loop


def test_take_does_not_declare_a_local_inside_the_for_loop() -> None:
    take = _procedure("PROCtake")
    assert "LOCAL item_match$" not in take.split("FOR", 1)[1], (
        "BBC BASIC refuses LOCAL outside a PROC/FN definition context here: "
        "'Not in a FN or PROC at line 2000'"
    )
    assert "LOCAL i%,item_match$" in take


def test_examine_does_not_call_a_return_terminated_function() -> None:
    source = _source()
    assert "FNgossip(i%)" not in source, "FNgossip ended in RETURN and aborted EXAMINE"
    assert 'PRINT "It looks valuable."' in _procedure("PROCexamine")


@pytest.mark.skipif(
    not os.environ.get("UCODE_TEST_DEPOT_BASIC"),
    reason="set UCODE_TEST_DEPOT_BASIC for the real-engine capsule smoke",
)
def test_recorded_smoke_replays_on_the_real_console() -> None:
    evidence = _evidence()
    script = evidence["smoke"]["input"]
    # The program's QUIT ends the BASIC program and returns to the console
    # prompt, where a second QUIT makes the interpreter exit, so the replay
    # terminates instead of waiting for input that will never arrive.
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
