#!/usr/bin/env python3
"""Offline restore drill + evidence record for bbcbasic-sdl-linux.

Reads the visible Depot pin (~/Code/Depot/depot_manifest.json via
SONIC_DEPOT_ROOT), checks it against the recorded pin, unpacks the zip
into a disposable root (never the live Depot, never a host install),
proves byte-identity of the restored engine/keywords members, picks the
Linux-fit revival target from the device library, and writes the
qualification evidence JSON. No network, no execution, no boot media.

    python3 scripts/qualify_bbcsdl_linux.py --check   # report only
    python3 scripts/qualify_bbcsdl_linux.py           # drill + write evidence
    python3 scripts/qualify_bbcsdl_linux.py --evidence PATH --keep

Exit 0 = restore reproduced (or record consistent in --check with the
pin intact); exit 1 = pin/evidence problem. Execution stays blocked:
see ucode_runtime/bbcsdl_qualification.py.
"""
from __future__ import annotations
import argparse, hashlib, json, shutil, sys, tempfile, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ucode_runtime.bbcsdl_qualification import (
    ARTIFACT_ID,
    ARTIFACT_RELATIVE_PATH,
    ENGINE_MEMBER,
    KEYWORDS_MEMBER,
    assess,
    check_archive,
    sha256_bytes,
    sha256_of,
)
from ucode_runtime.depot_status import MANIFEST_NAME, resolve_depot_root
DATASET_CANDIDATES = (Path.home() / "Code/global-knowledge/datasets/device-capabilities.json", Path.home() / "Public/global-knowledge/datasets/device-capabilities.json")
DEFAULT_EVIDENCE = Path(__file__).resolve().parents[1] / "runtimes/basic/bbcsdl/qualification.json"

def load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None

def find_dataset(explicit: Path | None):
    if explicit: return explicit, load_json(explicit)
    for cand in DATASET_CANDIDATES:
        if cand.is_file(): return cand, load_json(cand)
    return DATASET_CANDIDATES[0], None

def drill(zip_path: Path, scratch: Path) -> dict:
    scratch.mkdir(parents=True, exist_ok=True)
    dest = scratch / "restored"
    with zipfile.ZipFile(zip_path) as z:
        for info in z.infolist():
            name = Path(info.filename)
            if name.is_absolute() or ".." in name.parts: raise ValueError(f"unsafe member: {info.filename}")
        z.extractall(dest)
    with zipfile.ZipFile(zip_path) as z:
        members = {}
        for member in (ENGINE_MEMBER, KEYWORDS_MEMBER):
            want = sha256_bytes(z.read(member))
            got = sha256_of(dest / member)
            members[member] = {"expected_sha256": want, "restored_sha256": got, "identical": want == got}
    engine = dest / ENGINE_MEMBER
    return {"restored_root": str(dest), "members": members, "byte_identical": all(m["identical"] for m in members.values()), "engine_executable": bool(engine.is_file() and (engine.stat().st_mode & 0o111))}

def main() -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--dataset", type=Path, default=None, help="device-capabilities.json (default: writable clone, else installed canon)")
    p.add_argument("--evidence", type=Path, default=DEFAULT_EVIDENCE)
    p.add_argument("--scratch", type=Path, default=None, help="disposable restore root (default: tempdir, removed unless --keep)")
    p.add_argument("--keep", action="store_true")
    p.add_argument("--check", action="store_true", help="report only; never drill or write")
    args = p.parse_args()
    root = resolve_depot_root().resolve()
    manifest = load_json(root / MANIFEST_NAME)
    dataset_path, dataset = find_dataset(args.dataset)
    zip_path = root / ARTIFACT_RELATIVE_PATH
    archive = check_archive(zip_path)
    record = assess(manifest=manifest, dataset=dataset, archive=archive)
    record["depot_root"] = str(root)
    record["device_dataset"] = str(dataset_path)
    record["dataset_present"] = dataset is not None
    blockers = list(record["problems"])
    # Absence of an observed target blocks a *run* claim, not the restore
    # drill itself; keep the two verdicts separate and explicit.
    restore_problems = [x for x in blockers if "observed rung" not in x]
    print(f"{ARTIFACT_ID}: pin_matches={record['pin_matches']} files={record['file_count']} engine_x86_64={record['engine_is_linux_x86_64']} keywords={record['keywords_reference_present']}")
    print(f"  target={record['chosen_target']} capture={record['capture']['state']} restore={record['restore']['state']} execution=blocked rung=unverified")
    for problem in blockers: print(f"  ! {problem}")
    if args.check:
        return 1 if restore_problems else 0
    scratch = args.scratch
    own_scratch = scratch is None
    if own_scratch: scratch = Path(tempfile.mkdtemp(prefix="ucode-bbcsdl-restore-"))
    try:
        if not zip_path.is_file():
            print(f"  ! cannot drill: missing {zip_path}", file=sys.stderr); return 1
        result = drill(zip_path, Path(scratch))
        record["restore"]["drill"] = result
        if not result["byte_identical"]:
            print("  ! restored members differ from the Depot pin", file=sys.stderr); return 1
        record["restore"]["state"] = "reproduced-offline" if not restore_problems else "blocked"
        record["verdict"] = "restore-reproduced" if not restore_problems else "blocked"
    finally:
        if own_scratch and not args.keep and scratch and Path(scratch).exists(): shutil.rmtree(scratch, ignore_errors=True)
    if restore_problems:
        print("  ! restore blocked; evidence not written", file=sys.stderr); return 1
    record["restore"]["drill"]["restored_root"] = "<disposable scratch>/restored"
    record["depot_root"] = "<Depot root from SONIC_DEPOT_ROOT>"
    record["device_dataset"] = "<device-capabilities.json>"
    args.evidence.parent.mkdir(parents=True, exist_ok=True)
    args.evidence.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    print(f"  evidence: {args.evidence}")
    print("  verdict: restore-reproduced (execution still blocked; runtime stays unverified)")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
