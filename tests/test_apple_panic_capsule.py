"""Contract tests for the apple-panic Software Library capsule.

These tests read the committed artefacts and verify the capsule integrity,
in two layers that fail for different reasons:

* the default layer reads the source listing, the manifest and the evidence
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
PROGRAM_DIR = REPO_ROOT / "programs/apple-panic"
ENTRY = PROGRAM_DIR / "src/apple_panic.bbc"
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
    """BASIC writes a literal quote as two, so the snapshot keys arrive doubled."""
    return listing.replace('""', '"')


def test_evidence_checksum_matches_the_committed_entry() -> None:
    expected = _evidence()["entrySha256"]
    actual = hashlib.sha256(ENTRY.read_bytes()).hexdigest()
    assert actual == expected, "the entry changed without the evidence record"


def test_capsule_verifies_and_launches() -> None:
    verification = verify_capsule("apple-panic")
    assert verification["verified"] is True
    assert verification["reason"] is None
    assert verification["entrySha256"] == _evidence()["entrySha256"]

    plan = launch_plan("apple-panic")
    assert plan["launchable"] is True
    assert plan["session"] == "capsule"
    assert plan["entry"].endswith("programs/apple-panic/src/apple_panic.bbc")


def test_evidence_answers_the_capsule_spec() -> None:
    evidence = _evidence()
    assert evidence["format"] == "ucode-compatibility-evidence/1"
    assert evidence["titleId"] == "apple-panic"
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


def test_main_loop_calls_lens_snapshot() -> None:
    """The main loop must call PROClens_snapshot after each frame."""
    lines = _source().splitlines()
    repeat_idx = next(i for i, line in enumerate(lines) if "REPEAT" in line and not line.strip().startswith("REM"))
    until_idx = next(i for i, line in enumerate(lines[repeat_idx:], repeat_idx) if "UNTIL FALSE" in line)
    loop_body = "\n".join(lines[repeat_idx:until_idx+1])
    assert "PROClens_snapshot" in loop_body, "main loop must call PROClens_snapshot"


def test_input_reads_keys_without_blocking() -> None:
    source = _source()
    body = _procedure("PROCinput")
    assert "GET$" in body, "GET$ is the replayable key read over a pipe"
    assert "INKEY(0)" not in body, "INKEY(0) at EOF returns garbage and aborts the loop"
    assert 'game_state$ = "quit"' in body, "q must reach PROCgame_over through the quit state"


def test_no_local_mid_procedure() -> None:
    """LOCAL is only valid immediately after DEF in this runtime."""
    for name in ("PROCfill", "PROCrender"):
        body = _procedure(name)
        lines = [line.strip() for line in body.splitlines() if "LOCAL" in line and "REM" not in line]
        assert len(lines) == 1, f"{name} declares LOCAL mid-procedure: {lines}"
        assert lines[0].startswith(tuple(f"{n} " for n in range(0, 10000))), lines


def test_file_ends_with_a_newline() -> None:
    assert ENTRY.read_bytes().endswith(b"\n"), (
        "the console loader drops the final line without a trailing newline"
    )


def test_procedure_names_no_goto() -> None:
    """The listing should not use GOTO (structured programming)."""
    source = _source()
    code_lines = [line for line in source.splitlines() if not line.strip().startswith("REM")]
    code = "\n".join(code_lines)
    assert " GOTO " not in code and "GOTO " not in code, "listing should not use GOTO"


@pytest.mark.skipif(
    not os.environ.get("UCODE_TEST_DEPOT_BASIC"),
    reason="set UCODE_TEST_DEPOT_BASIC for the real-engine capsule smoke",
)
def test_recorded_smoke_replays_on_the_real_console() -> None:
    evidence = _evidence()
    script = evidence["smoke"]["input"]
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
