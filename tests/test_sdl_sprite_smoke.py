"""Opt-in native-first sprite smoke test (Sprint 6a S6-7).

Mirrors ``test_sdl_runtime_integration.py``: skipped unless
``UCODE_TEST_DEPOT_BASICSDL=1`` is set AND the pinned native SDL
artifact + ``basrun`` loader are present in Depot (D2). Until then
this records as skipped — never passed on fake-engine evidence.
The fixture itself is pure BBC BASIC (no ``gfxlib`` dependency).
"""

from __future__ import annotations

import asyncio
import os
from pathlib import Path

import pytest

from ucode_runtime.session_runtime import BBCSDLProcessSession, PROTOCOL, dispatch_session_message

FIXTURE = (
    Path(__file__).resolve().parents[1]
    / "runtimes/basic/tests/fixtures/sprite-smoke.bbc"
)
MARKER_OK = "SPRITE_SMOKE_OK x=14 y=15"
MARKER_CLEAR = "NO_COLLIDE"


async def _run_sprite_smoke(workdir: Path) -> None:
    workdir.mkdir(parents=True, exist_ok=True)
    queue: asyncio.Queue[dict] = asyncio.Queue()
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
        pytest.fail("SDL sprite-smoke fixture did not stop within 15s")

    marker_file = workdir / "ucode-bbcsdl-sprite-smoke.txt"
    session_cwd_marker = FIXTURE.parent / "ucode-bbcsdl-sprite-smoke.txt"
    target = marker_file if marker_file.is_file() else session_cwd_marker
    try:
        assert target.is_file(), f"marker not written (states={seen_states})"
        text = target.read_text(encoding="utf-8", errors="replace")
        assert MARKER_OK in text
        assert MARKER_CLEAR in text
        assert session.status()["state"] == "stopped"
    finally:
        if session_cwd_marker.is_file() and session_cwd_marker != marker_file:
            session_cwd_marker.unlink(missing_ok=True)
        await session.stop()


@pytest.mark.skipif(
    not os.environ.get("UCODE_TEST_DEPOT_BASICSDL"),
    reason="set UCODE_TEST_DEPOT_BASICSDL=1 with pinned Depot SDL+basrun artifacts (D2 pending)",
)
def test_real_sdl_sprite_smoke_markers_through_session(tmp_path: Path) -> None:
    asyncio.run(_run_sprite_smoke(tmp_path))
