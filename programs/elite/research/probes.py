"""Sprint 9 read-only host probes for the Elite research capsule.

Prints the facts ``edition-selection.md`` rests on, so a future Depot change
can invalidate them mechanically instead of by memory. Stdlib only; reads the
filesystem and ``PATH`` and writes nothing.

Run: ``python3 programs/elite/research/probes.py`` from the repo root.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]

BBC_EMULATOR_CANDIDATES = (
    "fs-uae",
    "amiberry",
    "uae",
    "beebem",
    "b-em",
    "jsbeeb",
    "mame",
)

AMIGA_EMULATOR_CANDIDATES = ("fs-uae", "amiberry", "uae", "vamiga", "puae")


def _on_path(names: tuple[str, ...]) -> dict[str, str | None]:
    return {name: shutil.which(name) for name in names}


def _depot_bbc_artifacts() -> list[str]:
    depot = Path.home() / "Code" / "Depot"
    if not depot.is_dir():
        return []
    found: list[str] = []
    for path in sorted(depot.iterdir()):
        if path.is_file() and ("beeb" in path.name.lower() or "bbc" in path.name.lower()):
            found.append(path.name)
    artifacts = depot / "artifacts"
    if artifacts.is_dir():
        for path in sorted(artifacts.iterdir()):
            if path.is_file() and ("beeb" in path.name.lower() or "bbc" in path.name.lower()):
                found.append(f"artifacts/{path.name}")
    return found


def main() -> int:
    elite_entry = REPO_ROOT / "programs/elite/elite.ssd"
    prototype_entry = REPO_ROOT / "programs/elite/src/elite.bbc"
    evidence = json.loads(
        (REPO_ROOT / "programs/elite/evidence/compatibility.json").read_text(
            encoding="utf-8"
        )
    )
    prototype_sha = hashlib.sha256(prototype_entry.read_bytes()).hexdigest()
    report = {
        "format": "ucode-elite-research-probe/1",
        "bbc_emulator_on_path": _on_path(BBC_EMULATOR_CANDIDATES),
        "amiga_emulator_on_path": _on_path(AMIGA_EMULATOR_CANDIDATES),
        "depot_bbc_artifacts": _depot_bbc_artifacts(),
        "elite_media_present": elite_entry.is_file(),
        "elite_media_path": "programs/elite/elite.ssd",
        "prototype_entry_sha256": prototype_sha,
        "prototype_entry_matches_evidence": prototype_sha
        == evidence.get("entrySha256"),
        "prototype_engine": evidence.get("engine"),
    }
    print(json.dumps(report, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
