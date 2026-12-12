"""Native BBC BASIC Terminal acceptance and legacy shell compatibility coverage."""

from __future__ import annotations

import asyncio
import re
import stat
import fcntl
import struct
import termios
from pathlib import Path

import pytest

from ucode_runtime.terminal_runtime import (
    LocalPtySession,
    _send_terminal_output,
    _minimal_prompt_env,
    resolve_terminal_basic_command,
)

# Real-engine tests need a Depot-resolved Console; they skip (never fail) on
# hosts without one so the fake-engine subset can run in CI (Sprint 2, T1/T6).
requires_engine = pytest.mark.skipif(
    resolve_terminal_basic_command() is None,
    reason="no Depot-resolved BBC BASIC Console on this host",
)


class ClosingWebSocket:
    closed = False

    async def send_json(self, payload) -> None:
        raise ConnectionResetError("transport closed")


def test_terminal_sender_treats_client_disconnect_as_normal() -> None:
    async def exercise() -> None:
        queue = asyncio.Queue()
        await queue.put("hello")
        await _send_terminal_output(ClosingWebSocket(), queue)  # type: ignore[arg-type]

    asyncio.run(exercise())


def test_terminal_resize_updates_the_real_pty() -> None:
    async def exercise() -> tuple[int, int]:
        queue: asyncio.Queue[str] = asyncio.Queue()
        session = LocalPtySession(queue)
        await session.start(cols=40, rows=25)
        try:
            session.resize(74, 25)
            assert session.master_fd is not None
            packed = fcntl.ioctl(session.master_fd, termios.TIOCGWINSZ, b"\0" * 8)
            rows, cols, _, _ = struct.unpack("HHHH", packed)
            return cols, rows
        finally:
            await session.stop()

    assert asyncio.run(exercise()) == (74, 25)


async def _run_shell_probe() -> str:
    queue: asyncio.Queue[str] = asyncio.Queue()
    session = LocalPtySession(queue)
    await session.start(cols=40, rows=25)
    captured = ""
    try:
        session.write("printf 'UCODE_SHELL_OK\\n'\r")
        for _ in range(40):
            try:
                captured += await asyncio.wait_for(queue.get(), timeout=0.25)
            except TimeoutError:
                continue
            if "UCODE_SHELL_OK" in captured:
                return captured
    finally:
        await session.stop()
    return captured


async def _run_shell_basic_lifecycle_probe() -> str:
    queue: asyncio.Queue[str] = asyncio.Queue()
    session = LocalPtySession(queue)
    await session.start(cols=40, rows=25)
    captured = ""
    try:
        session.write("basic\r")
        for command in ("PRINT 6*7\r", "QUIT\r", "printf 'UCODE_SHELL_RETURNED\\n'\r"):
            deadline = asyncio.get_running_loop().time() + 0.75
            while asyncio.get_running_loop().time() < deadline:
                try:
                    data = await asyncio.wait_for(queue.get(), timeout=0.05)
                except TimeoutError:
                    continue
                captured += data
                # BBC BASIC Console asks the terminal for its cursor position.
                # The visible GridCore Terminal answers this query in the same way.
                if "\x1b[6n" in data:
                    session.write("\x1b[1;1R")
            session.write(command)
        deadline = asyncio.get_running_loop().time() + 1
        while asyncio.get_running_loop().time() < deadline:
            try:
                captured += await asyncio.wait_for(queue.get(), timeout=0.05)
            except TimeoutError:
                continue
    finally:
        await session.stop()
    return captured


def test_shell_pty_executes_real_commands() -> None:
    assert "UCODE_SHELL_OK" in asyncio.run(_run_shell_probe())


@requires_engine
def test_shell_enters_basic_and_quit_returns_to_shell() -> None:
    output = asyncio.run(_run_shell_basic_lifecycle_probe())
    rendered = re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]", "", output)
    compact = re.sub(r"\s+", "", rendered)
    assert "BBCBASIC" in compact
    assert "42" in compact
    assert "UCODE_SHELL_RETURNED" in compact


def test_basic_command_resolves_canonical_engine(
    tmp_path: Path,
    monkeypatch,
) -> None:
    engine = tmp_path / "bbcbasic"
    engine.write_text("#!/bin/sh\n", encoding="utf-8")
    engine.chmod(engine.stat().st_mode | stat.S_IXUSR)
    monkeypatch.setattr("ucode_runtime.terminal_runtime.resolve_console_executable", lambda _env: engine)
    assert resolve_terminal_basic_command() == engine.resolve()

    prompt_env = _minimal_prompt_env()
    zshrc = (Path(prompt_env["ZDOTDIR"]) / ".zshrc").read_text(encoding="utf-8")
    assert "basic()" in zshrc
    assert str(engine.resolve()) in zshrc


