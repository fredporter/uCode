"""Versioned WebSocket lifecycle for uCode shell, BBCSDL, and capsule sessions."""

from __future__ import annotations

import asyncio
import json
import os
import re
from pathlib import Path
from typing import Any, Mapping, Protocol, Sequence

from aiohttp import WSMsgType, web

from .basic_depot import (
    resolve_artifact,
    resolve_bbcsdl_executable,
    resolve_bbcsdl_library_dir,
    resolve_console_executable,
)
from .terminal_runtime import DEFAULT_COLS, DEFAULT_ROWS, LocalPtySession
from .software_library import launch_plan

PROTOCOL = "ucode-session/1"
VALID_SESSION_KINDS = {"shell", "bbcsdl", "capsule"}
VALID_INPUT_CHANNELS = {"keyboard", "pointer", "touch", "controller", "control"}

REPO_ROOT = Path(__file__).resolve().parents[1]
MAX_DIMENSION = 512


class SourceLoaderUnavailable(RuntimeError):
    """Raised when a valid BASIC source needs an unavailable bootstrap."""


class InvalidSessionMessage(ValueError):
    """Raised when a client message fails protocol validation.

    Mapped to the `invalid_message` error code by the dispatcher, per
    `docs/BBCSDL_SESSION_PROTOCOL.md` ("Invalid dimensions and malformed
    structured input return `invalid_message`").
    """


def default_program_roots() -> tuple[Path, ...]:
    """Host-trusted roots a client-supplied `program` path may live under.

    Constructor-injected (never client-supplied): the host may widen this,
    remote clients may not. Catalogue capsule entries are resolved inside
    the repository by the Software Library, so the capsule session passes
    the repository root explicitly.
    """
    return (REPO_ROOT / "programs",)


def resolve_program_path(
    program: object,
    roots: Sequence[Path] | None = None,
) -> Path | None:
    """Resolve a client `program` reference inside an allowlisted root.

    Returns None when no program was supplied. Raises
    `InvalidSessionMessage` for paths outside every root (including
    traversal and absolute paths elsewhere) and `FileNotFoundError` for a
    missing file inside a root.
    """
    if program is None or program == "":
        return None
    if not isinstance(program, str):
        raise InvalidSessionMessage("program must be a string path reference")
    allowed_roots = tuple(
        Path(root).expanduser().resolve() for root in (roots or default_program_roots())
    )
    candidate = Path(program).expanduser().resolve()
    if not any(candidate.is_relative_to(root) for root in allowed_roots):
        allowed = ", ".join(str(root) for root in allowed_roots)
        raise InvalidSessionMessage(
            f"program path is outside the allowed roots ({allowed}): {candidate}"
        )
    if not candidate.is_file():
        raise FileNotFoundError(f"BBC BASIC program not found: {candidate}")
    return candidate


def validate_dimensions(
    message: Mapping[str, Any],
    *,
    default_cols: int = DEFAULT_COLS,
    default_rows: int = DEFAULT_ROWS,
) -> tuple[int, int]:
    """Validate `cols`/`rows` as integers 1-512 (bool rejected).

    Parity with `terminal_runtime._handle_runtime_message`, which enforces
    the same bounds for the Terminal route.
    """
    cols = message.get("cols", default_cols)
    rows = message.get("rows", default_rows)
    if any(type(value) is not int or not 1 <= value <= MAX_DIMENSION for value in (cols, rows)):
        raise InvalidSessionMessage("cols and rows must be integers from 1 to 512")
    return cols, rows


class RuntimeSession(Protocol):
    kind: str

    async def start(self, message: Mapping[str, Any]) -> None: ...
    async def input(self, channel: str, message: Mapping[str, Any]) -> None: ...
    async def resize(self, message: Mapping[str, Any]) -> None: ...
    async def pause(self) -> None: ...
    async def resume(self) -> None: ...
    async def reset(self) -> None: ...
    async def stop(self) -> None: ...
    def status(self) -> Mapping[str, Any]: ...


