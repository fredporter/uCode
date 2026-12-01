"""Read-only Sonic Depot status for the uCode prompt and host clients.

The Depot is the only acquisition path for uCode dependencies, tools and
assets (Sprint 0 decision 6). This module answers one question — is the retained
depot healthy — without writing, downloading or shelling out. Maintenance stays
in SonicScrewdriver (`sonic depot register`, `verify`, `gc`).

Root resolution follows the workspace contract: `SONIC_DEPOT_ROOT` when it is
configured, otherwise the visible `~/Code/Depot` retention boundary. The
`UDOS_HOME`-relative Sonic default is deliberately not used here, so a missing
visible depot reports as unavailable instead of silently reading another tree.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Mapping

from aiohttp import web

DEPOT_STATUS_CONTRACT = "ucode-depot-status/1"
MANIFEST_NAME = "depot_manifest.json"
DEFAULT_DEPOT_ROOT = Path.home() / "Code" / "Depot"


def resolve_depot_root(env: Mapping[str, str] | None = None) -> Path:
    """Return the effective depot root without touching the filesystem."""
    values = os.environ if env is None else env
    configured = str(values.get("SONIC_DEPOT_ROOT", "")).strip()
    if configured:
        return Path(configured).expanduser()
    return DEFAULT_DEPOT_ROOT


def format_bytes(value: int) -> str:
    """Render a byte count the same way the GridCore prompt does."""
    if not isinstance(value, int) or not value > 0:
        return "0 B"
    if value < 1024:
        return f"{value} B"
    if value < 1024 * 1024:
        return f"{round(value / 1024)} KB"
    return f"{value / (1024 * 1024):.1f} MB"


def depot_status(
    root: Path | str | None = None,
    env: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    """Read the depot manifest and report retained artifacts. Never writes."""
    depot_root = Path(root).expanduser() if root else resolve_depot_root(env)
    manifest_path = depot_root / MANIFEST_NAME
    status: dict[str, Any] = {
        "format": DEPOT_STATUS_CONTRACT,
        "state": "unavailable",
        "root": str(depot_root),
        "manifest": str(manifest_path),
        "artifacts": 0,
        "retainedBytes": 0,
        "reclaimableBytes": 0,
        "reclaimableNote": "reclaimable size requires a sonic depot gc plan",
        "missing": [],
        "reason": None,
    }

    if not depot_root.is_dir():
        status["reason"] = f"Depot root not found: {depot_root}"
        return status
    if not manifest_path.is_file():
        status["reason"] = f"No depot manifest at {manifest_path}"
        return status

    try:
        raw = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        status["reason"] = f"Depot manifest is unreadable: {exc}"
        return status
    if not isinstance(raw, dict):
        status["reason"] = "Depot manifest is not a record map"
        return status

    retained = 0
    missing: list[str] = []
    for artifact_id, record in raw.items():
        if not isinstance(record, dict):
            missing.append(str(artifact_id))
            continue
        relative = str(record.get("relative_path") or record.get("file_name") or "")
        if not relative:
            missing.append(str(artifact_id))
            continue
        artifact_path = depot_root / relative
        if record.get("kind") == "bundle":
            if artifact_path.is_dir():
                size = record.get("size_bytes")
                if type(size) is int and size >= 0:
                    retained += size
            else:
                missing.append(str(artifact_id))
        elif artifact_path.is_file():
            retained += artifact_path.stat().st_size
        else:
            missing.append(str(artifact_id))

    status["artifacts"] = len(raw)
    status["retainedBytes"] = retained
    status["missing"] = sorted(missing)
    status["state"] = "healthy" if not missing else "degraded"
    if missing:
        status["reason"] = "Registered artifacts are missing from the depot"
    return status


def depot_status_lines(status: dict[str, Any]) -> list[str]:
    """Render prompt lines that match the GridCore SONIC DEPOT STATUS output."""
    if status.get("state") == "unavailable":
        return [f"Sonic depot unavailable: {status.get('reason') or 'unknown error'}"]
    lines = [
        f"Depot:       {status.get('root', '')}",
        f"Artifacts:   {status.get('artifacts', 0)}",
        f"Retained:    {format_bytes(int(status.get('retainedBytes', 0)))}",
        f"Reclaimable: {format_bytes(int(status.get('reclaimableBytes', 0)))}",
    ]
    missing = status.get("missing") or []
    if missing:
        lines.append(f"Missing:     {', '.join(str(item) for item in missing)}")
    return lines


async def handle_depot_status(_: web.Request) -> web.Response:
    """GET /api/ucode/depot — read-only depot health for host clients."""
    return web.json_response(depot_status())


def register_depot_routes(app: web.Application) -> None:
    """Register the read-only depot status route."""
    app.router.add_get("/api/ucode/depot", handle_depot_status)