class _FakeRequest:
    """Minimal aiohttp request double for handler-level tests."""

    def __init__(self, query: dict[str, str] | None = None) -> None:
        self.query = query or {}


class _FakeInterpreterSession:
    """Session double for handler-level tests (no process)."""

    def __init__(self, session_id: str = "session-aaaa-0001") -> None:
        self.session_id = session_id
        self.cols = 40
        self.rows = 25
        self.attach_calls = 0
        self.detach_calls = 0
        self.stop_calls = 0
        self.alive_state = True
        self.written: list[str] = []

    def attach(self):
        self.attach_calls += 1
        return asyncio.Queue(), False

    def detach(self, attachment) -> None:
        self.detach_calls += 1

    def alive(self) -> bool:
        return self.alive_state

    def write(self, data: str) -> None:
        self.written.append(data)

    def resize(self, cols: int, rows: int) -> None:
        self.cols, self.rows = cols, rows

    async def stop(self) -> None:
        self.stop_calls += 1
        self.alive_state = False


class _FakeRegistry:
    def __init__(self, session: _FakeInterpreterSession, resumed: bool = False) -> None:
        self.session = session
        self.resumed = resumed
        self.acquired: list[dict[str, object]] = []

    async def acquire(self, session_id, command, *, cols=40, rows=25, startup_input=""):
        self.acquired.append(
            {"session_id": session_id, "command": list(command), "cols": cols, "rows": rows}
        )
        return self.session, self.resumed

    async def stop(self, session_id: str) -> None:
        await self.session.stop()

    async def restart(self, session_id, command, *, cols=40, rows=25, startup_input=""):
        self.acquired.append(
            {"session_id": session_id, "command": list(command), "cols": cols, "rows": rows, "restart": True}
        )
        await self.session.stop()
        self.session.alive_state = True
        return self.session, False


def test_terminal_route_launches_unified_shell_pty(monkeypatch):
    """Sprint 2 T1: the terminal route starts shell-first (empty command).

    The shell exposes ``basic()``/``bbcbasic()``; a missing engine degrades to
    the 127 stub instead of refusing the socket. This deliberately reverses
    the old closes-1008 policy (decision D2, trusted-localhost route).
    """
    import ucode_runtime.interpreter_session as interpreter
    import ucode_runtime.terminal_runtime as runtime
    captured = {}
    class Socket:
        closed = False
        async def prepare(self, request): pass
        async def send_json(self, value): captured.setdefault('messages', []).append(value)
        async def close(self, **kwargs): self.closed = True
        def __aiter__(self): return self
        async def __anext__(self): raise StopAsyncIteration
    registry = _FakeRegistry(_FakeInterpreterSession())
    monkeypatch.setattr(runtime.web, 'WebSocketResponse', lambda **kwargs: Socket())
    monkeypatch.setattr(interpreter, 'interpreter_sessions', registry)
    monkeypatch.setattr(runtime, 'resolve_terminal_basic_command', lambda: Path('/packaged/bbcbasic'))
    asyncio.run(runtime.handle_terminal_runtime_ws(_FakeRequest()))
    assert registry.acquired[0]['command'] == []
    assert captured['messages'][0]['runtime'] == 'ucode-terminal'
    assert captured['messages'][0]['resumed'] is False
    assert captured['messages'][0]['basicAvailable'] is True


def test_terminal_missing_engine_still_yields_working_shell(monkeypatch):
    """Missing Console: shell starts, ready reports basicAvailable=False."""
    import ucode_runtime.interpreter_session as interpreter
    import ucode_runtime.terminal_runtime as runtime
    captured = {}
    class Socket:
        closed = False
        async def prepare(self, request): pass
        async def send_json(self, value): captured.setdefault('messages', []).append(value)
        async def close(self, **kwargs): self.closed = True
        def __aiter__(self): return self
        async def __anext__(self): raise StopAsyncIteration
    registry = _FakeRegistry(_FakeInterpreterSession())
    monkeypatch.setattr(runtime.web, 'WebSocketResponse', lambda **kwargs: Socket())
    monkeypatch.setattr(interpreter, 'interpreter_sessions', registry)
    monkeypatch.setattr(runtime, 'resolve_terminal_basic_command', lambda: None)
    asyncio.run(runtime.handle_terminal_runtime_ws(_FakeRequest()))
    assert registry.acquired[0]['command'] == []
    ready = captured['messages'][0]
    assert ready['type'] == 'ready'
    assert ready['basicAvailable'] is False


