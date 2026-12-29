"""Serve the shipped classic teletext page sets to the reader surface.

The sets live in ``library/teletext/<name>/`` (manifest + page JSON,
schema ``ucode.teletext.edition/1``). This registrar exposes them
read-only so the MarkSmith Teletext reader (and the Media spread) can
load them with gridcore's ``loadAfterHoursEdition`` instead of showing
sample pages. No writes, no directory listing beyond set names, and
file access is confined to a set directory's manifest-listed files.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from aiohttp import web

SETS_CONTRACT = "ucode-teletext-sets/1"
REPO_ROOT = Path(__file__).resolve().parents[1]
TELETEXT_ROOT = REPO_ROOT / "library" / "teletext"
_NAME = re.compile(r"^[a-z0-9][a-z0-9-]*$")
_FILE = re.compile(r"^(manifest\.json|p\d{3}\.json)$")


def _set_dirs(root: Path = TELETEXT_ROOT) -> list[Path]:
    if not root.is_dir():
        return []
    return sorted(
        child for child in root.iterdir()
        if child.is_dir() and _NAME.match(child.name)
        and (child / "manifest.json").is_file()
    )


def teletext_sets(root: Path = TELETEXT_ROOT) -> dict[str, Any]:
    """Index of shipped sets: name, geometry, page numbers. Never writes."""
    sets: list[dict[str, Any]] = []
    for directory in _set_dirs(root):
        try:
            manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if manifest.get("schema") != "ucode.teletext.edition/1":
            continue
        pages = [entry.get("page") for entry in manifest.get("pages", [])
                 if isinstance(entry, dict) and isinstance(entry.get("page"), int)]
        sets.append({
            "name": directory.name,
            "collection": manifest.get("collection", directory.name),
            "columns": manifest.get("columns"),
            "rows": manifest.get("rows"),
            "pageBase": manifest.get("page_base"),
            "pages": sorted(pages),
            "baseUrl": f"/api/ucode/teletext/sets/{directory.name}",
        })
    return {"format": SETS_CONTRACT, "sets": sets,
            "setCount": len(sets),
            "pageCount": sum(len(s["pages"]) for s in sets)}


def register_teletext_sets_routes(app: web.Application) -> None:
    async def index(_request: web.Request) -> web.Response:
        return web.json_response(teletext_sets())

    async def file(request: web.Request) -> web.Response:
        name = request.match_info["name"]
        filename = request.match_info["file"]
        if not _NAME.match(name) or not _FILE.match(filename):
            raise web.HTTPNotFound()
        directory = (TELETEXT_ROOT / name).resolve()
        if not directory.is_relative_to(TELETEXT_ROOT.resolve()):
            raise web.HTTPNotFound()
        path = directory / filename
        if not path.is_file():
            raise web.HTTPNotFound()
        return web.FileResponse(path, headers={"Content-Type": "application/json"})

    app.router.add_get("/api/ucode/teletext/sets", index)
    app.router.add_get("/api/ucode/teletext/sets/{name}/{file}", file)
