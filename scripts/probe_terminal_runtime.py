#!/usr/bin/env python3
"""Probe a running uCode Terminal WebSocket end-to-end (Sprint 2 T5).

Sequence: shell command -> ``basic`` -> ``PRINT 6*7`` -> ``42`` -> ``QUIT``
-> shell command, all in one PTY on the terminal route. Each step waits for
fresh output (a per-step window), because the shell echoes commands and the
Console startup is asynchronous. DSR cursor queries (ESC[6n) are answered
the way the GridCore surface answers them.
"""

from __future__ import annotations

import argparse
import asyncio
import re

from aiohttp import ClientSession

ANSI = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]")


async def _wait_for(ws, needle: str, timeout: float, captured: list[str]) -> None:
    """Collect output until `needle` appears in this step's fresh window."""
    fresh = ""
    deadline = asyncio.get_running_loop().time() + timeout
    while needle not in fresh:
        remaining = deadline - asyncio.get_running_loop().time()
        if remaining <= 0:
            raise TimeoutError(f"timed out waiting for {needle!r}; saw {fresh!r}")
        message = await ws.receive_json(timeout=remaining)
        if message.get("type") == "error":
            raise RuntimeError(str(message.get("message", "Terminal error")))
        if message.get("type") == "output":
            data = str(message.get("data", ""))
            fresh += data
            captured.append(data)
            if "\x1b[6n" in data:
                await ws.send_json({"type": "input", "data": "\x1b[1;1R"})


async def probe(url: str, timeout: float) -> None:
    async with ClientSession() as client:
        async with client.ws_connect(url, heartbeat=20) as ws:
            ready = await ws.receive_json(timeout=timeout)
            if ready.get("type") != "ready":
                raise RuntimeError(f"Terminal did not become ready: {ready}")
            print(f"ready session={ready.get('sessionId')} basicAvailable={ready.get('basicAvailable')}")
            basic_available = bool(ready.get("basicAvailable"))
            captured: list[str] = []
            # 1. Shell command at the prompt.
            marker = "UCODE_TERMINAL_WS_OK"
            await ws.send_json({"type": "input", "data": f"printf '{marker}\\n'\r"})
            await _wait_for(ws, marker, timeout, captured)
            print(f"shell ok: {marker}")
            # 2. basic -> banner/prompt -> PRINT 6*7 -> 42 (127 stub if no engine).
            await ws.send_json({"type": "input", "data": "basic\r"})
            if basic_available:
                await _wait_for(ws, "BBC BASIC for", timeout, captured)
                await _wait_for(ws, ">", timeout, captured)
                await ws.send_json({"type": "input", "data": "PRINT 6*7\r"})
                await _wait_for(ws, "42", timeout, captured)
                print("basic ok: PRINT 6*7 -> 42")
                await ws.send_json({"type": "input", "data": "QUIT\r"})
                # QUIT is asynchronous: wait for the shell prompt to return.
                await _wait_for(ws, "2004h", timeout, captured)
            else:
                print("basic unavailable: shell basic() stub expected")
            # 3. Back at the shell.
            returned = "UCODE_SHELL_RETURNED"
            await ws.send_json({"type": "input", "data": f"printf '{returned}\\n'\r"})
            await _wait_for(ws, returned, timeout, captured)
            print(f"shell returned: {returned}")
            compact = re.sub(r"\s+", "", ANSI.sub("", "".join(captured)))
            assert marker in compact, "shell marker missing"
            assert returned in compact, "shell-return marker missing"
            if basic_available:
                assert "42" in compact, "BBC BASIC 42 missing"
            print("PROBE_OK")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="ws://127.0.0.1:8484/api/terminal/runtime/ws")
    parser.add_argument("--timeout", type=float, default=10.0)
    args = parser.parse_args()
    asyncio.run(probe(args.url, args.timeout))


if __name__ == "__main__":
    main()