def _message(message_type: str, **payload: Any) -> dict[str, Any]:
    return {"protocol": PROTOCOL, "type": message_type, **payload}


def error_message(code: str, message: str, *, recoverable: bool = True) -> dict[str, Any]:
    return _message("error", code=code, message=message, recoverable=recoverable)


def classify_basic_source(path: Path) -> str:
    """Classify a BASIC program as plain text or internal/tokenised data."""
    if path.suffix.lower() == ".bas":
        return "text"
    sample = path.read_bytes()[:8192]
    try:
        decoded = sample.decode("utf-8")
    except UnicodeDecodeError:
        return "tokenised"
    if any(ord(char) < 32 and char not in "\t\r\n" for char in decoded):
        return "tokenised"
    return "text"


def resolve_basrun_loader(env: Mapping[str, str] | None = None) -> Path:
    """Resolve the verified tokenised helper for plain-text SDL programs."""
    try:
        return resolve_artifact("bbcbasic-sdl-basrun", env)
    except FileNotFoundError as exc:
        raise SourceLoaderUnavailable(f"Plain-text BASIC requires a verified basrun.bbc: {exc}") from exc


def build_bbcsdl_launch(
    executable: Path,
    program: Path | None,
    env: Mapping[str, str] | None = None,
) -> tuple[list[str], str | None]:
    """Build a format-correct BBCSDL launch command without executing it."""
    args = [str(executable)]
    if program is None:
        return args, None
    source_format = classify_basic_source(program)
    if source_format == "text":
        args.extend((str(resolve_basrun_loader(env)), str(program)))
    else:
        args.append(str(program))
    return args, source_format


DEFAULT_STARTUP_TIMEOUT = 10.0
DEFAULT_STOP_TIMEOUT = 5.0


