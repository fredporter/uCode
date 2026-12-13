"""Sprint B0 standalone Terminal host: composition and socket contract.

The server must mount the unified shell PTY route alongside the demo
statics with no developer-only environment wiring: a bare ``build_terminal_app``
serves ``/api/terminal/runtime/ws`` (shell-first, ``basicAvailable`` reported
in ``ready``) plus ``/api/ucode/info`` and ``/api/ucode/depot``.
"""

from __future__ import annotations

import asyncio
import shutil
from pathlib import Path

import pytest

from ucode_runtime import terminal_server


def _host_shell() -> str | None:
    return "bash" if shutil.which("bash") else ("zsh" if shutil.which("zsh") else None)


def _clear_sessions() -> None:
    from ucode_runtime.interpreter_session import interpreter_sessions

    sessions = dict(interpreter_sessions.sessions())
    for session_id in sessions:
        asyncio.run(interpreter_sessions.stop(session_id))


def test_terminal_app_composes_terminal_info_and_depot_routes(tmp_path: Path) -> None:
    demo = tmp_path / "demo"
    demo.mkdir()
    (demo / "index.html").write_text("<h1>demo</h1>", encoding="utf-8")
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.global.js").write_text("// bundle\n", encoding="utf-8")

    app = terminal_server.build_terminal_app(demo_dir=demo, dist_dir=dist)
    paths = {route.resource.canonical for route in app.router.routes()}
    assert "/api/terminal/runtime/ws" in paths
    assert "/api/ucode/info" in paths
    assert "/api/ucode/depot" in paths
    assert any(str(path).startswith("/demo") for path in paths)
    assert any(str(path).startswith("/dist") for path in paths)
    assert "/" in paths


def test_terminal_app_without_frontend_still_mounts_socket(monkeypatch) -> None:
    """A checkout with no built frontend serves the PTY route, not a crash."""
    app = terminal_server.build_terminal_app(
        demo_dir="/nonexistent-demo-dir-xyz", dist_dir="/nonexistent-dist-dir-xyz"
    )
    paths = {route.resource.canonical for route in app.router.routes()}
    assert "/api/terminal/runtime/ws" in paths
    assert not any(str(path).startswith("/demo") for path in paths)


def test_terminal_server_ws_shell_basic_shell_with_fake_engine(tmp_path: Path, monkeypatch) -> None:
    """The B0 sequence over the standalone app's real socket (fake engine)."""
    import ucode_runtime.terminal_runtime as runtime
    from aiohttp.test_utils import TestClient, TestServer

    shell = _host_shell()
    if shell is None:
        pytest.skip("no bash/zsh on this host")
    engine = tmp_path / "bbcbasic"
    engine.write_text(
        "#!/bin/sh\n"
        "echo FAKE_BASIC_ENGINE\n"
        'printf "BBC BASIC for Test\\n> "\n'
        "while read line; do\n"
        '  if [ "$line" = QUIT ]; then echo FAKE_SHELL_BACK; break; fi\n'
        '  echo "RUN:$line"\n'
        "done\n",
        encoding="utf-8",
    )
    engine.chmod(0o755)
    monkeypatch.setattr(runtime, "resolve_terminal_basic_command", lambda: engine)
    monkeypatch.setattr(runtime, "DEFAULT_SHELL", shell)

    async def exercise() -> None:
        app = terminal_server.build_terminal_app(
            demo_dir="/nonexistent-demo-dir-xyz", dist_dir="/nonexistent-dist-dir-xyz"
        )
        client = TestClient(TestServer(app))
        await client.start_server()
        try:
            async def read_until(ws, needle: str, timeout: float = 8.0) -> str:
                seen = ""
                deadline = asyncio.get_running_loop().time() + timeout
                while needle not in seen:
                    remaining = deadline - asyncio.get_running_loop().time()
                    if remaining <= 0:
                        raise TimeoutError(f"timed out waiting for {needle!r}; saw {seen!r}")
                    msg = await ws.receive_json(timeout=remaining)
                    if msg.get("type") == "output":
                        seen += str(msg.get("data", ""))

            async with client.ws_connect("/api/terminal/runtime/ws?session=session-b0-0001") as ws:
                ready = await ws.receive_json(timeout=8)
                assert ready["type"] == "ready"
                assert ready["basicAvailable"] is True
                await ws.send_json({"type": "input", "data": "printf 'UCODE_B0_SHELL\\n'\r"})
                await read_until(ws, "UCODE_B0_SHELL")
                await ws.send_json({"type": "input", "data": "basic\r"})
                await read_until(ws, "BBC BASIC for")
                await ws.send_json({"type": "input", "data": "PRINT 6*7\r"})
                await read_until(ws, "RUN:PRINT 6*7")
                await ws.send_json({"type": "input", "data": "QUIT\r"})
                await read_until(ws, "FAKE_SHELL_BACK")
                await ws.send_json({"type": "input", "data": "printf 'UCODE_B0_BACK\\n'\r"})
                await read_until(ws, "UCODE_B0_BACK")
        finally:
            await client.close()

    try:
        asyncio.run(exercise())
    finally:
        _clear_sessions()


def test_terminal_server_env_port(monkeypatch) -> None:
    monkeypatch.setenv("UCODE_TERMINAL_PORT", "9999")
    assert terminal_server._env_port() == 9999
    monkeypatch.setenv("UCODE_TERMINAL_PORT", "not-a-number")
    assert terminal_server._env_port() == terminal_server.DEFAULT_PORT


def test_terminal_server_main_rejects_out_of_range_port() -> None:
    with pytest.raises(SystemExit):
        terminal_server.main(["--port", "99999"])
