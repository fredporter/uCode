"""BBCSDL runtime bridge provider (deprecated, Sprint 1 S5).

These routes spawned `runtimes/basic/bridge/gridcore_adapter.py` — a Python
mock dispatcher, not the real BBCSDL engine. They are retired in favour of
the canonical `ucode-session/1` lifecycle in `session_runtime.py` (real
Depot-verified engines via `basic_depot.py`). Every former route now
returns **410 Gone** and never spawns a subprocess. `register_bbcsdl_routes`
keeps its signature so existing host registration stays importable until the
uCore host removes it (D3); deleting the export is a follow-up once the host
confirms it no longer registers these routes.
"""

from __future__ import annotations

from typing import Any

from aiohttp import web


def register_bbcsdl_routes(app: web.Application, ceefax_store: Any = None) -> None:
    """Register retired BBCSDL bridge routes as 410 Gone (Sprint 1 S5).

    Kept importable for host compatibility; never spawns the mock
    `gridcore_adapter` dispatcher. Real engines are reached only through
    `ucode-session/1` (`session_runtime.py`).
    """
    del ceefax_store

    async def gone(_request: web.Request) -> web.Response:
        return web.json_response(
            {
                "error": "deprecated",
                "code": "gone",
                "message": (
                    "/api/bbcsdl/* was retired in Sprint 1 (it spawned a Python "
                    "mock dispatcher, not the real engine). Use ucode-session/1 "
                    "via handle_ucode_session_ws."
                ),
                "successor": "ucode-session/1",
            },
            status=410,
        )

    app.router.add_post("/api/bbcsdl/exec", gone)
    app.router.add_get("/api/bbcsdl/teletext", gone)
    app.router.add_post("/api/bbcsdl/teletext", gone)
