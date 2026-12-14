"""Runtime-backed terminal WebSocket for uCode surfaces."""

from __future__ import annotations

import asyncio
import fcntl
import json
import os
import pty
import shlex
import signal
import struct
import subprocess
import tempfile
import termios
from pathlib import Path
from typing import Any, Mapping, Sequence

from aiohttp import WSMsgType, web

from .basic_depot import resolve_console_executable
from .prompt_ownership import PromptOwnership

# Sprint 2 D3: intentional pre-resize winsize. The live client default is
# the square-register 16:9 surface (48x27, gridcore DEFAULT_TERMINAL_COLS/
# ROWS); the first client `resize` message drives the PTY to the surface
# geometry, so these 40x25 values only size the PTY before that lands.
DEFAULT_COLS = 40
DEFAULT_ROWS = 25
DEFAULT_SHELL = os.environ.get("SHELL", "/bin/zsh")
REPO_ROOT = Path(__file__).resolve().parents[1]
# Matches offline_terminal's cap; the terminal route forwards raw bytes, so an
# oversized message is rejected by aiohttp before it reaches the handler.
MAX_WS_MESSAGE_SIZE = 16_384


def resolve_terminal_basic_command(env: dict[str, str] | None = None) -> Path | None:
    """Find the BBC BASIC Console executable exposed as `basic` in the PTY."""
    try:
        return resolve_console_executable(env)
    except FileNotFoundError:
        return None


def _minimal_prompt_env() -> dict[str, str]:
    """Environment overrides that render a single-character prompt (no path).

    zsh reads PROMPT from its startup file, so point ZDOTDIR at a minimal
    .zshrc. PS1 covers bash and other Bourne-style shells, and BASH_ENV
    defines ``basic``/``bbcbasic`` for bash too (non-interactive bash sources
    BASH_ENV; interactive bash inherits the functions from the parent shell
    environment only via BASH_ENV startups, so hosts running bash gain the
    same unified-PTY entry point instead of a missing ``basic`` command).

    Sprint 2 T7: bash parity for the zsh-only ``basic()`` definition. The
    stub (engine absent) prints to stderr and returns 127 in both dialects.
    """
    zsh_dir = Path(tempfile.gettempdir()) / "ucode-shell"
    zsh_dir.mkdir(parents=True, exist_ok=True)
    rc_file = zsh_dir / ".zshrc"
    bash_rc_file = zsh_dir / "basic.bashrc"
    basic_command = resolve_terminal_basic_command()
    if basic_command:
        quoted_command = shlex.quote(str(basic_command))
        basic_function = (
            f"basic() {{ command {quoted_command} \"$@\" }}\n"
            'bbcbasic() { basic "$@" }\n'
        )
        bash_basic_function = (
            f"basic() {{ command {quoted_command} \"$@\"; }}\n"
            'bbcbasic() { basic "$@"; }\n'
        )
    else:
        basic_function = (
            "basic() { print -u2 'BBC BASIC Console is unavailable; "
            "verify the interpreter in Depot'; return 127 }\n"
            'bbcbasic() { basic "$@" }\n'
        )
        bash_basic_function = (
            "basic() { echo 'BBC BASIC Console is unavailable; "
            "verify the interpreter in Depot' >&2; return 127; }\n"
            'bbcbasic() { basic "$@"; }\n'
        )
    rc_file.write_text(
        'PROMPT="> " RPROMPT=""\n' + basic_function,
        encoding="utf-8",
    )
    bash_rc_file.write_text(bash_basic_function, encoding="utf-8")
    return {"ZDOTDIR": str(zsh_dir), "PS1": "> ", "BASH_ENV": str(bash_rc_file)}


