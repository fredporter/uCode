"""Persistent interpreter sessions (Sprint 1, S1-1).

The console PTY must outlive one WebSocket transport so a refresh or tab switch
does not destroy the user's numbered program. These tests drive the session
layer directly with a deterministic fake interpreter; the browser test covers
the transport plumbing.
"""

from __future__ import annotations

import asyncio
from pathlib import Path

from ucode_runtime.interpreter_session import (
    InterpreterSessionRegistry,
    is_valid_session_id,
    new_session_id,
)

FAKE_INTERPRETER = """#!/usr/bin/env python3
import sys

print("READY", flush=True)
for line in sys.stdin:
    print("E:" + line.rstrip("\\r\\n"), flush=True)
"""

SESSION_A = "session-aaaa-0001"
SESSION_B = "session-bbbb-0002"


def _fake_interpreter(tmp_path: Path) -> Path:
    script = tmp_path / "fake-interpreter"
    script.write_text(FAKE_INTERPRETER, encoding="utf-8")
    script.chmod(0o755)
    return script


async def _read_until(queue: asyncio.Queue[str], needle: str, timeout: float = 5.0) -> str:
    seen = ""
    deadline = asyncio.get_running_loop().time() + timeout
    while needle not in seen:
        remaining = deadline - asyncio.get_running_loop().time()
        if remaining <= 0:
            raise AssertionError(f"timed out waiting for {needle!r}; saw {seen!r}")
        seen += await asyncio.wait_for(queue.get(), timeout=remaining)
    return seen


def test_session_id_validation() -> None:
    assert is_valid_session_id(SESSION_A)
    assert is_valid_session_id(new_session_id())
    assert not is_valid_session_id("short")
    assert not is_valid_session_id("../../etc/passwd")
    assert not is_valid_session_id(None)
    assert not is_valid_session_id("has spaces in it")


def test_detached_session_keeps_the_program_and_replays_it(tmp_path: Path) -> None:
    command = [str(_fake_interpreter(tmp_path))]

    async def exercise() -> None:
        registry = InterpreterSessionRegistry(idle_seconds=60, reap_interval=0.05)
        try:
            session, resumed = await registry.acquire(SESSION_A, command)
            assert resumed is False
            assert session.alive()
            process_id = session._pty.process.pid  # noqa: SLF001 - identity check

            attachment, replayed = session.attach()
            assert replayed is False
            await _read_until(attachment, "READY")
            session.write('10 PRINT "PERSIST"\r')
            await _read_until(attachment, "E:10 PRINT")

            # The transport goes away; the interpreter must not.
            session.detach(attachment)
            await asyncio.sleep(0.1)
            assert session.alive()

            resumed_session, resumed = await registry.acquire(SESSION_A, command)
            assert resumed is True
            assert resumed_session is session
            assert resumed_session._pty.process.pid == process_id  # noqa: SLF001

            replay_attachment, replayed = session.attach()
            assert replayed is True
            backlog = await _read_until(replay_attachment, "E:10 PRINT")
            assert "READY" in backlog

            session.write("LIST\r")
            await _read_until(replay_attachment, "E:LIST")
        finally:
            await registry.close()

    asyncio.run(exercise())


def test_two_session_ids_are_two_interpreters(tmp_path: Path) -> None:
    command = [str(_fake_interpreter(tmp_path))]

    async def exercise() -> None:
        registry = InterpreterSessionRegistry(idle_seconds=60, reap_interval=0.05)
        try:
            first, _ = await registry.acquire(SESSION_A, command)
            second, _ = await registry.acquire(SESSION_B, command)
            assert first is not second
            assert first._pty.process.pid != second._pty.process.pid  # noqa: SLF001
            assert set(registry.sessions()) == {SESSION_A, SESSION_B}
        finally:
            await registry.close()

    asyncio.run(exercise())


def test_idle_detached_sessions_are_reaped(tmp_path: Path) -> None:
    command = [str(_fake_interpreter(tmp_path))]

    async def exercise() -> list[str]:
        registry = InterpreterSessionRegistry(
            idle_seconds=0.2, reap_interval=0.05, auto_reap=False
        )
        try:
            session, _ = await registry.acquire(SESSION_A, command)
            attachment, _ = session.attach()
            await _read_until(attachment, "READY")
            session.detach(attachment)
            await asyncio.sleep(0.3)
            stopped = await registry.reap()
            assert session.alive() is False
            return stopped
        finally:
            await registry.close()

    assert asyncio.run(exercise()) == [SESSION_A]


def test_explicit_stop_terminates_and_forgets_the_session(tmp_path: Path) -> None:
    command = [str(_fake_interpreter(tmp_path))]

    async def exercise() -> None:
        registry = InterpreterSessionRegistry(idle_seconds=60, reap_interval=0.05)
        try:
            session, _ = await registry.acquire(SESSION_A, command)
            attachment, _ = session.attach()
            await _read_until(attachment, "READY")
            session.detach(attachment)
            await registry.stop(SESSION_A)
            assert session.alive() is False
            assert registry.sessions() == {}
            assert await registry.acquire(SESSION_A, command) and True
        finally:
            await registry.close()

    asyncio.run(exercise())