class BBCSDLProcessSession:
    """BBCSDL process lifecycle.

    BBCSDL is an SDL application. Text stdout is reported when an edition emits
    it, but framebuffer/grid capture is a separate adapter capability.

    Library mount contract (Sprint 1 S4, code side only): when the Depot
    `bbcbasic-sdl-libraries` bundle resolves, the process is launched with
    ``cwd`` set to the bundle directory and ``UCODE_BBCLIB`` pointing at it,
    so programs can ``INSTALL "@lib$/..."`` / ``LOAD`` libraries relative to
    the mount. A missing bundle is not an error unless the client start
    message sets ``requiresLibraries: true``.
    """

    kind = "bbcsdl"
    engine = "sdl"

    def __init__(
        self,
        output_queue: asyncio.Queue[dict[str, Any]],
        *,
        program_roots: Sequence[Path] | None = None,
        startup_timeout: float = DEFAULT_STARTUP_TIMEOUT,
        stop_timeout: float = DEFAULT_STOP_TIMEOUT,
        library_dir: Path | None = None,
        env: Mapping[str, str] | None = None,
    ) -> None:
        self.output_queue = output_queue
        self.process: asyncio.subprocess.Process | None = None
        self.reader_task: asyncio.Task[None] | None = None
        self.program: str | None = None
        self.source_format: str | None = None
        self.state = "stopped"
        self.program_roots = program_roots
        self.startup_timeout = startup_timeout
        self.stop_timeout = stop_timeout
        self._library_dir_override = library_dir
        self._env = env
        self.library_dir: str | None = None
        self.returncode: int | None = None

    def _resolve_library_dir(self) -> Path | None:
        if self._library_dir_override is not None:
            return self._library_dir_override
        return resolve_bbcsdl_library_dir(self._env)

    async def start(self, message: Mapping[str, Any]) -> None:
        if self.process and self.process.returncode is None:
            return
        validate_dimensions(message)
        program_path = resolve_program_path(message.get("program"), self.program_roots)
        executable = resolve_bbcsdl_executable(self._env)
        if program_path is not None:
            self.program = str(program_path)
        args, self.source_format = build_bbcsdl_launch(executable, program_path, self._env)

        library_dir = self._resolve_library_dir()
        self.library_dir = str(library_dir) if library_dir else None
        if message.get("requiresLibraries") and library_dir is None:
            raise SourceLoaderUnavailable(
                "Program requires BBCSDL libraries but no verified library bundle "
                "is configured in Depot (bbcbasic-sdl-libraries)"
            )
        cwd = library_dir if library_dir else (
            program_path.parent if program_path else None
        )
        env = {**os.environ}
        if library_dir:
            env["UCODE_BBCLIB"] = str(library_dir)

        self.state = "starting"
        try:
            self.process = await asyncio.wait_for(
                asyncio.create_subprocess_exec(
                    *args,
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT,
                    cwd=str(cwd) if cwd else None,
                    env=env,
                ),
                timeout=self.startup_timeout,
            )
        except TimeoutError as exc:
            self.state = "error"
            raise RuntimeError(
                f"BBCSDL did not start within {self.startup_timeout}s"
            ) from exc
        except BaseException:
            self.state = "error"
            raise
        self.state = "running"
        self.reader_task = asyncio.create_task(self._read_output())

    async def _read_output(self) -> None:
        assert self.process is not None
        assert self.process.stdout is not None
        process = self.process
        try:
            while True:
                data = await process.stdout.read(4096)  # type: ignore[union-attr]
                if not data:
                    break
                await self.output_queue.put(
                    _message(
                        "output",
                        channel="text",
                        data=data.decode("utf-8", errors="replace"),
                    )
                )
        except (OSError, ValueError):
            pass
        return_code = await process.wait()
        self.returncode = return_code
        if self.state != "stopping":
            self.state = "stopped" if return_code == 0 else "error"
            await self.output_queue.put(
                _message(
                    "state",
                    state=self.state,
                    session=self.kind,
                    engine=self.engine,
                    returncode=return_code,
                )
            )

    async def input(self, channel: str, message: Mapping[str, Any]) -> None:
        if channel != "keyboard":
            raise ValueError(f"BBCSDL {channel} input adapter is not implemented")
        if not self.process or not self.process.stdin or self.process.returncode is not None:
            raise RuntimeError("BBCSDL session is not running")
        try:
            self.process.stdin.write(str(message.get("data", "")).encode("utf-8"))
            await self.process.stdin.drain()
        except (BrokenPipeError, ConnectionResetError, OSError) as exc:
            self.state = "error"
            raise RuntimeError("BBCSDL stdin closed (broken pipe)") from exc

    async def resize(self, message: Mapping[str, Any]) -> None:
        validate_dimensions(message)
        raise ValueError("BBCSDL resize adapter is not implemented")

    async def pause(self) -> None:
        raise ValueError("BBCSDL pause adapter is not implemented")

    async def resume(self) -> None:
        raise ValueError("BBCSDL resume adapter is not implemented")

    async def reset(self) -> None:
        program = self.program
        await self.stop()
        await self.start({"program": program})

    async def stop(self) -> None:
        process = self.process
        self.process = None
        if process is None or process.returncode is not None:
            if process is not None:
                self.returncode = process.returncode
            if self.state != "error":
                self.state = "stopped"
            if self.reader_task and not self.reader_task.done():
                self.reader_task.cancel()
                try:
                    await self.reader_task
                except asyncio.CancelledError:
                    pass
            self.reader_task = None
            return
        self.state = "stopping"
        try:
            process.terminate()
        except ProcessLookupError:
            pass
        try:
            await asyncio.wait_for(process.wait(), timeout=self.stop_timeout)
        except TimeoutError:
            try:
                process.kill()
            except ProcessLookupError:
                pass
            await process.wait()
        self.returncode = process.returncode
        if self.reader_task and self.reader_task is not asyncio.current_task():
            try:
                await asyncio.wait_for(self.reader_task, timeout=self.stop_timeout)
            except (TimeoutError, asyncio.CancelledError):
                self.reader_task.cancel()
            except Exception:
                pass
        self.reader_task = None
        if self.state == "stopping":
            self.state = "stopped"

    def status(self) -> Mapping[str, Any]:
        return {
            "state": self.state,
            "session": self.kind,
            "engine": self.engine,
            "program": self.program,
            "source_format": self.source_format,
            "libraryDir": self.library_dir,
            "returncode": self.returncode,
            "capabilities": {
                "keyboard": True,
                "pointer": False,
                "touch": False,
                "controller": False,
                "resize": False,
                "frame": False,
            },
        }