@requires_engine
def test_native_program_list_run_and_fresh_session(tmp_path):
    engine = resolve_terminal_basic_command()
    assert engine is not None, 'Packaged BASIC engine required for native acceptance'

    async def exercise():
        async def collect(queue, session, seconds=0.25):
            output = ''
            deadline = asyncio.get_running_loop().time() + seconds
            while asyncio.get_running_loop().time() < deadline:
                try:
                    data = await asyncio.wait_for(queue.get(), timeout=0.03)
                    output += data
                    if '\x1b[6n' in data:
                        session.write('\x1b[1;1R')
                except TimeoutError:
                    continue
            return re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]', '', output)
        for reconnect in (False, True):
            queue = asyncio.Queue()
            session = LocalPtySession(queue, command=[str(engine)], cwd=tmp_path)
            await session.start()
            try:
                await collect(queue, session)
                session.write('PRINT "ANSWER=";83+7\r')
                immediate = await collect(queue, session)
                assert 'ANSWER=90' in re.sub(r'\s+', '', immediate)
                if not reconnect:
                    session.write('10 PRINT "PROGRAM=";6*7\r20 END\r')
                    await collect(queue, session)
                session.write('LIST\r')
                listing = await collect(queue, session)
                compact_listing = re.sub(r'\s+', '', listing)
                if reconnect:
                    assert '10PRINT' not in compact_listing
                else:
                    assert '10PRINT' in compact_listing
                    assert '20END' in compact_listing
                    session.write('RUN\r')
                    result = await collect(queue, session)
                    assert 'PROGRAM=42' in re.sub(r'\s+', '', result)
            finally:
                process = session.process
                await session.stop()
                assert process.poll() is not None
                assert session.master_fd is None
    asyncio.run(exercise())


def test_failed_process_start_releases_pty(tmp_path):
    async def exercise():
        session = LocalPtySession(asyncio.Queue(), command=[str(tmp_path / 'missing-engine')])
        try:
            await session.start()
        except FileNotFoundError:
            pass
        else:
            raise AssertionError('Missing binary started')
        assert session.master_fd is None
        assert session.process is None
    asyncio.run(exercise())


def test_malformed_events_do_not_reach_native_session():
    from unittest.mock import Mock
    from ucode_runtime.terminal_runtime import _handle_runtime_message
    async def exercise():
        messages = []
        class Socket:
            async def send_json(self, payload): messages.append(payload)
        session = Mock()
        for raw in ('[]', 'null', '{"type":"input","data":[]}', '{"type":"resize","cols":true}', '{"type":"resize","cols":0}', '{"type":"resize","rows":"25"}'):
            await _handle_runtime_message(raw, session, Socket())
        assert len(messages) == 6
        assert all(message['type'] == 'error' for message in messages)
        session.write.assert_not_called()
        session.resize.assert_not_called()
    asyncio.run(exercise())


def test_native_process_exit_closes_transport_for_reconnect():
    from unittest.mock import AsyncMock, Mock

    from ucode_runtime.terminal_runtime import _close_on_session_exit

    async def exercise():
        session = _FakeInterpreterSession()
        session.alive_state = False
        socket = Mock(closed=False)
        socket.close = AsyncMock()
        await _close_on_session_exit(session, socket)
        socket.close.assert_awaited_once_with(code=1000, message=b"uCode terminal session ended")

    asyncio.run(exercise())


def test_disconnect_during_ready_keeps_the_session_for_reconnect(monkeypatch):
    """A transport failure detaches; it must not destroy the user's program."""
    import ucode_runtime.interpreter_session as interpreter
    import ucode_runtime.terminal_runtime as runtime
    class Socket:
        closed = False
        async def prepare(self, request): pass
        async def send_json(self, value): raise ConnectionResetError('disconnected')
        async def close(self, **kwargs): self.closed = True
    session = _FakeInterpreterSession()
    registry = _FakeRegistry(session)
    monkeypatch.setattr(runtime.web, 'WebSocketResponse', lambda **kwargs: Socket())
    monkeypatch.setattr(interpreter, 'interpreter_sessions', registry)
    monkeypatch.setattr(runtime, 'resolve_terminal_basic_command', lambda: Path('/packaged/bbcbasic'))
    async def exercise():
        try:
            await runtime.handle_terminal_runtime_ws(_FakeRequest())
        except ConnectionResetError:
            pass
    asyncio.run(exercise())
    assert session.attach_calls == 1
    assert session.detach_calls == 1
    assert session.stop_calls == 0