class LocalPtySession:
    def __init__(
        self,
        output_queue: asyncio.Queue[str],
        command: Sequence[str] | None = None,
        cwd: Path | None = None,
        env_overrides: Mapping[str, str] | None = None,
    ) -> None:
        self.output_queue = output_queue
        self.command = list(command) if command else None
        self.cwd = cwd or REPO_ROOT
        self.env_overrides = dict(env_overrides or {})
        self.master_fd: int | None = None
        self.process: subprocess.Popen[bytes] | None = None

    async def start(self, cols: int = DEFAULT_COLS, rows: int = DEFAULT_ROWS) -> None:
        if self.process is not None:
            return

        master_fd, slave_fd = pty.openpty()
        self.master_fd = master_fd
        try:
            self._set_window_size(cols, rows)

            shell_parts = self.command or shlex.split(DEFAULT_SHELL) or ["/bin/zsh"]
            # Interactive bash ignores BASH_ENV, so point it at the minimal
            # rcfile explicitly (the zsh ZDOTDIR equivalent). Login shells
            # ignore --rcfile; ``-c`` invocations keep their command as-is.
            prompt_env = _minimal_prompt_env() if not self.command else {}
            if (
                prompt_env
                and shell_parts
                and Path(shell_parts[0]).name == "bash"
                and "--rcfile" not in shell_parts
                and "-c" not in shell_parts
            ):
                shell_parts = [*shell_parts, "--rcfile", prompt_env["BASH_ENV"]]
            inherited_term = os.environ.get("TERM", "xterm-256color")
            if inherited_term in {"", "dumb", "unknown"}:
                inherited_term = "xterm-256color"
            env = {
                **os.environ,
                "TERM": inherited_term,
                "COLORTERM": os.environ.get("COLORTERM", "truecolor"),
                **prompt_env,
                **self.env_overrides,
            }
            self.process = subprocess.Popen(
                shell_parts,
                cwd=self.cwd,
                env=env,
                stdin=slave_fd,
                stdout=slave_fd,
                stderr=slave_fd,
                start_new_session=True,
                close_fds=True,
            )
            os.set_blocking(master_fd, False)
            asyncio.get_running_loop().add_reader(master_fd, self._read_ready)
        except BaseException:
            await self.stop()
            raise
        finally:
            os.close(slave_fd)

    def write(self, data: str) -> None:
        if self.master_fd is None:
            return
        os.write(self.master_fd, data.encode("utf-8", errors="replace"))

    def resize(self, cols: int, rows: int) -> None:
        self._set_window_size(cols, rows)

    async def stop(self) -> None:
        if self.master_fd is not None:
            try:
                asyncio.get_running_loop().remove_reader(self.master_fd)
            except Exception:
                pass

        if self.process is not None and self.process.poll() is None:
            try:
                os.killpg(self.process.pid, signal.SIGTERM)
                await asyncio.to_thread(self.process.wait, 1)
            except Exception:
                try:
                    os.killpg(self.process.pid, signal.SIGKILL)
                except Exception:
                    pass
                await asyncio.to_thread(self.process.wait)

        if self.master_fd is not None:
            try:
                os.close(self.master_fd)
            except OSError:
                pass

        self.master_fd = None
        self.process = None

    def _read_ready(self) -> None:
        if self.master_fd is None:
            return
        while True:
            try:
                data = os.read(self.master_fd, 4096)
            except BlockingIOError:
                return
            except OSError:
                return
            if not data:
                return
            self.output_queue.put_nowait(data.decode("utf-8", errors="replace"))

    def _set_window_size(self, cols: int, rows: int) -> None:
        if self.master_fd is None:
            return
        packed_size = struct.pack("HHHH", max(1, rows), max(1, cols), 0, 0)
        fcntl.ioctl(self.master_fd, termios.TIOCSWINSZ, packed_size)


async def _send_terminal_output(
    ws: web.WebSocketResponse,
    output_queue: asyncio.Queue[str],
) -> None:
    """Forward PTY output until a browser closes or loses its transport."""
    while not ws.closed:
        data = await output_queue.get()
        if ws.closed:
            return
        try:
            await ws.send_json({"type": "output", "data": data})
        except (ConnectionResetError, RuntimeError):
            return


def register_terminal_routes(app: web.Application) -> None:
    """Register the unified Terminal WebSocket route (Sprint 2 T7).

    The host contract is ``/api/terminal/runtime/ws``: one shell-first PTY,
    raw-stream protocol (decision D1-A), session id in the query. The uCore
    host adapter resolves ``handle_terminal_runtime_ws`` directly today;
    this registrar gives any aiohttp host the same route without a
    host-specific adapter, mirroring ``register_bbcsdl_routes`` /
    ``register_ceefax_routes`` / ``register_runtime_info_routes``.
    """
    app.router.add_get("/api/terminal/runtime/ws", handle_terminal_runtime_ws)


