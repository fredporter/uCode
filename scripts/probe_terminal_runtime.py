#!/usr/bin/env python3
"""Probe a running uCode Terminal WebSocket end-to-end (Sprint 2 T5).

Sequence: shell command -> ``basic`` -> ``PRINT 6*7`` -> ``42`` -> ``QUIT``
-> shell command, all in one PTY on the terminal route. The probe answers
the Console's DSR cursor queries (ESC[6n) the way the GridCore surface does,
so it works against a locally mounted handler with a fake or real engine.
"""

from __future__ import annotations

import argparse
import asyncio
import re

from aiohttp import ClientSession

ANSI = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]")


async def _collect_until(ws, captured: str, needle: str, timeout: float) -> str:
    deadline = asyncio.get_running_loop().time() + timeout
    while needle not in captured:
        remaining = deadline - asyncio.get_running_loop().time()
        if remaining <= 0:
            raise TimeoutError(f"timed out waiting for {needle!r}; saw {captured!r}")
        message = await ws.receive_json(timeout=remaining)
        if message.get("type") == "error":
            raise RuntimeError(str(message.get("message", "Terminal error")))
        if message.get("type") == "output":
            data = str(message.get("data", ""))
            captured += data
            if "\x1b[6n" in data:
                await ws.send_json({"type": "input", "data": "\x1b[1;1R"})
    return captured


async def probe(url: str, timeout: float) -> None:
    async with ClientSession() as client:
        async with client.ws_connect(url, heartbeat=20) as ws:
            ready = await ws.receive_json(timeout=timeout)
            if ready.get("type") != "ready":
                raise RuntimeError(f"Terminal did not become ready: {ready}")
            session_id = ready.get("sessionId")
            basic_available = ready.get("basicAvailable")
            print(f"ready session={session_id} basicAvailable={basic_available}")
            captured = ""
            # 1. Shell command at the prompt.
            marker = "UCODE_TERMINAL_WS_OK"
            await ws.send_json({"type": "input", "data": f"printf '{marker}\\n'\r"})
            captured = await _collect_until(ws, captured, marker, timeout)
            print(f"shell ok: {marker}")
            # 2. basic -> PRINT 6*7 -> 42 (or the 127 stub when no engine).
            await ws.send_json({"type": "input", "data": "basic\r"})
            captured = await _collect_until(ws, captured, "BBC", timeout) if basic_available else captured
            if basic_available:
                await ws.send_json({"type": "input", "data": "PRINT 6*7\r"})
                captured = await _collect_until(ws, captured, "42", timeout)
                print("basic ok: PRINT 6*7 -> 42")
                await ws.send_json({"type": "input", "data": "QUIT\r"})
            else:
                print("basic unavailable: shell basic() stub expected")
            # 3. Back at the shell.
            returned = "UCODE_SHELL_RETURNED"
            await ws.send_json({"type": "input", "data": f"printf '{returned}\\n'\r"})
            captured = await _collect_until(ws, captured, returned, timeout)
            print(f"shell returned: {returned}")
            compact = re.sub(r"\s+", "", ANSI.sub("", captured))
            assert marker in compact, "shell marker missing"
            assert returned in compact, "shell-return marker missing"
            if basic_available:
                assert "42" in compact, "BBC BASIC 42 missing"
            print("PROBE_OK")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--url",
        default="ws://127.0.0.1:8484/api/terminal/runtime/ws",
    )
    parser.add_argument("--timeout", type=float, default=5.0)
    args = parser.parse_args()
    asyncio.run(probe(args.url, args.timeout))


if __name__ == "__main__":
    main()
