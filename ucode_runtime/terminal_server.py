"""Standalone Terminal host (Sprint B0): one command, no manual wiring.

``python3 -m ucode_runtime.terminal_server`` starts a single aiohttp host
that serves both halves of the B0 acceptance sequence:

- the unified shell PTY at ``/api/terminal/runtime/ws`` (one shell-first
  session per ``session`` id; ``basic`` / ``bbcbasic`` enter the pinned,
  Depot-verified BBC BASIC Console, ``QUIT`` returns to the shell), and
- the in-repo demo page (``packages/viewport-renderer/demo`` over the built
  bundle in ``packages/viewport-renderer/dist``) whose Terminal tab connects
  to that socket with no runtime selector and no developer-only environment.

The route registrars are the same ones aiohttp hosts (uCore) already use
(``register_terminal_routes`` / ``register_runtime_info_routes`` /
``register_depot_routes``); this module only composes them and owns the
process lifecycle (sessions are stopped on shutdown). It binds loopback by
default, matching the trusted-localhost terminal contract (decision D2).

Run the frontend build first if the demo page reports missing bundles:
``npm run build`` in ``packages/viewport-renderer``.
"""

from __future__ import annotations

import argparse
import os
from pathlib import Path

from aiohttp import web

from .depot_status import register_depot_routes
from .interpreter_session import interpreter_sessions
from .runtime_info import register_runtime_info_routes
from .terminal_runtime import register_terminal_routes

REPO_ROOT = Path(__file__).resolve().parents[1]
DEMO_DIR = REPO_ROOT / "packages/viewport-renderer" / "demo"
DIST_DIR = REPO_ROOT / "packages/viewport-renderer" / "dist"

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8484


async def _root_redirect(_request: web.Request) -> web.Response:
    return web.HTTPFound("/demo/index.html")


async def _close_sessions(_app: web.Application) -> None:
    await interpreter_sessions.close()


def build_terminal_app(
    demo_dir: Path | str | None = None,
    dist_dir: Path | str | None = None,
) -> web.Application:
    """Compose the standalone host: terminal WS + info/depot + demo statics.

    Static mounts are added only when their directories exist, so the WS
    route works in a bare checkout (e.g. probe-only use) and the missing
    frontend build is a visible 404 on the page, not a crashed server.
    """
    app = web.Application()
    register_terminal_routes(app)
    register_runtime_info_routes(app)
    register_depot_routes(app)

    demo = Path(demo_dir) if demo_dir is not None else DEMO_DIR
    dist = Path(dist_dir) if dist_dir is not None else DIST_DIR
    if demo.is_dir():
        app.router.add_static("/demo", str(demo))
    if dist.is_dir():
        app.router.add_static("/dist", str(dist))
    app.router.add_get("/", _root_redirect)
    app.on_cleanup.append(_close_sessions)
    return app


def _env_port() -> int:
    try:
        return int(os.environ.get("UCODE_TERMINAL_PORT", "") or DEFAULT_PORT)
    except ValueError:
        return DEFAULT_PORT


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        prog="ucode-terminal-server",
        description="Serve the uCode Terminal demo and its unified shell PTY WebSocket.",
    )
    parser.add_argument(
        "--host",
        default=os.environ.get("UCODE_TERMINAL_HOST", DEFAULT_HOST),
        help=f"bind host (default {DEFAULT_HOST}, or $UCODE_TERMINAL_HOST)",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=_env_port(),
        help=f"bind port (default {DEFAULT_PORT}, or $UCODE_TERMINAL_PORT)",
    )
    args = parser.parse_args(argv)
    if not 0 <= args.port <= 65535:
        parser.error("port must be from 0 to 65535")

    app = build_terminal_app()
    if not DEMO_DIR.is_dir() or not DIST_DIR.is_dir():
        print(
            "warning: demo/dist not found; the terminal socket still serves. "
            "Run `npm run build` in packages/viewport-renderer for the demo page."
        )
    print(f"uCode Terminal: http://{args.host}:{args.port}/ (Terminal tab in the demo page)")
    web.run_app(app, host=args.host, port=args.port)


if __name__ == "__main__":
    main()
