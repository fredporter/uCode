"""Sprint 9 Amiga spike probe: host facts, read-only (stdlib only).

Reports whether any Amiga emulator/core binary, Kickstart image, or disk
media exists on this host, and classifies each required capability as
``present``/``absent``. The probe never downloads, boots, or writes anything;
its job is to keep the spike's "blocked" verdicts mechanical. Re-run after
any Depot change: if a Kickstart or emulator binary appears, the verdict in
``research.md`` must be revisited before any catalogue promotion.

Run: ``python3 programs/amiga/probe.py`` from the repo root.
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
AMIGA_DIR = REPO_ROOT / "programs/amiga"

EMULATOR_CANDIDATES = ("fs-uae", "amiberry", "uae", "vamiga", "puae", "e-uae")
KICKSTART_SUFFIXES = (".rom", ".kick", ".bin")
MEDIA_SUFFIXES = (".adf", ".dms", ".ipf", ".hdf", ".lha")


def _find_under(root: Path, suffixes: tuple[str, ...]) -> list[str]:
    if not root.is_dir():
        return []
    return [
        str(path.relative_to(REPO_ROOT))
        for path in sorted(root.rglob("*"))
        if path.is_file() and path.suffix.lower() in suffixes
    ]


def _depot_amiga_artifacts() -> list[str]:
    depot = Path.home() / "Code" / "Depot"
    if not depot.is_dir():
        return []
    names: list[str] = []
    for base in (depot, depot / "artifacts"):
        if not base.is_dir():
            continue
        for path in sorted(base.iterdir()):
            name = path.name.lower()
            if "amiga" in name or "uae" in name or "kickstart" in name:
                names.append(str(path.relative_to(depot)))
    return names


def probe_host() -> dict:
    """Return the probe report as a dict (used by tests and the CLI below)."""
    on_path = {name: shutil.which(name) for name in EMULATOR_CANDIDATES}
    kickstarts = _find_under(AMIGA_DIR, KICKSTART_SUFFIXES)
    media = _find_under(AMIGA_DIR, MEDIA_SUFFIXES)
    depot = _depot_amiga_artifacts()
    emulator_present = any(on_path.values())

    def probe(status: str, note: str) -> dict:
        return {"status": status, "note": note}

    probes = {
        "emulator_core": probe(
            "present" if emulator_present else "absent",
            "Amiga emulator/core binary on PATH; not verified — no pinned "
            "core, version, or Depot digest exists for this spike"
            if emulator_present
            else "No Amiga emulator/core binary on PATH; not verified — "
            "input/video/audio probes require a pinned core first",
        ),
        "kickstart": probe(
            "present" if kickstarts else "absent",
            "Kickstart image(s) found under programs/amiga/; user-supplied "
            "only, fingerprint still required before any claim"
            if kickstarts
            else "No Kickstart ROM in the repository (user-supplied only, "
            "never committed); not verified until a lawful image is "
            "fingerprinted",
        ),
        "disk_media": probe(
            "present" if media else "absent",
            "Disk media found under programs/amiga/; user-supplied only, "
            "checksums still required"
            if media
            else "No Amiga disk media in the repository (user-supplied "
            "only, never committed); not verified until an image is "
            "fingerprinted",
        ),
        "depot_artefact": probe(
            "present" if depot else "absent",
            "Depot Amiga/kickstart artefact(s) present; pin digest in the "
            "capsule before any claim"
            if depot
            else "No Amiga or Kickstart artefact in ~/Code/Depot; not "
            "verified — a Depot-pinned core is the install path",
        ),
        "input_video_audio": probe(
            "blocked",
            "Blocked until an emulator/core is pinned: keyboard, pointer "
            "(mouse/trackball), gamepad, video timing/scaling and audio "
            "cannot be probed without a running core",
        ),
    }
    if emulator_present and kickstarts and media:
        verdict = "media-and-core-present-probe-next"
    elif emulator_present or kickstarts or media or depot:
        verdict = "partially-present-not-verified"
    else:
        verdict = "blocked-no-emulator-no-media"
    return {
        "format": "ucode-amiga-research-probe/1",
        "emulator_on_path": on_path,
        "kickstart_files": kickstarts,
        "media_files": media,
        "depot_artifacts": depot,
        "kickstart_present": bool(kickstarts),
        "media_present": bool(media),
        "probes": probes,
        "verdict": verdict,
    }


def main() -> int:
    print(json.dumps(probe_host(), indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
