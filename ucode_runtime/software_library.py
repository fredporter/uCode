"""Curated uCode Software Library catalogue and launch-plan API."""

from __future__ import annotations

import json
import hashlib
import re
from pathlib import Path
from typing import Any

from aiohttp import web

from ucode_runtime.connector import (
    LENS_COVERAGE_LEVELS,
    check_permissions_policy,
    load_manifest,
    match_edition,
    normalize_permissions,
    validate_lens_file,
    validate_skin_file,
)
from ucode_runtime.tile_emulator import emulator_fingerprint

REPO_ROOT = Path(__file__).resolve().parents[1]
CATALOGUE_PATH = REPO_ROOT / "library/catalogue.json"
LAUNCHABLE_STATUSES = {"configured", "verified", "enhanced", "release"}
MAX_TEXT_ASSET_BYTES = 256_000

# Runtimes the Library can start from the catalogue. ``bbc-console`` launches
# through the unified Terminal PTY; ``pinned-tile-emulator`` launches through
# the pinned tile-emulator capsule adapter (Sprint 8), whose engine digest is
# verified against the capsule record before launch. Any other runtime value
# (``bbc-emulator``, ``container``, ``amiga-emulator``) names an intended
# adapter with no pinned engine yet, so the title stays blocked.
LAUNCHABLE_RUNTIMES = {"bbc-console", "pinned-tile-emulator"}


def load_catalogue(path: Path | None = None) -> dict[str, Any]:
    catalogue_path = path or CATALOGUE_PATH
    payload = json.loads(catalogue_path.read_text(encoding="utf-8"))
    if payload.get("format") != "ucode-library/1" or not isinstance(payload.get("titles"), list):
        raise ValueError("Invalid uCode Software Library catalogue")
    return payload


def _entry_path(item: dict[str, Any]) -> Path:
    return (REPO_ROOT / str(item.get("entry", ""))).resolve()


def _evidence_path(item: dict[str, Any]) -> Path | None:
    value = str(item.get("evidence", ""))
    return (REPO_ROOT / value).resolve() if value else None


def _entry_available(item: dict[str, Any]) -> bool:
    entry = _entry_path(item)
    return entry.is_file() and entry.is_relative_to(REPO_ROOT)


def _evidence_record(item: dict[str, Any]) -> dict[str, Any] | None:
    path = _evidence_path(item)
    if path is None or not path.is_file() or not path.is_relative_to(REPO_ROOT):
        return None
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return payload if isinstance(payload, dict) else None


def _connector_path(value: str) -> Path | None:
    """Resolve a catalogue connector reference to a repository file, or None.

    References that escape the repository are refused, mirroring the entry and
    evidence path guards.
    """
    path = (REPO_ROOT / value).resolve()
    return path if path.is_relative_to(REPO_ROOT) else None


def _permissions_failure(manifest: dict[str, Any], label: str) -> str | None:
    """Why a connector's declared permissions exceed policy, or None.

    Shape validation (``validate_skin`` / ``validate_lens``) has already run by
    the time this is consulted; this is the Sprint 10 enforcement half — the
    grant a connector asks for must fit inside the Library ceiling
    (``PERMISSION_POLICY_CEILING``), because ``validate_*`` alone would happily
    accept ``max_memory_mb: 100000`` or a network grant nobody will honour.
    """
    violations = check_permissions_policy(manifest.get("permissions"))
    if violations:
        return f"{label} connector permissions exceed policy: {violations[0].message}"
    return None


