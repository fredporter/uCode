"""Sprint 1 S1/S2/S4: SDL session allowlist, lifecycle, library contract."""

from __future__ import annotations

import asyncio
import stat
from pathlib import Path

import pytest

from ucode_runtime import session_runtime
from ucode_runtime.session_runtime import (
    BBCSDLProcessSession,
    PROTOCOL,
    dispatch_session_message,
    resolve_program_path,
)


def _fake_engine(tmp_path: Path, *, exit_code: int = 0, hang: bool = False) -> Path:
    engine = tmp_path / "fake-bbcsdl"
    if hang:
        body = "#!/usr/bin/env python3\nimport time\ntime.sleep(60)\n"
    elif exit_code:
        body = (
            "#!/usr/bin/env python3\nimport sys\n"
            "print('STARTING', flush=True)\n"
            f"sys.exit({exit_code})\n"
        )
    else:
        body = (
            "#!/usr/bin/env python3\n"
            "import os, sys\n"
            "print('READY cwd=' + os.getcwd() + ' lib=' + os.environ.get('UCODE_BBCLIB', ''), flush=True)\n"
            "for line in sys.stdin:\n"
            "    print('OUT:' + line.rstrip('\\r\\n'), flush=True)\n"
        )
    engine.write_text(body, encoding="utf-8")
    engine.chmod(engine.stat().st_mode | stat.S_IXUSR)
    return engine