class BBCConsolePtySession:
    """BBC BASIC Console Mode hosted in the same PTY model as the shell."""

    kind = "bbcsdl"

    def __init__(
        self,
        output_queue: asyncio.Queue[dict[str, Any]],
        *,
        program_roots: Sequence[Path] | None = None,
    ) -> None:
        self.output_queue = output_queue
        self.program_roots = program_roots
        self.text_queue: asyncio.Queue[str] = asyncio.Queue()
        self.pty: LocalPtySession | None = None
        self.forward_task: asyncio.Task[None] | None = None
        self.ready_event = asyncio.Event()
        self.program: str | None = None
        self.source_format: str | None = None
        self.state = "stopped"
        self.cols = DEFAULT_COLS
        self.rows = DEFAULT_ROWS
        self.cursor_row = 1
        self.cursor_col = 1

    async def start(self, message: Mapping[str, Any]) -> None:
        if self.pty is not None:
            return
        cols, rows = validate_dimensions(message)
        self.cols = cols
        self.rows = rows
        program_path = resolve_program_path(message.get("program"), self.program_roots)
        executable = resolve_console_executable()
        if program_path is not None:
            if '"' in str(program_path):
                raise ValueError("BBC BASIC program paths cannot contain a quote")
            self.program = str(program_path)
            self.source_format = classify_basic_source(program_path)

        self.state = "starting"
        self.pty = LocalPtySession(
            self.text_queue,
            command=[str(executable)],
            cwd=program_path.parent if program_path else None,
            env_overrides={"TERM": "xterm"},
        )
        await self.pty.start(cols, rows)
        self.forward_task = asyncio.create_task(self._forward_output())
        try:
            await asyncio.wait_for(self.ready_event.wait(), timeout=5)
        except TimeoutError:
            await self.stop()
            raise RuntimeError("BBC BASIC Console did not present its prompt")
        self.state = "running"
        if program_path:
            # Console Mode LOAD accepts internal and plain-text programs. Using
            # immediate mode here avoids pretending text is directly runnable.
            self.pty.write(f'LOAD "{program_path}"\rRUN\r')

    async def _forward_output(self) -> None:
        while self.pty is not None:
            data = await self.text_queue.get()
            data = self._answer_cursor_queries(data)
            if ">" in data:
                self.ready_event.set()
            if data:
                await self.output_queue.put(_message("output", channel="text", data=data))

    def _answer_cursor_queries(self, data: str) -> str:
        """Answer console DSR queries inside the PTY and hide protocol chatter."""
        output: list[str] = []
        index = 0
        while index < len(data):
            if data.startswith("\x1b[6n", index):
                if self.pty is not None:
                    self.pty.write(f"\x1b[{self.cursor_row};{self.cursor_col}R")
                index += 4
                continue
            match = re.match(r"\x1b\[(\d*);?(\d*)H", data[index:])
            if match:
                self.cursor_row = min(self.rows, max(1, int(match.group(1) or 1)))
                self.cursor_col = min(self.cols, max(1, int(match.group(2) or 1)))
                output.append(match.group(0))
                index += len(match.group(0))
                continue
            char = data[index]
            output.append(char)
            if char == "\r":
                self.cursor_col = 1
            elif char == "\n":
                self.cursor_row = min(self.rows, self.cursor_row + 1)
            elif char >= " ":
                self.cursor_col = min(self.cols, self.cursor_col + 1)
            index += 1
        return "".join(output)

    async def input(self, channel: str, message: Mapping[str, Any]) -> None:
        if channel != "keyboard":
            raise ValueError(f"BBC BASIC Console {channel} input is not implemented")
        if self.pty is None:
            raise RuntimeError("BBC BASIC Console session is not running")
        self.pty.write(str(message.get("data", "")))

    async def resize(self, message: Mapping[str, Any]) -> None:
        cols, rows = validate_dimensions(message)
        if self.pty is None:
            raise RuntimeError("BBC BASIC Console session is not running")
        self.cols, self.rows = cols, rows
        self.pty.resize(cols, rows)

    async def pause(self) -> None:
        raise ValueError("BBC BASIC Console pause is not implemented")

    async def resume(self) -> None:
        raise ValueError("BBC BASIC Console resume is not implemented")

    async def reset(self) -> None:
        program = self.program
        await self.stop()
        await self.start({"program": program})

    async def stop(self) -> None:
        pty_session = self.pty
        self.pty = None
        if pty_session is not None:
            await pty_session.stop()
        if self.forward_task:
            self.forward_task.cancel()
            try:
                await self.forward_task
            except asyncio.CancelledError:
                pass
        self.forward_task = None
        self.ready_event = asyncio.Event()
        self.state = "stopped"

    def status(self) -> Mapping[str, Any]:
        return {
            "state": self.state,
            "session": self.kind,
            "engine": "console",
            "program": self.program,
            "source_format": self.source_format,
            "capabilities": {
                "keyboard": True,
                "pointer": False,
                "touch": False,
                "controller": False,
                "resize": True,
                "frame": False,
                "vdu_text": True,
            },
        }