def _connector_failure(item: dict[str, Any]) -> str | None:
    """Why a referenced connector cannot gate launch, or None when it can.

    A title is only launchable when every connector it references validates
    against its canonical contract, matches the exact edition, and declares
    permissions inside the connector policy ceiling. Titles that reference no
    connector (a research record or a capsule with no LENS) are not blocked by
    this check.
    """
    lens = item.get("lens") if isinstance(item.get("lens"), dict) else {}
    coverage = lens.get("coverage")
    if coverage is not None and coverage not in LENS_COVERAGE_LEVELS:
        return f"LENS coverage {coverage!r} is not a recognised level"

    connector_ref = lens.get("connector")
    if connector_ref:
        path = _connector_path(str(connector_ref))
        if path is None:
            return "LENS connector reference escapes the repository"
        if not validate_lens_file(path).valid:
            return "LENS connector does not validate against ucode-lens/1"
        try:
            manifest = load_manifest(path)
        except (OSError, ValueError, RuntimeError):
            return "LENS connector could not be loaded"
        if manifest.get("coverage") != coverage:
            return "LENS connector coverage does not match the catalogue"
        if not match_edition(manifest, edition=str(item.get("id", ""))).matched:
            return "LENS connector does not match this edition"
        permissions_failure = _permissions_failure(manifest, "LENS")
        if permissions_failure:
            return permissions_failure

    for skin in item.get("skins") or []:
        skin_ref = skin.get("path") if isinstance(skin, dict) else None
        if not skin_ref:
            continue
        path = _connector_path(str(skin_ref))
        if path is None:
            return "SKIN connector reference escapes the repository"
        if not validate_skin_file(path).valid:
            return f"SKIN connector {skin.get('id', skin_ref)!r} does not validate against ucode-skin/1"
        try:
            skin_manifest = load_manifest(path)
        except (OSError, ValueError, RuntimeError):
            return f"SKIN connector {skin.get('id', skin_ref)!r} could not be loaded"
        permissions_failure = _permissions_failure(skin_manifest, "SKIN")
        if permissions_failure:
            return permissions_failure

    return None


def _capsule_engine_failure(item: dict[str, Any]) -> str | None:
    """Why a pinned-emulator capsule cannot certify its engine, or None.

    Only ``pinned-tile-emulator`` titles carry a ``capsule`` record: its
    ``runtime.engineSha256`` must match the adapter source fingerprint, the
    same way the Depot BBC Console digest pins the console engine. A title
    that claims the pinned runtime without that record (or with a stale
    digest) is not launchable, so an edited adapter can never silently
    change what a verified capsule runs.
    """
    if str(item.get("runtime", "")) != "pinned-tile-emulator":
        return None
    capsule_ref = item.get("capsule")
    if not capsule_ref:
        return "Pinned emulator capsule record is not recorded"
    path = _connector_path(str(capsule_ref))
    if path is None or not path.is_file():
        return "Pinned emulator capsule record is unavailable"
    try:
        from ucode_runtime.capsule_package import load_yaml_simple

        capsule = load_yaml_simple(path)
    except (OSError, ValueError, RuntimeError):
        return "Pinned emulator capsule record could not be read"
    engine = capsule.get("runtime") if isinstance(capsule.get("runtime"), dict) else {}
    pinned = str(engine.get("engineSha256", ""))
    if not pinned:
        return "Pinned emulator capsule does not record an engine checksum"
    try:
        actual = emulator_fingerprint()
    except OSError:
        return "Pinned emulator engine is unavailable"
    if actual.lower() != pinned.lower():
        return "Emulator engine checksum does not match the capsule record"
    return None


def _verification_failure(item: dict[str, Any]) -> str | None:
    """Why this edition cannot be certified, or None when it can.

    One predicate drives the catalogue list, the probe and the launch plan so a
    title can never be shown as launchable and then refuse to open.
    """
    if item.get("mediaPolicy") == "user-supplied":
        return "User-supplied media required"
    if item.get("status") not in LAUNCHABLE_STATUSES:
        return "Edition is not marked launchable"
    if str(item.get("runtime", "")) not in LAUNCHABLE_RUNTIMES:
        return f"Runtime '{item.get('runtime', '')}' cannot launch from the Library"
    capsule_failure = _capsule_engine_failure(item)
    if capsule_failure:
        return capsule_failure
    if not _entry_available(item):
        return "Capsule entry is missing"
    connector_failure = _connector_failure(item)
    if connector_failure:
        return connector_failure
    evidence = _evidence_record(item)
    if evidence is None:
        return "Compatibility evidence is not recorded"
    expected = evidence.get("entrySha256")
    if not expected:
        return "Compatibility evidence does not record an entry checksum"
    actual = hashlib.sha256(_entry_path(item).read_bytes()).hexdigest()
    if actual != expected:
        return "Entry checksum does not match compatibility evidence"
    return None


def catalogue_titles() -> list[dict[str, Any]]:
    titles = load_catalogue()["titles"]
    result: list[dict[str, Any]] = []
    for item in titles:
        failure = _verification_failure(item)
        result.append(
            {
                **item,
                "available": _entry_available(item),
                "launchable": failure is None,
                "launchBlockedReason": failure,
            }
        )
    return result


