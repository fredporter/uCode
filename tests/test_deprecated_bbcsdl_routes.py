"""Sprint 1 S5: retired /api/bbcsdl/* routes return 410 and never dispatch."""

from __future__ import annotations

import asyncio

from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer

import ucode_runtime
from ucode_runtime.bbcsdl import register_bbcsdl_routes


def test_package_imports_clean() -> None:
    assert callable(ucode_runtime.register_bbcsdl_routes)


def test_bbcsdl_routes_return_410() -> None:
    async def exercise() -> None:
        app = web.Application()
        register_bbcsdl_routes(app, ceefax_store=None)
        client = TestClient(TestServer(app))
        await client.start_server()
        try:
            for method, path in (
                ("POST", "/api/bbcsdl/exec"),
                ("GET", "/api/bbcsdl/teletext"),
                ("POST", "/api/bbcsdl/teletext"),
            ):
                resp = await client.request(method, path, json={"command": "PRINT 42"})
                assert resp.status == 410, (method, path, resp.status)
                body = await resp.json()
                assert body["code"] == "gone"
                assert body["successor"] == "ucode-session/1"
        finally:
            await client.close()

    asyncio.run(exercise())


def test_no_live_route_into_mock_dispatcher() -> None:
    import pathlib

    source = pathlib.Path(ucode_runtime.bbcsdl.__file__).read_text(encoding="utf-8")
    assert "gridcore_adapter.py" not in source.split("def register_bbcsdl_routes", 1)[1]
    assert "create_subprocess" not in source