class CapsuleConsoleSession(BBCConsolePtySession):
    """Catalogue-resolved capsule hosted by the canonical BBC Console PTY."""

    kind = "capsule"

    def __init__(self, output_queue: asyncio.Queue[dict[str, Any]]) -> None:
        # Catalogue entries resolve inside the repository; the capsule path
        # never accepts a client-supplied host program path.
        super().__init__(output_queue, program_roots=(REPO_ROOT,))
        self.title_id: str | None = None

    async def start(self, message: Mapping[str, Any]) -> None:
        title_id = str(message.get("titleId", ""))
        try:
            plan = launch_plan(title_id)
        except KeyError as exc:
            raise ValueError(f"Unknown capsule: {title_id}") from exc
        if not plan["launchable"]:
            raise ValueError(f"Capsule is not launchable: {plan['reason']}")
        self.title_id = title_id
        await super().start({**message, "program": str(plan["entry"])})

    async def input(self, channel: str, message: Mapping[str, Any]) -> None:
        if channel == "keyboard":
            await super().input(channel, message)
            return
        if channel not in {"pointer", "touch", "controller"}:
            raise ValueError(f"Capsule {channel} input is not implemented")
        event = message.get("event")
        if not isinstance(event, Mapping):
            raise ValueError(f"Capsule {channel} input requires an event object")
        key = str(event.get("key", event.get("data", "")))
        key_map = {
            "Enter": "\r",
            "Backspace": "\x7f",
            "ArrowUp": "\x1b[A",
            "ArrowDown": "\x1b[B",
            "ArrowRight": "\x1b[C",
            "ArrowLeft": "\x1b[D",
        }
        data = key_map.get(key, key if len(key) == 1 else "")
        if not data:
            raise ValueError(f"Capsule {channel} event has no keyboard equivalent")
        await super().input("keyboard", {"data": data})

    def status(self) -> Mapping[str, Any]:
        status = dict(super().status())
        status.update(
            session=self.kind,
            titleId=self.title_id,
            capabilities={
                **dict(status["capabilities"]),
                "pointer": True,
                "touch": True,
                "controller": True,
            },
        )
        return status


