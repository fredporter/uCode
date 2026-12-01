"""Persistent interpreter sessions for the uCode Terminal.

One interpreter process outlives one WebSocket transport: a browser refresh, a
tab switch, or a network transition detaches the transport while the BBC BASIC
Console keeps the user's numbered program in memory. Reconnecting with the same
session id re-attaches and replays a bounded output backlog.

The registry is bounded and self-cleaning: at most ``max_sessions`` interpreter
processes exist, and a session with no transport is stopped once it has been
idle for ``idle_seconds``. Nothing here writes files or opens a network socket.
"""

from __future__ import annotations

import asyncio
import os
import re
import time
import uuid
from typing import Any, Mapping, Sequence

from .terminal_runtime import DEFAULT_COLS, DEFAULT_ROWS, LocalPtySession

SESSION_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{7,63}$")
BACKLOG_CHARS = 120_000
DEFAULT_IDLE_SECONDS = 1_800.0
DEFAULT_MAX_SESSIONS = 4
REAP_INTERVAL_SECONDS = 15.0


def new_session_id() -> str:
    """A client-safe id when the caller did not supply one."""
    return uuid.uuid4().hex


def is_valid_session_id(value: object) -> bool:
    return isinstance(value, str) and bool(SESSION_ID_PATTERN.match(value))


class InterpreterSession:
    """A console PTY, its output backlog and its current attachments."""

    def __init__(
        self,
        session_id: str,
        command: Sequence[str],
        *,
        cols: int = DEFAULT_COLS,
        rows: int = DEFAULT_ROWS,
        idle_seconds: float = DEFAULT_IDLE_SECONDS,
        startup_input: str = "",
    ) -> None:
        self.session_id = session_id
        self.command = [str(part) for part in command]
        self.cols = cols
        self.rows = rows
        self.idle_seconds = idle_seconds
        self._startup_input = startup_input
        self.state = "starting"
        self.backlog = ""
        self.attachments: set[asyncio.Queue[str]] = set()
        self.last_detached = time.monotonic()
        self._queue: asyncio.Queue[str] = asyncio.Queue()
        self._cursor_row = 1
        self._cursor_col = 1
        self._pty = LocalPtySession(self._queue, command=self.command)
        self._pump: asyncio.Task[None] | None = None

    async def start(self) -> None:
        await self._pty.start(self.cols, self.rows)
        self.state = "running"
        self._pump = asyncio.create_task(self._pump_output())

    async def _pump_output(self) -> None:
        """Record every chunk once, then fan it out to attached transports."""
        while True:
            data = await self._queue.get()
            if not data:
                continue
            data = self._answer_cursor_queries(data)
            if self._startup_input and data.endswith(">") and self._cursor_col == 2:
                # The console only accepts configuration after its first prompt.
                # Publish the next prompt so users cannot submit during setup.
                self._pty.write(self._startup_input)
                self._startup_input = ""
                data = data[:-1]
            if not data:
                continue
            self.backlog = (self.backlog + data)[-BACKLOG_CHARS:]
            for attachment in list(self.attachments):
                attachment.put_nowait(data)

    def _answer_cursor_queries(self, data: str) -> str:
        """Answer the console's DSR queries inside the PTY.

        BBC BASIC Console asks for the cursor position before drawing. Answering
        it here keeps the reply out of the client's input path, where it would be
        echoed as typed text and corrupt a program reading INPUT.
        """
        import re

        output: list[str] = []
        index = 0
        while index < len(data):
            if data.startswith("\x1b[6n", index):
                self._pty.write(f"\x1b[{self._cursor_row};{self._cursor_col}R")
                index += 4
                continue
            match = re.match(r"\x1b\[(\d*);?(\d*)H", data[index:])
            if match:
                self._cursor_row = max(1, min(self.rows, int(match.group(1) or 1)))
                self._cursor_col = max(1, min(self.cols, int(match.group(2) or 1)))
                output.append(match.group(0))
                index += len(match.group(0))
                continue
            char = data[index]
            output.append(char)
            if char == "\r":
                self._cursor_col = 1
            elif char == "\n":
                self._cursor_row = min(self.rows, self._cursor_row + 1)
            elif char >= " ":
                self._cursor_col = min(self.cols, self._cursor_col + 1)
            index += 1
        return "".join(output)

    def attach(self) -> tuple[asyncio.Queue[str], bool]:
        """Attach a transport, returning its queue and whether to replay."""
        attachment: asyncio.Queue[str] = asyncio.Queue()
        replay = bool(self.backlog)
        if replay:
            attachment.put_nowait(self.backlog)
        self.attachments.add(attachment)
        return attachment, replay

    def detach(self, attachment: asyncio.Queue[str]) -> None:
        self.attachments.discard(attachment)
        self.last_detached = time.monotonic()

    def write(self, data: str) -> None:
        self._pty.write(data)

    def resize(self, cols: int, rows: int) -> None:
        self.cols, self.rows = cols, rows
        self._pty.resize(cols, rows)

    def alive(self) -> bool:
        process = self._pty.process
        return process is not None and process.poll() is None

    def idle_too_long(self, now: float | None = None) -> bool:
        moment = time.monotonic() if now is None else now
        return not self.attachments and (moment - self.last_detached) >= self.idle_seconds

    def status(self) -> dict[str, Any]:
        return {
            "sessionId": self.session_id,
            "state": self.state if self.alive() else "exited",
            "cols": self.cols,
            "rows": self.rows,
            "attached": len(self.attachments),
            "backlogChars": len(self.backlog),
        }

    async def stop(self) -> None:
        if self._pump is not None:
            self._pump.cancel()
            try:
                await self._pump
            except asyncio.CancelledError:
                pass
            self._pump = None
        await self._pty.stop()
        self.state = "stopped"


