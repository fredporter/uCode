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

# A stand-in shell: echoes each line and provides a fake `basic` whose output
# must stay in the same PTY stream (shell -> basic -> QUIT -> shell).
FAKE_SHELL = """#!/usr/bin/env python3
import sys

print("SHELL_READY", flush=True)
in_basic = False
lines = iter(sys.stdin)
for line in lines:
    cmd = line.strip()
    if in_basic:
        if cmd == "PRINT 6*7":
            print("42", flush=True)
        elif cmd == "QUIT":
            in_basic = False
            print("SHELL_RETURNED", flush=True)
        continue
    if cmd == "basic":
        in_basic = True
        print("BBCBASIC", flush=True)
    elif cmd == "printf 'UCODE_SHELL_OK'":
        print("UCODE_SHELL_OK", flush=True)
    else:
        print("S:" + cmd, flush=True)
"""

SESSION_A = "session-aaaa-0001"
SESSION_B = "session-bbbb-0002"


def _fake_interpreter(tmp_path: Path) -> Path:
    script = tmp_path / "fake-interpreter"
    script.write_text(FAKE_INTERPRETER, encoding="utf-8")
    script.chmod(0o755)
    return script


def _fake_shell(tmp_path: Path) -> Path:
    script = tmp_path / "fake-shell"
    script.write_text(FAKE_SHELL, encoding="utf-8")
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


def test_shell_first_session_ignores_startup_input(tmp_path: Path, monkeypatch) -> None:
    """Empty command = shell-first; interpreter startup input is suppressed.

    ``LocalPtySession`` with no command starts ``$SHELL``; point SHELL at the
    fake shell so the test needs no real zsh/engine. The fake shell proves the
    shell -> basic -> PRINT -> QUIT -> shell sequence in one PTY stream.
    """
    # DEFAULT_SHELL is resolved at import time; patch the module constant.
    monkeypatch.setattr(
        "ucode_runtime.terminal_runtime.DEFAULT_SHELL", str(_fake_shell(tmp_path))
    )

    async def exercise() -> None:
        registry = InterpreterSessionRegistry(idle_seconds=60, reap_interval=0.05)
        try:
            session, resumed = await registry.acquire(
                SESSION_A, [], startup_input="*LOWERCASE ON\r"
            )
            assert resumed is False
            assert session.is_shell is True
            assert session.command == []
            assert session._startup_input == ""  # noqa: SLF001 - shell suppression
            attachment, _ = session.attach()
            await _read_until(attachment, "SHELL_READY")
            session.write("basic\r")
            await _read_until(attachment, "BBCBASIC")
            session.write("PRINT 6*7\r")
            await _read_until(attachment, "42")
            session.write("QUIT\r")
            await _read_until(attachment, "SHELL_RETURNED")
            session.write("printf 'UCODE_SHELL_OK'\r")
            await _read_until(attachment, "UCODE_SHELL_OK")
            session.detach(attachment)
        finally:
            await registry.close()

    asyncio.run(exercise())


def test_explicit_command_is_not_a_shell(tmp_path: Path) -> None:
    command = [str(_fake_shell(tmp_path))]

    async def exercise() -> None:
        registry = InterpreterSessionRegistry(idle_seconds=60, reap_interval=0.05)
        try:
            session, _ = await registry.acquire(SESSION_A, command)
            assert session.is_shell is False
            attachment, _ = session.attach()
            await _read_until(attachment, "SHELL_READY")
        finally:
            await registry.close()

    asyncio.run(exercise())


def test_restart_discards_backlog_and_starts_fresh(tmp_path: Path) -> None:
    command = [str(_fake_interpreter(tmp_path))]

    async def exercise() -> None:
        registry = InterpreterSessionRegistry(idle_seconds=60, reap_interval=0.05)
        try:
            session, _ = await registry.acquire(SESSION_A, command)
            attachment, _ = session.attach()
            await _read_until(attachment, "READY")
            session.write("VARIABLE_BEFORE_RESTART\r")
            await _read_until(attachment, "E:VARIABLE_BEFORE_RESTART")
            first_pid = session._pty.process.pid  # noqa: SLF001
            session.detach(attachment)

            fresh, resumed = await registry.restart(SESSION_A, command)
            assert resumed is False
            assert fresh is not session
            assert fresh.backlog == ""
            assert fresh._pty.process.pid != first_pid  # noqa: SLF001
            assert session.alive() is False
        finally:
            await registry.close()

    asyncio.run(exercise())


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