async def dispatch_session_message(
    payload: Mapping[str, Any],
    session: RuntimeSession | None,
    output_queue: asyncio.Queue[dict[str, Any]],
) -> tuple[RuntimeSession | None, list[dict[str, Any]]]:
    """Validate and dispatch one protocol message; returns session and replies."""
    if payload.get("protocol") != PROTOCOL:
        return session, [error_message("invalid_protocol", f"Expected {PROTOCOL}")]

    event_type = str(payload.get("type", ""))
    if event_type == "start":
        kind = str(payload.get("session", ""))
        if kind not in VALID_SESSION_KINDS:
            return session, [error_message("invalid_session", f"Unsupported session: {kind}")]
        if kind == "shell":
            return session, [error_message("unsupported_session", f"{kind} uses another route")]
        if session is None:
            engine = str(payload.get("engine", "console" if kind == "capsule" else "sdl"))
            if kind == "capsule":
                session = CapsuleConsoleSession(output_queue)
            elif engine == "console":
                session = BBCConsolePtySession(output_queue)
            elif engine == "sdl":
                session = BBCSDLProcessSession(output_queue)
            else:
                return session, [
                    error_message("invalid_engine", f"Unsupported BBC BASIC engine: {engine}")
                ]
        try:
            await session.start(payload)
        except FileNotFoundError as exc:
            return session, [
                _message("state", state="unavailable", session=kind),
                error_message("engine_unavailable", str(exc)),
            ]
        except SourceLoaderUnavailable as exc:
            return session, [
                _message("state", state="unavailable", session=kind),
                error_message("source_loader_unavailable", str(exc)),
            ]
        except InvalidSessionMessage as exc:
            return session, [error_message("invalid_message", str(exc))]
        except (RuntimeError, ValueError) as exc:
            return session, [error_message("unsupported_operation", str(exc))]
        return session, [_message("state", **dict(session.status()))]

    if event_type == "status":
        if session is None:
            return None, [_message("state", state="stopped", session=None)]
        return session, [_message("state", **dict(session.status()))]

    if session is None:
        return None, [error_message("session_not_started", "Send start before this event")]

    try:
        if event_type == "input":
            channel = str(payload.get("channel", ""))
            if channel not in VALID_INPUT_CHANNELS:
                raise ValueError(f"Unsupported input channel: {channel}")
            await session.input(channel, payload)
        elif event_type == "resize":
            await session.resize(payload)
        elif event_type == "pause":
            await session.pause()
        elif event_type == "resume":
            await session.resume()
        elif event_type == "reset":
            await session.reset()
        elif event_type == "stop":
            await session.stop()
            return session, [_message("state", **dict(session.status()))]
        else:
            return session, [error_message("unsupported_event", f"Unsupported event: {event_type}")]
    except InvalidSessionMessage as exc:
        return session, [error_message("invalid_message", str(exc))]
    except (RuntimeError, ValueError) as exc:
        return session, [error_message("unsupported_operation", str(exc))]
    return session, []


async def _send_session_output(
    ws: web.WebSocketResponse,
    output_queue: asyncio.Queue[dict[str, Any]],
) -> None:
    """Forward runtime output until the client closes its transport."""
    while not ws.closed:
        payload = await output_queue.get()
        if ws.closed:
            return
        try:
            await ws.send_json(payload)
        except (ConnectionResetError, RuntimeError):
            # A browser refresh, network transition, or host shutdown may close
            # the transport between the closed check and the actual write.
            return


async def handle_ucode_session_ws(request: web.Request) -> web.WebSocketResponse:
    ws = web.WebSocketResponse(heartbeat=20)
    await ws.prepare(request)
    output_queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
    session: RuntimeSession | None = None

    sender = asyncio.create_task(_send_session_output(ws, output_queue))
    await ws.send_json(_message("state", state="probing", session=None))
    try:
        async for message in ws:
            if message.type == WSMsgType.TEXT:
                try:
                    payload = json.loads(message.data)
                except json.JSONDecodeError:
                    await ws.send_json(error_message("invalid_message", "Invalid JSON"))
                    continue
                session, replies = await dispatch_session_message(payload, session, output_queue)
                for reply in replies:
                    await ws.send_json(reply)
            elif message.type == WSMsgType.ERROR:
                break
    finally:
        if session is not None:
            await session.stop()
        sender.cancel()
        try:
            await sender
        except asyncio.CancelledError:
            pass
    return ws