@pytest.fixture()
def sdl_engine(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    engine = _fake_engine(tmp_path)
    monkeypatch.setattr(session_runtime, "resolve_bbcsdl_executable", lambda env=None: engine)
    return engine


async def _drain_until(queue, predicate, timeout: float = 3.0):
    seen = []

    async def _collect():
        while True:
            msg = await queue.get()
            seen.append(msg)
            if predicate(msg):
                return msg

    msg = await asyncio.wait_for(_collect(), timeout=timeout)
    return msg, seen


def test_program_outside_roots_rejected(tmp_path: Path) -> None:
    outside = tmp_path / "evil.bbc"
    outside.write_text("PRINT 1\n", encoding="utf-8")
    (tmp_path / "programs").mkdir()
    with pytest.raises(ValueError, match="outside the allowed roots"):
        resolve_program_path(str(outside), (tmp_path / "programs",))


def test_program_traversal_rejected(tmp_path: Path) -> None:
    inside = tmp_path / "programs" / "ok.bbc"
    inside.parent.mkdir()
    inside.write_text("PRINT 1\n", encoding="utf-8")
    traversal = inside.parent / ".." / "evil.bbc"
    traversal.resolve().write_text("PRINT 2\n", encoding="utf-8")
    with pytest.raises(ValueError, match="outside the allowed roots"):
        resolve_program_path(str(traversal), (inside.parent,))


def test_program_inside_root_accepted(tmp_path: Path) -> None:
    program = tmp_path / "programs" / "ok.bbc"
    program.parent.mkdir()
    program.write_bytes(b"\x00tokenised")
    assert resolve_program_path(str(program), (tmp_path / "programs",)) == program.resolve()


def test_dimensions_bool_and_out_of_range_rejected() -> None:
    async def exercise() -> None:
        session, replies = await dispatch_session_message(
            {"protocol": PROTOCOL, "type": "start", "session": "bbcsdl",
             "engine": "sdl", "cols": True, "rows": 25},
            None, asyncio.Queue(),
        )
        assert replies[0]["code"] == "invalid_message"
        _, replies = await dispatch_session_message(
            {"protocol": PROTOCOL, "type": "start", "session": "bbcsdl",
             "engine": "sdl", "cols": 40, "rows": 513},
            session, asyncio.Queue(),
        )
        assert replies[0]["code"] == "invalid_message"

    asyncio.run(exercise())


def test_sdl_full_lifecycle_through_protocol(tmp_path: Path, sdl_engine: Path) -> None:
    async def exercise() -> None:
        queue: asyncio.Queue[dict] = asyncio.Queue()
        session = BBCSDLProcessSession(queue, program_roots=(tmp_path,), stop_timeout=2)
        session, replies = await dispatch_session_message(
            {"protocol": PROTOCOL, "type": "start", "session": "bbcsdl", "engine": "sdl"},
            session, queue,
        )
        assert replies[0]["state"] == "running"
        assert replies[0]["engine"] == "sdl"
        _, seen = await _drain_until(queue, lambda m: "READY" in str(m.get("data", "")))
        assert any("READY" in str(m.get("data", "")) for m in seen)

        session, replies = await dispatch_session_message(
            {"protocol": PROTOCOL, "type": "input", "channel": "keyboard", "data": "PRINT 42\n"},
            session, queue,
        )
        assert replies == []
        await _drain_until(queue, lambda m: "OUT:PRINT 42" in str(m.get("data", "")))

        session, replies = await dispatch_session_message(
            {"protocol": PROTOCOL, "type": "status"}, session, queue,
        )
        assert replies[0]["engine"] == "sdl"
        assert replies[0]["capabilities"]["frame"] is False

        session, replies = await dispatch_session_message(
            {"protocol": PROTOCOL, "type": "stop"}, session, queue,
        )
        assert replies[0]["state"] == "stopped"
        assert session.reader_task is None  # type: ignore[union-attr]
        session, replies = await dispatch_session_message(
            {"protocol": PROTOCOL, "type": "stop"}, session, queue,
        )
        assert replies[0]["state"] == "stopped"

    asyncio.run(exercise())


def test_sdl_nonzero_exit_reports_error_state(tmp_path: Path, monkeypatch) -> None:
    engine = _fake_engine(tmp_path, exit_code=3)
    monkeypatch.setattr(session_runtime, "resolve_bbcsdl_executable", lambda env=None: engine)

    async def exercise() -> None:
        queue: asyncio.Queue[dict] = asyncio.Queue()
        session = BBCSDLProcessSession(queue, program_roots=(tmp_path,), stop_timeout=2)
        session, _ = await dispatch_session_message(
            {"protocol": PROTOCOL, "type": "start", "session": "bbcsdl", "engine": "sdl"},
            session, queue,
        )
        msg, _ = await _drain_until(
            queue, lambda m: m.get("type") == "state" and m.get("state") == "error"
        )
        assert msg.get("returncode") == 3
        assert session.status()["state"] == "error"
        assert session.status()["returncode"] == 3

    asyncio.run(exercise())


def test_sdl_hanging_engine_stopped_within_timeout(tmp_path: Path, monkeypatch) -> None:
    engine = _fake_engine(tmp_path, hang=True)
    monkeypatch.setattr(session_runtime, "resolve_bbcsdl_executable", lambda env=None: engine)

    async def exercise() -> None:
        queue: asyncio.Queue[dict] = asyncio.Queue()
        session = BBCSDLProcessSession(
            queue, program_roots=(tmp_path,), stop_timeout=0.5, startup_timeout=2,
        )
        session, replies = await dispatch_session_message(
            {"protocol": PROTOCOL, "type": "start", "session": "bbcsdl", "engine": "sdl"},
            session, queue,
        )
        assert replies[0]["state"] == "running"
        session, replies = await asyncio.wait_for(
            dispatch_session_message(
                {"protocol": PROTOCOL, "type": "stop"}, session, queue,
            ),
            timeout=5,
        )
        assert replies[0]["state"] == "stopped"
        assert session.returncode is not None  # type: ignore[union-attr]

    asyncio.run(exercise())



def test_sdl_library_mount_carries_cwd_and_env(tmp_path: Path, sdl_engine: Path) -> None:
    async def exercise() -> None:
        libdir = tmp_path / "libraries"
        libdir.mkdir()
        queue: asyncio.Queue[dict] = asyncio.Queue()
        session = BBCSDLProcessSession(
            queue, program_roots=(tmp_path,), stop_timeout=2, library_dir=libdir,
        )
        session, replies = await dispatch_session_message(
            {"protocol": PROTOCOL, "type": "start", "session": "bbcsdl", "engine": "sdl"},
            session, queue,
        )
        assert replies[0]["libraryDir"] == str(libdir)
        _, seen = await _drain_until(queue, lambda m: "READY" in str(m.get("data", "")))
        ready = next(m["data"] for m in seen if "READY" in str(m.get("data", "")))
        assert f"cwd={libdir.resolve()}" in ready
        assert f"lib={libdir}" in ready
        await session.stop()

    asyncio.run(exercise())


def test_sdl_requires_libraries_without_bundle_is_unavailable(
    tmp_path: Path, sdl_engine: Path, monkeypatch
) -> None:
    monkeypatch.setattr(session_runtime, "resolve_bbcsdl_library_dir", lambda env=None: None)

    async def exercise() -> None:
        queue: asyncio.Queue[dict] = asyncio.Queue()
        session = BBCSDLProcessSession(queue, program_roots=(tmp_path,), stop_timeout=2)
        _, replies = await dispatch_session_message(
            {
                "protocol": PROTOCOL, "type": "start", "session": "bbcsdl",
                "engine": "sdl", "requiresLibraries": True,
            },
            session, queue,
        )
        codes = [r.get("code") for r in replies]
        states = [r.get("state") for r in replies if r.get("type") == "state"]
        assert "source_loader_unavailable" in codes
        assert "unavailable" in states

    asyncio.run(exercise())


def test_sdl_program_outside_root_rejected_through_protocol(
    tmp_path: Path, sdl_engine: Path
) -> None:
    outside = tmp_path / "outside.bbc"
    outside.write_text("PRINT 1\n", encoding="utf-8")
    allowed_root = tmp_path / "programs"
    allowed_root.mkdir()

    async def exercise() -> None:
        queue: asyncio.Queue[dict] = asyncio.Queue()
        session = BBCSDLProcessSession(queue, program_roots=(allowed_root,), stop_timeout=2)
        _, replies = await dispatch_session_message(
            {
                "protocol": PROTOCOL, "type": "start", "session": "bbcsdl",
                "engine": "sdl", "program": str(outside),
            },
            session, queue,
        )
        assert replies[0]["code"] == "invalid_message"

    asyncio.run(exercise())