async def handle_terminal_runtime_ws(request: web.Request) -> web.WebSocketResponse:
    """Attach one browser transport to the persistent shell-first PTY session.

    The session is a real host shell; ``basic`` / ``bbcbasic`` enter the
    Depot-verified BBC BASIC Console in the same PTY and ``QUIT`` returns to
    the shell. A missing engine degrades to the shell's ``basic()`` 127 stub
    instead of refusing the socket. The PTY outlives the transport: a refresh,
    tab switch or network transition detaches the socket while the shell keeps
    its state. Reconnecting with the same ``session`` id re-attaches and
    replays backlog.

    Raw-stream is the default (decision D1-A): the shell and the Console own
    their own echo, editing and history, so bytes are forwarded literally.
    ``PromptOwnership`` interception is retained untouched, but only engages
    when the client declares BBC-prompt state via a ``mode`` message.
    """
    ws = web.WebSocketResponse(heartbeat=20, max_msg_size=MAX_WS_MESSAGE_SIZE)
    await ws.prepare(request)

    # Deferred import: interpreter_session builds on this module's PTY session.
    from .interpreter_session import interpreter_sessions, is_valid_session_id, new_session_id

    # Report engine availability without gating the socket: the shell starts
    # either way and its basic() function is the stub when the engine is absent.
    engine_available = resolve_terminal_basic_command() is not None

    requested = request.query.get("session", "")
    session_id = requested if is_valid_session_id(requested) else new_session_id()
    cols = _clamp_dimension(request.query.get("cols"), DEFAULT_COLS)
    rows = _clamp_dimension(request.query.get("rows"), DEFAULT_ROWS)

    try:
        session, resumed = await interpreter_sessions.acquire(
            session_id, [], cols=cols, rows=rows
        )
    except OSError:
        await ws.send_json({"type": "error", "message": "The terminal shell could not start. Check that a host shell is available."})
        await ws.close(code=1008, message=b"uCode terminal failed")
        return ws

    attachment, replayed = session.attach()
    # PromptOwnership forwards raw bytes until the client declares BBC-prompt
    # state with a `mode` message, so passing it always is the D1-A behaviour:
    # raw stream by default, interception only on declared prompt state.
    ownership = PromptOwnership()
    sender: asyncio.Task[None] | None = None
    watcher: asyncio.Task[None] | None = None
    current_session = session
    current_attachment = attachment
    try:
        # Ready first: the client must know the session id and resume state
        # before any replayed output arrives.
        await ws.send_json({
            "type": "ready",
            "runtime": "ucode-terminal",
            "sessionId": session.session_id,
            "resumed": resumed,
            "replayed": replayed,
            "cols": session.cols,
            "rows": session.rows,
            "basicAvailable": engine_available,
        })
        sender = asyncio.create_task(_forward_attachment(ws, attachment))
        watcher = asyncio.create_task(_close_on_session_exit(session, ws))
        async for message in ws:
            if message.type == WSMsgType.TEXT:
                outcome = await _handle_runtime_message(
                    message.data,
                    current_session,
                    ws,
                    ownership,
                )
                if outcome is None:
                    continue
                action, current_session = outcome
                if action == "stop":
                    break
                if action == "restart":
                    # Fresh process under the same session id: re-attach this
                    # transport, announce the new session, resume forwarding.
                    if sender is not None:
                        sender.cancel()
                        await asyncio.gather(sender, return_exceptions=True)
                    if watcher is not None:
                        watcher.cancel()
                        await asyncio.gather(watcher, return_exceptions=True)
                    current_attachment, replayed = current_session.attach()
                    ownership = PromptOwnership()
                    await ws.send_json({
                        "type": "ready",
                        "runtime": "ucode-terminal",
                        "sessionId": current_session.session_id,
                        "resumed": False,
                        "replayed": replayed,
                        "cols": current_session.cols,
                        "rows": current_session.rows,
                        "basicAvailable": engine_available,
                    })
                    sender = asyncio.create_task(
                        _forward_attachment(ws, current_attachment)
                    )
                    watcher = asyncio.create_task(
                        _close_on_session_exit(current_session, ws)
                    )
            elif message.type == WSMsgType.ERROR:
                break
    finally:
        current_session.detach(current_attachment)
        tasks = [task for task in (sender, watcher) if task is not None]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    return ws


def _clamp_dimension(value: object, fallback: int) -> int:
    try:
        parsed = int(str(value))
    except (TypeError, ValueError):
        return fallback
    return max(1, min(512, parsed))


