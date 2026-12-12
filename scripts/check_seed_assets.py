"""Validate the canonical seed assets, and that no frontend copy exists.

Seeds have one home: `uCode/seeds/gridcore`. uCore reads them through the
`@ucode-seeds` alias; a copy in the frontend tree is a defect, because the copies
drifted (uCore's `world-map` had 455 cells against the canonical 407 and carried five
extra layers).

    python3 scripts/check_seed_assets.py          # report
    python3 scripts/check_seed_assets.py --quiet  # exit code only
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys

REPO = pathlib.Path(__file__).resolve().parents[1]
SEEDS = REPO / "seeds" / "gridcore"
MIRROR = REPO.parent / "uCore" / "frontend-vue" / "src" / "grid-core" / "seeds"

LAYER_COLS, LAYER_ROWS = 80, 96
EXPECTED_FORMATS = {
    "layer-map": "ucode-layer-map-v3",
    "grid-seed": "ucode-grid-seed-v1",
    "glyph-atlas": "ucode-glyph-atlas-v1",
    "emoji-atlas": "ucode-emoji-atlas-v1",
    "icon-atlas": "ucode-icon-atlas-v1",
    "sextant": "ucode-sextant-v1",
}


def check_layer_map(path: pathlib.Path, data: dict) -> list[str]:
    problems = []
    if (data.get("cols"), data.get("rows")) != (LAYER_COLS, LAYER_ROWS):
        problems.append(f"{path.name}: {data.get('cols')}×{data.get('rows')}, expected {LAYER_COLS}×{LAYER_ROWS}")
    ids = [layer.get("id") for layer in data.get("layers", [])]
    if len(ids) != len(set(ids)):
        problems.append(f"{path.name}: duplicate layer ids {ids}")
    for layer in data.get("layers", []):
        seen = set()
        for cell in layer.get("cells", []):
            col, row = cell.get("col"), cell.get("row")
            if not (isinstance(col, int) and isinstance(row, int)):
                problems.append(f"{path.name}/{layer['id']}: non-integer coordinate {cell}")
                continue
            if not (0 <= col < LAYER_COLS and 0 <= row < LAYER_ROWS):
                problems.append(f"{path.name}/{layer['id']}: cell out of bounds ({col},{row})")
            if (col, row) in seen:
                problems.append(f"{path.name}/{layer['id']}: duplicate cell ({col},{row})")
            seen.add((col, row))
            if not cell.get("char") and not (isinstance(cell.get("pattern"), int) and cell["pattern"] > 0):
                problems.append(f"{path.name}/{layer['id']}: empty cell ({col},{row})")
    return problems


def check_grid_seed(path: pathlib.Path, data: dict) -> list[str]:
    cols, rows = data.get("cols"), data.get("rows")
    cells = data.get("cells")
    if not (isinstance(cols, int) and isinstance(rows, int) and isinstance(cells, list)):
        return [f"{path.name}: missing cols/rows/cells"]
    if len(cells) != cols * rows:
        return [f"{path.name}: {len(cells)} cells for {cols}×{rows}"]
    return []


def check_glyph_atlas(path: pathlib.Path, data: dict) -> list[str]:
    if not data.get("family"):
        return [f"{path.name}: missing family"]
    if not data.get("glyphs"):
        return [f"{path.name}: no glyphs"]
    width = data.get("glyphW") or data.get("cellW")
    height = data.get("glyphH") or data.get("cellH")
    if not (isinstance(width, int) and isinstance(height, int) and width > 0 and height > 0):
        return [f"{path.name}: missing glyph dimensions"]
    return []


def check_sextant(path: pathlib.Path, data: dict) -> list[str]:
    patterns = data.get("patterns", {})
    # 61 and 62 are the "all but one dot" pair that has no codepoint.
    expected = {str(index) for index in range(64)} - {"61", "62"}
    missing = expected - set(patterns)
    return [f"{path.name}: missing patterns {sorted(missing)}"] if missing else []


def kind_of(rel: pathlib.PurePath, data: dict) -> str | None:
    fmt = data.get("format")
    for kind, expected in EXPECTED_FORMATS.items():
        if fmt == expected:
            return kind
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--quiet", action="store_true")
    args = parser.parse_args()

    problems: list[str] = []
    counts: dict[str, int] = {}

    for path in sorted(SEEDS.rglob("*.json")):
        if "archive" in path.parts:
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as error:
            problems.append(f"{path.name}: invalid JSON ({error})")
            continue
        kind = kind_of(path.relative_to(SEEDS), data)
        if kind is None:
            problems.append(f"{path.name}: unknown format {data.get('format')!r}")
            continue
        counts[kind] = counts.get(kind, 0) + 1
        if kind == "layer-map":
            problems += check_layer_map(path, data)
        elif kind == "grid-seed":
            problems += check_grid_seed(path, data)
        elif kind in ("glyph-atlas", "emoji-atlas", "icon-atlas"):
            problems += check_glyph_atlas(path, data)
        elif kind == "sextant":
            problems += check_sextant(path, data)

    if MIRROR.is_dir():
        copies = [
            path.relative_to(MIRROR)
            for path in MIRROR.rglob("*.json")
            if "archive" not in path.parts
        ]
        for copy in sorted(copies):
            problems.append(f"frontend copy of a seed asset: {MIRROR.name}/{copy}")

    if not args.quiet:
        print("seed assets at", SEEDS)
        for kind, count in sorted(counts.items()):
            print(f"  {kind}: {count}")
        for problem in problems:
            print("  ✗", problem)
        print("OK" if not problems else f"{len(problems)} problem(s)")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
