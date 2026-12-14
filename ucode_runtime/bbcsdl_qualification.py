"""Qualify the Depot BBC BASIC for SDL (Linux) archive on revival hardware.

Owner: uCode runtime. This module is the *only* place that knows what
"the BBC BASIC SDL archive is qualified" means, so the claim cannot drift
between the drill script, the tests and the lessons.

Ladder (mirrored in device-capabilities authoring.rungs):
``unverified`` datasheet/adoption only; ``observed`` a capture saw a real
machine; ``verified`` a profile reproduced offline on that hardware class;
``qualified`` shipped in an edition.

``bbcbasic-sdl-linux`` today sits at ``unverified``: drill-verified as
bytes (952 files, keywords reference present) but never executed on a
revival target. This pass: pick a Linux-fit target from the device
library, require the ``observed`` rung (capture itself runs host-side in
uCore; this module only reads the rung), reproduce an offline restore
(byte-identical unpack of the Depot pin into a disposable root), and
record evidence. Execution (SDL2 libs + display/headless run on the
target) stays ``blocked`` here, so the runtime stays ``unverified`` and
no lesson may teach a dependency on it. Pure stdlib; no subprocess.
"""

from __future__ import annotations

import hashlib
import re
import zipfile
from pathlib import Path
from typing import Any, Mapping

ARTIFACT_ID = "bbcbasic-sdl-linux"
ARTIFACT_RELATIVE_PATH = "artifacts/asset/bbclinux.zip"
EXPECTED_SHA256 = "8673856a9b9ba96e153a0d22836aa0182b0fe8f834c974a2483fa5a849721e60"
EXPECTED_SIZE_BYTES = 22632505
EXPECTED_FILE_COUNT = 952  # files (dirs excluded); drill-verified count
UPSTREAM_URL = "https://www.bbcbasic.co.uk/bbcsdl/index.html"
ENGINE_MEMBER = "bbcsdl"
KEYWORDS_MEMBER = "examples/keywords.txt"
KEYWORDS_PROGRAM_MEMBER = "examples/keywords.bbc"
INSTALL_MEMBER = "install64.txt"
SDL_PACKAGES = ("libsdl2-2.0-0", "libsdl2-ttf-2.0-0", "libsdl2-net-2.0-0")
ELFCLASS64 = 2
EM_X86_64 = 62
LINUX_PROFILE_FITS = ("cinnamon-full", "xfce-light", "linux-x86_64", "linux")
RUNGS = ("unverified", "observed", "verified", "qualified")
_SDL_PACKAGE_RE = re.compile(r"libsdl2[-\w.]*")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def elf_machine(data: bytes) -> dict[str, Any]:
    """Read EI_CLASS/e_machine from an ELF header without executing it."""
    if len(data) < 20 or data[:4] != b"\x7fELF":
        return {"is_elf": False}
    order = "little" if data[5] != 2 else "big"
    return {
        "is_elf": True,
        "ei_class": data[4],
        "machine": int.from_bytes(data[18:20], order),
    }


def linux_targets(dataset: Mapping[str, Any] | None) -> list[dict[str, Any]]:
    """Records whose profile fit can run a Linux x86-64 binary.

    Candidates only: a run claim additionally needs the observed rung
    (see assess()).
    """
    if not isinstance(dataset, Mapping):
        return []
    targets: list[dict[str, Any]] = []
    for record in dataset.get("records") or []:
        if not isinstance(record, Mapping):
            continue
        fit = (record.get("provisioning") or {}).get("profile_fit") or []
        if not any(name in LINUX_PROFILE_FITS for name in fit):
            continue
        targets.append({
            "id": str(record.get("id", "")),
            "model": str(record.get("model", "")),
            "class": str(record.get("class", "")),
            "profile_fit": list(fit),
            "rung": str((record.get("verification") or {}).get("level", "unverified")),
            "flash_eligible": bool((record.get("provisioning") or {}).get("flash_eligible", False)),
        })
    return sorted(targets, key=lambda item: item["id"])