class InterpreterSessionRegistry:
    """Bounded, self-cleaning map of session id to interpreter process."""

    def __init__(
        self,
        *,
        idle_seconds: float | None = None,
        max_sessions: int | None = None,
        reap_interval: float = REAP_INTERVAL_SECONDS,
        auto_reap: bool = True,
    ) -> None:
        self.idle_seconds = (
            float(os.environ.get("UCODE_TERMINAL_IDLE_SECONDS", DEFAULT_IDLE_SECONDS))
            if idle_seconds is None
            else idle_seconds
        )
        self.max_sessions = (
            int(os.environ.get("UCODE_TERMINAL_MAX_SESSIONS", DEFAULT_MAX_SESSIONS))
            if max_sessions is None
            else max_sessions
        )
        self.reap_interval = reap_interval
        self.auto_reap = auto_reap
        self._sessions: dict[str, InterpreterSession] = {}
        self._reaper: asyncio.Task[None] | None = None

    def sessions(self) -> Mapping[str, InterpreterSession]:
        return dict(self._sessions)

    def get(self, session_id: str) -> InterpreterSession | None:
        session = self._sessions.get(session_id)
        if session is not None and not session.alive():
            self._sessions.pop(session_id, None)
            return None
        return session

    async def acquire(
        self,
        session_id: str,
        command: Sequence[str],
        *,
        cols: int = DEFAULT_COLS,
        rows: int = DEFAULT_ROWS,
        startup_input: str = "",
    ) -> tuple[InterpreterSession, bool]:
        """Return the session for ``session_id``, creating it when needed."""
        existing = self.get(session_id)
        if existing is not None:
            existing.cols, existing.rows = cols, rows
            existing.resize(cols, rows)
            return existing, True

        if len(self._sessions) >= max(1, self.max_sessions):
            await self._stop_oldest_idle()
        session = InterpreterSession(
            session_id,
            command,
            cols=cols,
            rows=rows,
            idle_seconds=self.idle_seconds,
            startup_input=startup_input,
        )
        await session.start()
        self._sessions[session_id] = session
        self._ensure_reaper()
        return session, False

    async def stop(self, session_id: str) -> None:
        session = self._sessions.pop(session_id, None)
        if session is not None:
            await session.stop()

    async def reap(self, now: float | None = None) -> list[str]:
        """Stop idle detached sessions and return the ids that were stopped."""
        stopped: list[str] = []
        for session_id, session in list(self._sessions.items()):
            if not session.alive():
                self._sessions.pop(session_id, None)
                stopped.append(session_id)
                continue
            if session.idle_too_long(now):
                await session.stop()
                self._sessions.pop(session_id, None)
                stopped.append(session_id)
        return stopped

    async def close(self) -> None:
        if self._reaper is not None:
            self._reaper.cancel()
            try:
                await self._reaper
            except asyncio.CancelledError:
                pass
            self._reaper = None
        for session_id in list(self._sessions):
            await self.stop(session_id)

    async def _stop_oldest_idle(self) -> None:
        detached = [
            (session.last_detached, session_id)
            for session_id, session in self._sessions.items()
            if not session.attachments
        ]
        if detached:
            _, session_id = min(detached)
            await self.stop(session_id)

    def _ensure_reaper(self) -> None:
        if not self.auto_reap:
            return
        if self._reaper is not None and not self._reaper.done():
            return
        self._reaper = asyncio.create_task(self._reap_loop())

    async def _reap_loop(self) -> None:
        while True:
            await asyncio.sleep(self.reap_interval)
            await self.reap()


interpreter_sessions = InterpreterSessionRegistry()
