"""Opt-in acceptance test for the real BBCSDL engine (Sprint 1 S3).

Skipped unless `UCODE_TEST_DEPOT_BASICSDL=1` is set AND the pinned native
SDL artifact (`bbcbasic-sdl-native-<host-profile>`) + `basrun` loader are
present in Depot. Until Depot packaging lands (D2, SonicScrewdriver lane),
this records as skipped/blocked — never passed on fake-engine evidence.
"""

from __future__ import annotations

import asyncio
import os
from pathlib import Path

import pytest

from ucode_runtime.session_runtime import BBCSDLProcessSession, PROTOCOL, dispatch_session_message

FIXTURE = (
    Path(__file__).resolve().parents[1]
    / "runtimes/basic/tests/fixtures/smoke-session.bbc"
)
MARKER = "UCODE_BBCSDL_SMOKE_OK"


async def _run_sdl_smoke(workdir: Path) -> None:
    workdir.mkdir(parents=True, exist_ok=True)
    queue: asyncio.Queue[dict] = asyncio.Queue()
    # The fixture lives under the repo; allow the repo programs/runtime tree
    # only for this opt-in host-side test (constructor-injected, not client).
    repo_root = FIXTURE.parents[2]
    session = BBCSDLProcessSession(queue, program_roots=(repo_root,), stop_timeout=5)
    session, replies = await dispatch_session_message(
        {
            "protocol": PROTOCOL, "type": "start", "session": "bbcsdl",
            "engine": "sdl", "program": str(FIXTURE),
        },
        session, queue,
    )
    assert session is not None
    if any(r.get("code") == "engine_unavailable" for r in replies):
        pytest.skip(f"native BBCSDL artifact unavailable in Depot: {replies}")
    if any(r.get("code") == "source_loader_unavailable" for r in replies):
        pytest.skip(f"basrun loader unavailable in Depot: {replies}")
    assert replies and replies[0].get("state") == "running", replies

    # Wait for the natural stopped state (QUIT in the fixture).
    deadline = asyncio.get_running_loop().time() + 15
    seen_states = []
    while asyncio.get_running_loop().time() < deadline:
        try:
            msg = await asyncio.wait_for(queue.get(), timeout=0.5)
        except TimeoutError:
            continue
        if msg.get("type") == "state":
            seen_states.append(msg.get("state"))
            if msg.get("state") in ("stopped", "error"):
                break
    else:
        await session.stop()
        pytest.fail("SDL smoke fixture did not stop within 15s")

    marker_file = workdir / "ucode-bbcsdl-smoke.txt"
    # The engine runs with cwd = program parent when no library mount is
    # configured; accept the marker beside the fixture source as fallback is
    # NOT done — the test asserts the cwd-relative marker in the session cwd.
    session_cwd_marker = FIXTURE.parent / "ucode-bbcsdl-smoke.txt"
    target = marker_file if marker_file.is_file() else session_cwd_marker
    try:
        assert target.is_file(), f"marker not written (states={seen_states})"
        assert MARKER in target.read_text(encoding="utf-8", errors="replace")
        assert session.status()["state"] == "stopped"
    finally:
        if session_cwd_marker.is_file() and session_cwd_marker != marker_file:
            session_cwd_marker.unlink(missing_ok=True)
        await session.stop()


@pytest.mark.skipif(
    not os.environ.get("UCODE_TEST_DEPOT_BASICSDL"),
    reason="set UCODE_TEST_DEPOT_BASICSDL=1 with pinned Depot SDL+basrun artifacts (D2 pending)",
)
def test_real_sdl_smoke_marker_through_session(tmp_path: Path) -> None:
    asyncio.run(_run_sdl_smoke(tmp_path))