def check_archive(zip_path: Path) -> dict[str, Any]:
    """Inspect the Depot zip: pin, member digests, ELF and keywords.

    Never extracts to a host path and never executes the engine; the
    drill script owns extraction into its disposable root.
    """
    result: dict[str, Any] = {
        "path": str(zip_path), "sha256": None, "size_bytes": None,
        "pin_matches": False, "file_count": None, "members": {}, "problems": [],
    }
    if not zip_path.is_file():
        result["problems"].append(f"Depot artifact missing: {zip_path}")
        return result
    result["sha256"] = sha256_of(zip_path)
    result["size_bytes"] = zip_path.stat().st_size
    result["pin_matches"] = (
        result["sha256"] == EXPECTED_SHA256
        and result["size_bytes"] == EXPECTED_SIZE_BYTES
    )
    if not result["pin_matches"]:
        result["problems"].append("Depot pin mismatch: sha256/size differ from the recorded pin")
    try:
        archive = zipfile.ZipFile(zip_path)
    except (OSError, zipfile.BadZipFile) as exc:
        result["problems"].append(f"unreadable zip: {exc}")
        return result
    with archive:
        infos = archive.infolist()
        result["file_count"] = len([i for i in infos if not i.is_dir()])
        if result["file_count"] != EXPECTED_FILE_COUNT:
            result["problems"].append(f"expected {EXPECTED_FILE_COUNT} files, found {result['file_count']}")
        names = {i.filename for i in infos}
        for member in (ENGINE_MEMBER, KEYWORDS_MEMBER, KEYWORDS_PROGRAM_MEMBER, INSTALL_MEMBER):
            if member not in names:
                result["problems"].append(f"member missing: {member}")
                continue
            data = archive.read(member)
            entry: dict[str, Any] = {"size_bytes": len(data), "sha256": sha256_bytes(data)}
            if member == ENGINE_MEMBER:
                info = elf_machine(data)
                entry["elf"] = info
                entry["is_linux_x86_64"] = bool(
                    info.get("is_elf") and info.get("ei_class") == ELFCLASS64
                    and info.get("machine") == EM_X86_64)
                if not entry["is_linux_x86_64"]:
                    result["problems"].append("bbcsdl member is not a 64-bit x86-64 ELF")
            if member == KEYWORDS_MEMBER:
                text = data.decode("utf-8", errors="replace")
                entry["lines"] = len([l for l in text.splitlines() if l.strip()])
                entry["has_keywords"] = "Keyword" in text
                if not entry["has_keywords"]:
                    result["problems"].append("keywords reference has no Keyword column")
            if member == INSTALL_MEMBER:
                text = data.decode("utf-8", errors="replace")
                entry["sdl_packages"] = sorted(set(_SDL_PACKAGE_RE.findall(text)))
                entry["names_sdl_packages"] = all(p in text for p in SDL_PACKAGES)
            result["members"][member] = entry
    return result


def _manifest_record(manifest: Mapping[str, Any] | None) -> dict[str, Any] | None:
    if not isinstance(manifest, Mapping):
        return None
    record = manifest.get(ARTIFACT_ID)
    return dict(record) if isinstance(record, Mapping) else None


def assess(*, manifest: Mapping[str, Any] | None, dataset: Mapping[str, Any] | None, archive: Mapping[str, Any]) -> dict[str, Any]:
    """Combine Depot pin + device library + archive inspection into evidence.

    Verdict is ``blocked`` or ``restore-reproduced`` (bytes restore offline
    but execution unproven). Never ``verified``: only a real run on an
    observed target may claim that, and that gate stays blocked here.
    """
    record = _manifest_record(manifest)
    targets = linux_targets(dataset)
    observed = [t for t in targets if t["rung"] in ("observed", "verified", "qualified")]
    problems: list[str] = [str(p) for p in archive.get("problems") or []]
    if record is None:
        problems.append(f"Depot manifest has no {ARTIFACT_ID!r} record")
        manifest_ok = False
    else:
        manifest_ok = (
            record.get("sha256") == EXPECTED_SHA256
            and record.get("size_bytes") == EXPECTED_SIZE_BYTES
            and record.get("relative_path") == ARTIFACT_RELATIVE_PATH)
        if not manifest_ok:
            problems.append("Depot manifest pin disagrees with the recorded pin")
    if not targets:
        problems.append("no device-library record has a Linux profile fit")
    if not observed:
        problems.append("no Linux revival target is at the observed rung; capture one (Lesson 2) before any run claim")
    engine = (archive.get("members") or {}).get(ENGINE_MEMBER) or {}
    keywords = (archive.get("members") or {}).get(KEYWORDS_MEMBER) or {}
    restore_ok = bool(archive.get("pin_matches")) and manifest_ok and not [x for x in problems if "observed rung" not in x and "Linux profile fit" not in x]
    return {
        "format": "ucode-bbcsdl-linux-qualification/1",
        "artifact": ARTIFACT_ID,
        "relative_path": ARTIFACT_RELATIVE_PATH,
        "expected_sha256": EXPECTED_SHA256,
        "expected_size_bytes": EXPECTED_SIZE_BYTES,
        "upstream_url": UPSTREAM_URL,
        "manifest_present": record is not None,
        "manifest_pin_ok": manifest_ok,
        "archive_sha256": archive.get("sha256"),
        "archive_size_bytes": archive.get("size_bytes"),
        "pin_matches": bool(archive.get("pin_matches")),
        "file_count": archive.get("file_count"),
        "expected_file_count": EXPECTED_FILE_COUNT,
        "engine": engine,
        "engine_is_linux_x86_64": bool(engine.get("is_linux_x86_64")),
        "keywords_reference_present": bool(keywords.get("has_keywords")),
        "keywords_member": KEYWORDS_MEMBER,
        "sdl_packages": list(SDL_PACKAGES),
        "targets": targets,
        "observed_targets": observed,
        "chosen_target": observed[0]["id"] if observed else (targets[0]["id"] if targets else None),
        "capture": {"rung": "required:observed", "state": "observed" if observed else "pending",
                    "note": "Capture runs on the target host (device_capture); this module only reads the rung. No bundle is faked."},
        "restore": {"state": "reproduced-offline" if restore_ok else "blocked", "offline": True,
                    "note": "qualify_bbcsdl_linux.py unpacks the Depot pin into a disposable root, no network, byte-identical. Proves bytes, not execution."},
        "execution": {"state": "blocked",
                      "note": "Linux x86-64 SDL2 binary; needs libsdl2-2.0-0/-ttf/-net on an observed Linux target (or x86-64 VM of that class) plus a display/headless run. None recorded this round."},
        "verdict": "restore-reproduced" if restore_ok else "blocked",
        "runtime_rung": "unverified",
        "may_teach_dependency": False,
        "problems": problems,
    }
