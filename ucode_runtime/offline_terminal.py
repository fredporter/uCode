"""Portable terminal transport over the uCode terminal event protocol."""

from __future__ import annotations

import json
import re

from aiohttp import WSMsgType, web

from .offline_assistant import MAX_INPUT, reply

CSI = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]")


class TerminalInput:
    def __init__(self, *, verbose: bool = False) -> None:
        self.verbose = verbose
        self.line = ""
        self.after_cr = False
        self.overflow = False

    def feed(self, data: str) -> str:
        output = []
        for char in CSI.sub("", data):
            if char == "\n" and self.after_cr:
                self.after_cr = False
                continue
            self.after_cr = char == "\r"
            if char in "\r\n":
                if self.overflow:
                    output.append(f"\r\nEnter up to {MAX_INPUT} characters.\r\n> ")
                elif self.line.strip():
                    output.extend(("\r\n", reply(self.line, verbose=self.verbose).replace("\n", "\r\n"), "\r\n> "))
                else:
                    output.append("\r\n> ")
                self.line = ""
                self.overflow = False
            elif char == "\x03":
                self.line = ""
                self.overflow = False
                output.append("^C\r\n> ")
            elif char in "\b\x7f" and self.line and not self.overflow:
                self.line = self.line[:-1]
                output.append("\b")
            elif char.isprintable():
                if len(self.line) == MAX_INPUT:
                    self.overflow = True
                else:
                    self.line += char
                    output.append(char)
        return "".join(output)


async def handle_offline_terminal_ws(request: web.Request) -> web.WebSocketResponse:
    ws = web.WebSocketResponse(heartbeat=20, max_msg_size=16_384)
    await ws.prepare(request)
    terminal = TerminalInput(verbose=request.get("ucode_offline_verbose", False))

    async def output(text: str) -> None:
        if text:
            await ws.send_json({"type": "output", "data": text})

    await ws.send_json({"type": "ready", "runtime": "ucode-offline", "cols": 40, "rows": 25})
    await output("Local input. Type HELP to start.\r\n> ")
    async for message in ws:
        if message.type != WSMsgType.TEXT:
            continue
        try:
            event = json.loads(message.data)
        except json.JSONDecodeError:
            event = None
        if isinstance(event, dict):
            kind = event.get("type")
            if kind == "input" and isinstance(event.get("data"), str):
                await output(terminal.feed(event["data"]))
                continue
            if kind == "resize":
                continue
            if kind == "stop":
                await ws.close()
                break
        await ws.send_json({"type": "error", "message": "Invalid terminal event."})
    return ws