def catalogue_title(title_id: str) -> dict[str, Any]:
    item = next((title for title in catalogue_titles() if title.get("id") == title_id), None)
    if item is None:
        raise KeyError(title_id)
    return item


def _catalogue_text_asset(relative_path: str) -> dict[str, Any] | None:
    if not relative_path:
        return None
    path = (REPO_ROOT / relative_path).resolve()
    if not path.is_file() or not path.is_relative_to(REPO_ROOT):
        return None
    size = path.stat().st_size
    if size > MAX_TEXT_ASSET_BYTES:
        return {"path": relative_path, "available": False, "reason": "Text asset exceeds the Library preview limit"}
    try:
        text = path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        return {"path": relative_path, "available": False, "reason": "Asset is not UTF-8 text"}
    return {"path": relative_path, "available": True, "text": text, "bytes": size}


def _lens_status(item: dict[str, Any]) -> dict[str, Any]:
    lens = item.get("lens") if isinstance(item.get("lens"), dict) else {}
    status: dict[str, Any] = {"coverage": lens.get("coverage")}
    connector_ref = lens.get("connector")
    if connector_ref:
        path = _connector_path(str(connector_ref))
        if path is None:
            status.update({"connector": str(connector_ref), "valid": False, "reason": "escapes-repository"})
        else:
            result = validate_lens_file(path)
            status.update({
                "connector": str(connector_ref),
                "valid": result.valid,
                "diagnostics": [d.to_dict() for d in result.diagnostics],
            })
            if result.valid:
                try:
                    manifest = load_manifest(path)
                    status["editionMatch"] = match_edition(
                        manifest, edition=str(item.get("id", ""))
                    ).to_dict()
                    # Sprint 10 productisation: report the *effective* grant
                    # (declared fields filled out to the safe defaults) and any
                    # policy-ceiling violations, so the title detail can show
                    # what the connector will actually be given.
                    status["permissions"] = normalize_permissions(manifest.get("permissions"))
                    violations = check_permissions_policy(manifest.get("permissions"))
                    status["permissionsPolicy"] = {
                        "withinPolicy": not violations,
                        "violations": [d.to_dict() for d in violations],
                    }
                except (OSError, ValueError, RuntimeError):
                    status["valid"] = False
                    status["reason"] = "unloadable"
    status["originalAvailable"] = True
    return status


def _skin_statuses(item: dict[str, Any]) -> list[dict[str, Any]]:
    skins: list[dict[str, Any]] = []
    for skin in item.get("skins") or []:
        if not isinstance(skin, dict):
            continue
        entry: dict[str, Any] = {"id": skin.get("id")}
        skin_ref = skin.get("path")
        if skin_ref:
            entry["path"] = str(skin_ref)
            path = _connector_path(str(skin_ref))
            if path is None:
                entry.update({"valid": False, "reason": "escapes-repository"})
            else:
                result = validate_skin_file(path)
                entry.update({
                    "valid": result.valid,
                    "diagnostics": [d.to_dict() for d in result.diagnostics],
                })
                if result.valid:
                    try:
                        skin_manifest = load_manifest(path)
                    except (OSError, ValueError, RuntimeError):
                        entry["valid"] = False
                        entry["reason"] = "unloadable"
                    else:
                        entry["permissions"] = normalize_permissions(
                            skin_manifest.get("permissions")
                        )
                        violations = check_permissions_policy(skin_manifest.get("permissions"))
                        entry["permissionsPolicy"] = {
                            "withinPolicy": not violations,
                            "violations": [d.to_dict() for d in violations],
                        }
        else:
            entry["valid"] = None
            entry["reason"] = "builtin"
        skins.append(entry)
    return skins