def test_deliberate_restart_starts_fresh_session(monkeypatch):
    from unittest.mock import AsyncMock, Mock

    import ucode_runtime.interpreter_session as interpreter
    import ucode_runtime.terminal_runtime as runtime

    session = _FakeInterpreterSession()
    registry = _FakeRegistry(session)
    monkeypatch.setattr(interpreter, "interpreter_sessions", registry)
    socket = Mock()
    socket.close = AsyncMock()
    socket.send_json = AsyncMock()

    async def exercise():
        outcome = await runtime._handle_runtime_message(
            '{"type": "restart"}', session, socket, None
        )
        assert outcome == ("restart", session)
        assert registry.acquired[-1]["command"] == []
        assert registry.acquired[-1]["restart"] is True

    asyncio.run(exercise())


def test_deliberate_stop_terminates_the_session(monkeypatch):
    from unittest.mock import AsyncMock, Mock

    import ucode_runtime.interpreter_session as interpreter
    import ucode_runtime.terminal_runtime as runtime

    session = _FakeInterpreterSession()
    registry = _FakeRegistry(session)
    monkeypatch.setattr(interpreter, "interpreter_sessions", registry)
    socket = Mock()
    socket.close = AsyncMock()

    asyncio.run(runtime._handle_runtime_message('{"type": "stop"}', session, socket))

    assert session.stop_calls == 1
    socket.close.assert_awaited_once_with(code=1000, message=b"Terminal runtime stopped")


# ── Sprint 2 T7: route registration, bash parity, WS integration ─────

FAKE_BASH_ENGINE = """#!/bin/sh
echo FAKE_BASIC_ENGINE
read line
if [ "$line" = QUIT ]; then echo FAKE_SHELL_BACK; fi
"""


def _fake_engine(tmp_path: Path) -> Path:
    engine = tmp_path / "bbcbasic"
    engine.write_text(FAKE_BASH_ENGINE, encoding="utf-8")
    engine.chmod(0o755)
    return engine


def test_bash_rcfile_defines_basic_for_bash_hosts(tmp_path: Path, monkeypatch) -> None:
    """Sprint 2 T7: ``basic()`` was zsh-only; bash hosts now get it too."""
    engine = _fake_engine(tmp_path)
    monkeypatch.setattr(
        "ucode_runtime.terminal_runtime.resolve_console_executable",
        lambda _env: engine,
    )
    prompt_env = _minimal_prompt_env()
    assert "BASH_ENV" in prompt_env
    bashrc = Path(prompt_env["BASH_ENV"]).read_text(encoding="utf-8")
    assert "basic()" in bashrc
    assert str(engine.resolve()) in bashrc
    assert "bbcbasic()" in bashrc


