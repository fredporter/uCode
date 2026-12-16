"""Export the reviewed After Hours editions for the uCode Reader.

The engine is the only renderer. This writes its layer JSON as a reviewed
artifact set — the pages plus a manifest naming the fixture, engine revision and
sha256 of each page — so uCode can serve them without rendering anything itself.

`--page-base` renumbers the edition: the fixture's page number, masthead and the
page numbers written into the artwork are rewritten before rendering, so a page
served as P700 does not tell the viewer to return to P300. The fixtures stay at
their authored 3xx numbers because they are the uCore matrix's parity fixtures;
the renumbering happens on a temporary copy.

    python3 scripts/export_edition.py                   # 3xx edition
    python3 scripts/export_edition.py --page-base 700   # mounted-at-P700 edition
    python3 scripts/export_edition.py --check           # verify the copy matches
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
FIXTURES = REPO / "fixtures" / "teletext"
PAGES = [300, 301, 302, 303, 304, 305]
DEFAULT_TARGET = REPO.parent / "uCode" / "library" / "teletext" / "after-hours"

NUMBER = re.compile(r"(?<!\d)3\d\d(?!\d)")


def engine_revision() -> str:
    try:
        return subprocess.check_output(
            ["git", "-C", str(REPO), "rev-parse", "--short", "HEAD"], text=True
        ).strip()
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def render(page: int, fixtures: Path, broadcast: bool = False) -> bytes:
    command = ["cargo", "run", "--quiet", "--", "--page", str(page)]
    if broadcast:
        command.append("--broadcast")
    environment = {**os.environ, "UVCORE_TELETEXT_FIXTURES": str(fixtures)}
    return subprocess.run(command, cwd=REPO, capture_output=True, check=True, env=environment).stdout


def fixture_digest(page: int) -> str:
    return hashlib.sha256((FIXTURES / f"p{page}.json").read_bytes()).hexdigest()


def renumber_text(value: str, mapping: dict[int, int]) -> tuple[str, int]:
    """Rewrite the page numbers a string contains; return it and the edit count."""
    count = 0

    def replace(match: re.Match[str]) -> str:
        nonlocal count
        number = int(match.group(0))
        if number not in mapping:
            return match.group(0)
        count += 1
        return str(mapping[number])

    return NUMBER.sub(replace, value), count


def write_renumbered(page: int, target: int, mapping: dict[int, int], into: Path) -> int:
    """Copy a fixture with its page numbers rewritten; return the edit count."""
    fixture = json.loads((FIXTURES / f"p{page}.json").read_text(encoding="utf-8"))
    fixture["page"] = target
    fixture["masthead"]["selector"] = f"P{target}"
    fixture["masthead"]["page"] = str(target)
    edits = 2  # the selector and page fields above

    layers = [fixture.get("scene"), fixture.get("subject")]
    for section in ("scene", "subject"):
        layers.append(fixture.get("broadcast", {}).get(section))
    for layer in layers:
        for step in (layer or {}).get("primitives", []):
            if step.get("op") == "text" and isinstance(step.get("value"), str):
                step["value"], changed = renumber_text(step["value"], mapping)
                edits += changed

    (into / f"p{page}.json").write_text(json.dumps(fixture, indent=2) + "\n", encoding="utf-8")
    return edits


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", type=Path, default=DEFAULT_TARGET)
    parser.add_argument("--page-base", type=int, default=None, help="renumber the edition from this page")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    target: Path = args.target
    base = args.page_base or PAGES[0]
    mapping = {page: base + (page - PAGES[0]) for page in PAGES}

    if args.check:
        manifest_path = target / "manifest.json"
        if not manifest_path.is_file():
            print(f"no manifest at {manifest_path}", file=sys.stderr)
            return 1
        manifest = json.loads(manifest_path.read_text())
        manifest_base = manifest.get("page_base", PAGES[0])
        mapping = {page: manifest_base + (page - PAGES[0]) for page in PAGES}
        problems = []
        workspace = Path(tempfile.mkdtemp(prefix="after-hours-check-"))
        try:
            for page in PAGES:
                write_renumbered(page, mapping[page], mapping, workspace)
            for entry in manifest["pages"]:
                path = target / entry["file"]
                if not path.is_file():
                    problems.append(f"{entry['file']}: missing")
                    continue
                digest = hashlib.sha256(path.read_bytes()).hexdigest()
                if digest != entry["sha256"]:
                    problems.append(f"{entry['file']}: sha256 {digest[:12]} != recorded {entry['sha256'][:12]}")
                if render(entry["authored_page"], workspace) != path.read_bytes():
                    problems.append(f"{entry['file']}: differs from the engine output")
        finally:
            shutil.rmtree(workspace, ignore_errors=True)
        for problem in problems:
            print(problem)
        print(f"{'copy matches the engine' if not problems else str(len(problems)) + ' problem(s)'}")
        return 0 if not problems else 1

    target.mkdir(parents=True, exist_ok=True)
    workspace = Path(tempfile.mkdtemp(prefix="after-hours-export-"))
    entries = []
    try:
        edits = {page: write_renumbered(page, mapping[page], mapping, workspace) for page in PAGES}
        for page in PAGES:
            payload = render(page, workspace)
            name = f"p{mapping[page]}.json"
            (target / name).write_bytes(payload)
            entries.append(
                {
                    "page": mapping[page],
                    "authored_page": page,
                    "file": name,
                    "sha256": hashlib.sha256(payload).hexdigest(),
                    "bytes": len(payload),
                    "fixture_sha256": fixture_digest(page),
                    "renumbered_text": edits[page],
                }
            )
            print(f"p{page} -> p{mapping[page]}: {len(payload)} B, {edits[page]} renumbered field(s)")

        # Drop pages from a previous base so the directory holds exactly one edition.
        keep = {entry["file"] for entry in entries}
        for stale in target.glob("p*.json"):
            if stale.name not in keep:
                stale.unlink()
                print(f"removed stale {stale.name}")
    finally:
        shutil.rmtree(workspace, ignore_errors=True)

    manifest = {
        "schema": "ucode.teletext.edition/1",
        "collection": "after-hours",
        "task": "after-hours-teletext",
        "runner": "teletext-grid",
        "engine": {"repository": "uCodePlus", "revision": engine_revision()},
        "exported_at": datetime.now(tz=timezone.utc).isoformat(),
        "page_base": base,
        "columns": 80,
        "rows": 24,
        "pages": entries,
    }
    (target / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"manifest: {len(entries)} page(s) at base {base}, engine {manifest['engine']['revision']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