def title_detail(title_id: str) -> dict[str, Any]:
    item = catalogue_title(title_id)
    source = None
    if item.get("mediaPolicy") != "user-supplied":
        source = _catalogue_text_asset(str(item.get("entry", "")))
    learning = [
        asset
        for asset in (
            _catalogue_text_asset(str(path)) for path in item.get("learning", [])
        )
        if asset is not None
    ]
    evidence = None
    evidence_path = str(item.get("evidence", ""))
    if evidence_path:
        asset = _catalogue_text_asset(evidence_path)
        if asset and asset.get("available"):
            evidence = json.loads(str(asset["text"]))
    lens_status = _lens_status(item)
    skins = _skin_statuses(item)
    media_record = item.get("media") if isinstance(item.get("media"), dict) else {}
    media_state = (
        "ready"
        if item.get("mediaPolicy") == "catalogue-owned" and item.get("available")
        else "edition-required"
        if item.get("mediaPolicy") == "user-supplied" and not media_record.get("checksums")
        else "missing"
        if item.get("mediaPolicy") == "user-supplied"
        else "research"
    )
    return {
        "format": "ucode-library-title/1",
        "title": item,
        "source": source,
        "learning": learning,
        "evidence": evidence,
        "lens": lens_status,
        "skins": skins,
        "media": {
            "policy": item.get("mediaPolicy"),
            "state": media_state,
            **media_record,
        },
    }


def probe_capsule(title_id: str) -> dict[str, Any]:
    item = catalogue_title(title_id)
    entry = (REPO_ROOT / str(item.get("entry", ""))).resolve()
    evidence_value = str(item.get("evidence", ""))
    evidence_path = (REPO_ROOT / evidence_value).resolve() if evidence_value else None
    return {
        "id": title_id,
        "state": "available" if item["available"] else "unavailable",
        "runtime": item.get("runtime"),
        "entry": entry.is_file() and entry.is_relative_to(REPO_ROOT),
        "evidence": bool(evidence_path and evidence_path.is_file() and evidence_path.is_relative_to(REPO_ROOT)),
        "launchable": item["launchable"],
    }


def verify_capsule(title_id: str) -> dict[str, Any]:
    item = catalogue_title(title_id)
    probe = probe_capsule(title_id)
    evidence_value = str(item.get("evidence", ""))
    if not evidence_value:
        return {**probe, "verified": False, "reason": "Compatibility evidence is not recorded"}
    evidence_path = (REPO_ROOT / evidence_value).resolve()
    if not evidence_path.is_file() or not evidence_path.is_relative_to(REPO_ROOT):
        return {**probe, "verified": False, "reason": "Compatibility evidence is unavailable"}
    evidence = json.loads(evidence_path.read_text(encoding="utf-8"))
    entry = (REPO_ROOT / str(item["entry"])).resolve()
    actual_hash = hashlib.sha256(entry.read_bytes()).hexdigest() if entry.is_file() else None
    expected_hash = evidence.get("entrySha256")
    verified = bool(probe["launchable"] and actual_hash and actual_hash == expected_hash)
    return {
        **probe,
        "verified": verified,
        "edition": evidence.get("edition"),
        "engine": evidence.get("engine"),
        "entrySha256": actual_hash,
        "reason": None if verified else "Entry checksum does not match compatibility evidence",
        "evidenceRecord": evidence,
    }


def launch_plan(title_id: str) -> dict[str, Any]:
    item = catalogue_title(title_id)
    if not item["launchable"]:
        # Same predicate as the list and the probe: one source of truth.
        return {
            "id": title_id,
            "launchable": False,
            "reason": item.get("launchBlockedReason") or "Capsule is not verified for launch",
        }
    entry = (REPO_ROOT / str(item["entry"])).resolve()
    if str(item.get("runtime", "")) == "pinned-tile-emulator":
        # The emulator capsule runs behind the tile-emulator adapter, not the
        # unified Terminal PTY. The launch plan names the adapter so the host
        # starts it explicitly; the BBC Console path is unchanged.
        return {
            "id": title_id,
            "launchable": True,
            "runtime": "pinned-tile-emulator",
            "adapter": "ucode_runtime/tile_emulator.py",
            "session": "capsule",
            "titleId": title_id,
            "entry": str(entry),
        }
    return {
        "id": title_id,
        "launchable": True,
        "runtime": "terminal",
        "protocol": "ucode-session/1",
        "session": "capsule",
        "titleId": title_id,
        "entry": str(entry),
    }


async def library_handler(_: web.Request) -> web.Response:
    return web.json_response({"format": "ucode-library/1", "titles": catalogue_titles()})


async def title_handler(request: web.Request) -> web.Response:
    try:
        return web.json_response(title_detail(request.match_info["title_id"]))
    except KeyError:
        raise web.HTTPNotFound(text="Unknown uCode title")


async def launch_handler(request: web.Request) -> web.Response:
    try:
        plan = launch_plan(request.match_info["title_id"])
    except KeyError:
        raise web.HTTPNotFound(text="Unknown uCode title")
    return web.json_response(plan, status=200 if plan["launchable"] else 409)