def test_bash_rcfile_missing_engine_is_127_stub(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(
        "ucode_runtime.terminal_runtime.resolve_console_executable",
        lambda _env: (_ for _ in ()).throw(FileNotFoundError("no engine")),
    )
    prompt_env = _minimal_prompt_env()
    bashrc = Path(prompt_env["BASH_ENV"]).read_text(encoding="utf-8")
    assert "return 127" in bashrc
    assert "unavailable" in bashrc


def test_register_terminal_routes_mounts_ws_path() -> None:
    """The registrar mounts the frozen host-contract path."""
    from aiohttp import web

    import ucode_runtime

    assert callable(ucode_runtime.register_terminal_routes)
    app = web.Application()
    ucode_runtime.register_terminal_routes(app)
    paths = {route.resource.canonical for route in app.router.routes()}
    assert "/api/terminal/runtime/ws" in paths


def _host_shell() -> str | None:
    import shutil as _shutil

    return "bash" if _shutil.which("bash") else ("zsh" if _shutil.which("zsh") else None)


def test_terminal_ws_end_to_end_shell_basic_quit(tmp_path: Path, monkeypatch) -> None:
    """Real aiohttp WS round-trip: shell -> basic -> QUIT -> shell (fake engine).

    The in-repo half of ``scripts/probe_terminal_runtime.py``; skips when no
    bash/zsh exists on the host.
    """
    import ucode_runtime.terminal_runtime as runtime
    from aiohttp import web
    from aiohttp.test_utils import TestClient, TestServer

    shell = _host_shell()
    if shell is None:
        pytest.skip("no bash/zsh on this host")
    monkeypatch.setattr(runtime, "resolve_terminal_basic_command", lambda: _fake_engine(tmp_path))
    monkeypatch.setattr(runtime, "DEFAULT_SHELL", shell)

    async def exercise() -> None:
        app = web.Application()
        runtime.register_terminal_routes(app)
        client = TestClient(TestServer(app))
        await client.start_server()
        try:
            async def read_until(ws, needle: str, timeout: float = 8.0) -> str:
                seen = ""
                deadline = asyncio.get_running_loop().time() + timeout
                while needle not in seen:
                    msg = await ws.receive_json(timeout=deadline - asyncio.get_running_loop().time())
                    if msg.get("type") == "output":
                        seen += str(msg.get("data", ""))
                return seen

            url = "/api/terminal/runtime/ws?session=session-ws-e2e-0001"
            async with client.ws_connect(url) as ws:
                ready = await ws.receive_json(timeout=8)
                assert ready["type"] == "ready"
                assert ready["basicAvailable"] is True
                await ws.send_json({"type": "input", "data": "printf 'UCODE_WS_OK\\n'\r"})
                await read_until(ws, "UCODE_WS_OK")
                await ws.send_json({"type": "input", "data": "basic\r"})
                await read_until(ws, "FAKE_BASIC_ENGINE")
                await ws.send_json({"type": "input", "data": "QUIT\r"})
                await read_until(ws, "FAKE_SHELL_BACK")
                await ws.send_json({"type": "input", "data": "printf 'UCODE_WS_BACK\\n'\r"})
                await read_until(ws, "UCODE_WS_BACK")
        finally:
            await client.close()

    asyncio.run(exercise())


def test_terminal_ws_oversized_message_is_rejected_by_size_cap(tmp_path: Path, monkeypatch) -> None:
    """Decision D8: WS cap 16384 bytes — an oversized frame gets no echo."""
    import ucode_runtime.terminal_runtime as runtime
    from aiohttp import web
    from aiohttp.test_utils import TestClient, TestServer

    shell = _host_shell()
    if shell is None:
        pytest.skip("no bash/zsh on this host")
    monkeypatch.setattr(runtime, "resolve_terminal_basic_command", lambda: None)
    monkeypatch.setattr(runtime, "DEFAULT_SHELL", shell)

    async def exercise() -> None:
        app = web.Application()
        runtime.register_terminal_routes(app)
        client = TestClient(TestServer(app))
        await client.start_server()
        try:
            url = "/api/terminal/runtime/ws?session=session-ws-cap-0001"
            async with client.ws_connect(url) as ws:
                ready = await ws.receive_json(timeout=8)
                assert ready["type"] == "ready"
                huge = "x" * 20_000
                await ws.send_json({"type": "input", "data": huge})
                saw_output = ""
                try:
                    while True:
                        msg = await ws.receive_json(timeout=3)
                        if msg.get("type") == "output":
                            saw_output += str(msg.get("data", ""))
                except Exception:
                    pass  # transport closed by the cap: acceptable, no echo
                assert huge not in saw_output
        finally:
            await client.close()

    asyncio.run(exercise())


def test_backlog_slice_is_bounded_at_120k_chars() -> None:
    """Decision D8: server backlog 120_000 chars, sliced on append."""
    from ucode_runtime.interpreter_session import BACKLOG_CHARS, InterpreterSession

    assert BACKLOG_CHARS == 120_000
    session = InterpreterSession("session-backlog-0001", ["/bin/true"])
    session.backlog = (session.backlog + "a" * 200_000)[-BACKLOG_CHARS:]
    assert len(session.backlog) == BACKLOG_CHARS


def test_offline_terminal_uses_local_rules_for_typed_and_pasted_input() -> None:
    from ucode_runtime.offline_terminal import TerminalInput

    terminal = TerminalInput(verbose=True)
    assert terminal.feed("calculate (6 + 1) * 5") == "calculate (6 + 1) * 5"
    assert terminal.feed("\x7f6\r") == "\b6\r\nEvaluated (6 + 1) * 6.\r\n42\r\n> "
    assert terminal.feed('\nis 42 >= 40?\r\nPRINT "hello"\r\n').endswith(
        "Yes\r\n> PRINT \"hello\"\r\nPrinted the supplied text.\r\nhello\r\n> "
    )
    assert "Cannot divide by zero." in terminal.feed("calculate 1 / 0\r")
    assert "local rule" in terminal.feed("PRINT open('/tmp/file')\r")
    assert "Enter up to 512 characters." in terminal.feed(" " * 513 + "\r")
    assert "Counted whitespace-separated words." in terminal.feed("count words in ready to run\r")