async def _forward_attachment(
    ws: web.WebSocketResponse,
    attachment: asyncio.Queue[str],
) -> None:
    """Forward one attachment's output until its transport closes."""
    while not ws.closed:
        data = await attachment.get()
        if ws.closed:
            return
        try:
            await ws.send_json({"type": "output", "data": data})
        except (ConnectionResetError, RuntimeError):
            return


async def _close_on_session_exit(
    session: "InterpreterSession",
    ws: web.WebSocketResponse,
) -> None:
    while not ws.closed and session.alive():
        await asyncio.sleep(0.5)
    if not ws.closed:
        await ws.close(code=1000, message=b"uCode terminal session ended")


async def _handle_runtime_message(
    raw_message: str,
    session: "InterpreterSession",
    ws: web.WebSocketResponse,
    ownership: PromptOwnership | None = None,
) -> tuple[str, "InterpreterSession"] | None:
    """Handle one client message.

    Returns ``("stop", session)`` / ``("restart", new_session)`` for lifecycle
    events the handler must act on, otherwise ``None``.
    """
    try:
        payload: dict[str, Any] = json.loads(raw_message)
    except json.JSONDecodeError:
        await ws.send_json({"type": "error", "message": "Invalid terminal runtime message"})
        return None

    if not isinstance(payload, dict):
        await ws.send_json({"type": "error", "message": "Terminal events must be objects"})
        return None
    event_type = payload.get("type")
    if event_type == "input":
        data = payload.get("data")
        if not isinstance(data, str):
            await ws.send_json({"type": "error", "message": "Terminal input must be text"})
            return
        if ownership is None:
            session.write(data)
            return
        forward, submitted = ownership.feed_input(data)
        if forward:
            session.write(data)
        if submitted is not None:
            # Cancel the echoed line now that the Enter has arrived, then offer
            # the line to the client. The console never holds a pending line, so
            # nothing can be appended to it while ownership is decided.
            session.write("\x7f" * len(submitted))
            ownership.submitted()
            await ws.send_json({"type": "submit", "line": submitted})
    elif event_type == "mode":
        if ownership is None:
            return
        at_prompt = bool(payload.get("atPrompt"))
        ownership.set_mode(at_prompt)
        if at_prompt:
            await ws.send_json({"type": "prompt", "state": "idle"})
    elif event_type == "dispatch":
        target = payload.get("target")
        if ownership is None:
            await ws.send_json({"type": "error", "message": "Dispatch is unavailable"})
            return
        if target == "interpreter":
            ownership.set_mode(False)
            # Re-send the line the console just had cancelled, then submit it.
            line = str(payload.get("line") or "")
            session.write(f"{line}\r")
        elif target == "host":
            # The line is already cancelled; the client printed its output.
            ownership.set_mode(True)
            # Complete the prompt ownership round-trip so the frontend's
            # promptGeneration counter increments.
            await ws.send_json({"type": "prompt", "state": "idle"})
        else:
            await ws.send_json({"type": "error", "message": "Unknown dispatch target"})
    elif event_type == "redraw":
        if ownership is None:
            await ws.send_json({"type": "error", "message": "Redraw is unavailable"})
            return
        # A blank line makes the console reprint its prompt after host output.
        ownership.set_mode(True)
        session.write("\r")
        # Complete the prompt ownership round-trip so the frontend's
        # promptGeneration counter increments.
        await ws.send_json({"type": "prompt", "state": "idle"})
    elif event_type == "resize":
        cols, rows = payload.get("cols", DEFAULT_COLS), payload.get("rows", DEFAULT_ROWS)
        if any(type(value) is not int or not 1 <= value <= 512 for value in (cols, rows)):
            await ws.send_json({"type": "error", "message": "Terminal dimensions must be integers from 1 to 512"})
            return
        session.resize(cols, rows)
    elif event_type == "stop":
        from .interpreter_session import interpreter_sessions

        await interpreter_sessions.stop(session.session_id)
        await ws.close(code=1000, message=b"Terminal runtime stopped")
        return "stop", session
    elif event_type == "restart":
        from .interpreter_session import interpreter_sessions

        new_session, _resumed = await interpreter_sessions.restart(
            session.session_id, [], cols=session.cols, rows=session.rows
        )
        return "restart", new_session
    else:
        await ws.send_json({"type": "error", "message": f"Unsupported terminal event: {event_type}"})
    return None