async def probe_handler(request: web.Request) -> web.Response:
    try:
        return web.json_response(probe_capsule(request.match_info["title_id"]))
    except KeyError:
        raise web.HTTPNotFound(text="Unknown uCode title")


async def verify_handler(request: web.Request) -> web.Response:
    try:
        result = verify_capsule(request.match_info["title_id"])
    except KeyError:
        raise web.HTTPNotFound(text="Unknown uCode title")
    return web.json_response(result, status=200 if result["verified"] else 409)


_SHA256_HEX = re.compile(r"^[0-9a-fA-F]{64}$")
MAX_MEDIA_BYTES = 64 * 1024 * 1024


def media_import_result(title_id: str, filename: str, data: bytes) -> dict[str, Any]:
    """Verify user-supplied media against the catalogue record.

    The guided flow never distributes proprietary media: the user supplies a
    lawfully held image, the Library checks its extension against the
    edition's accepted list and its SHA-256 against the edition's pinned
    checksums (when any are recorded), and reports the licence/provenance
    notice that must be shown before this step. Nothing is written to disk
    and no host path is ever exposed.
    """
    item = catalogue_title(title_id)
    media = item.get("media") if isinstance(item.get("media"), dict) else {}
    policy = item.get("mediaPolicy")
    accepted = [str(ext).lower() for ext in media.get("acceptedExtensions", [])]
    suffix = Path(filename).suffix.lower()
    digest = hashlib.sha256(data).hexdigest()
    pinned = [str(c).lower() for c in media.get("checksums", []) if isinstance(c, str)]
    extension_ok = suffix in accepted if accepted else False
    checksum_state = (
        "matched" if pinned and digest in pinned
        else "mismatch" if pinned
        else "not-pinned"
    )
    ready = policy == "user-supplied" and extension_ok and checksum_state == "matched"
    return {
        "format": "ucode-library-media/1",
        "id": title_id,
        "policy": policy,
        "edition": media.get("edition"),
        "licenceNotice": media.get("licenceNotice"),
        "nextStep": media.get("nextStep"),
        "filename": Path(filename).name,
        "acceptedExtensions": accepted,
        "extensionOk": extension_ok,
        "sha256": digest,
        "bytes": len(data),
        "checksumState": checksum_state,
        "pinnedChecksums": pinned,
        "ready": ready,
        "reason": (
            None if ready
            else "Media policy is not user-supplied, so no import is offered"
            if policy != "user-supplied"
            else f"Extension {suffix!r} is not accepted for this edition"
            if not extension_ok
            else "Checksum does not match the pinned edition checksums"
            if checksum_state == "mismatch"
            else "No checksum is pinned for this edition yet; the edition must be selected first"
        ),
    }


async def media_import_handler(request: web.Request) -> web.Response:
    try:
        catalogue_title(request.match_info["title_id"])
    except KeyError:
        raise web.HTTPNotFound(text="Unknown uCode title")
    if request.content_length and request.content_length > MAX_MEDIA_BYTES:
        raise web.HTTPRequestEntityTooLarge(
            text=f"Media exceeds the {MAX_MEDIA_BYTES}-byte import limit"
        )
    try:
        reader = await request.multipart()
    except (ValueError, RuntimeError):
        raise web.HTTPBadRequest(text="Expected a multipart/form-data media upload")
    field = None
    while True:
        part = await reader.next()
        if part is None:
            break
        if part.name == "media":
            field = part
            break
    if field is None or not field.filename:
        raise web.HTTPBadRequest(text="Missing 'media' file field")
    data = await field.read()
    result = media_import_result(
        request.match_info["title_id"], field.filename, data
    )
    return web.json_response(result, status=200 if result["ready"] else 409)


def register_software_library_routes(app: web.Application) -> None:
    app.router.add_get("/api/ucode/library", library_handler)
    app.router.add_get("/api/ucode/library/{title_id}", title_handler)
    app.router.add_post("/api/ucode/library/{title_id}/launch", launch_handler)
    app.router.add_post("/api/ucode/library/{title_id}/probe", probe_handler)
    app.router.add_post("/api/ucode/library/{title_id}/verify", verify_handler)
    app.router.add_post("/api/ucode/library/{title_id}/media-import", media_import_handler)
