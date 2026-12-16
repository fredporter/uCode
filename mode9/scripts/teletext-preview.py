"""Write After Hours pages as reviewable text.

Reviewers get the header, scene and subject separately and as a composite,
without opening a browser: `python3 scripts/teletext-preview.py [page ...]`.
Add `--broadcast` for the 40-column decoder edition. Files land in
fixtures/teletext/previews/.
"""
import json
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
OUT = REPO / "fixtures" / "teletext" / "previews"
LAYERS = ["header", "scene", "subject", "all"]

arguments = [value for value in sys.argv[1:] if not value.startswith("--")]
broadcast = "--broadcast" in sys.argv[1:]
pages = [int(value) for value in arguments] or [300, 301, 302, 303, 304, 305]
OUT.mkdir(parents=True, exist_ok=True)

for page in pages:
    command = ["cargo", "run", "--quiet", "--", "--page", str(page)]
    if broadcast:
        command.append("--broadcast")
    result = subprocess.run(command, cwd=REPO, capture_output=True, text=True, check=True)
    artifact = json.loads(result.stdout)
    suffix = "-broadcast" if broadcast else ""
    for wanted in LAYERS:
        grid = [[" "] * artifact["columns"] for _ in range(artifact["rows"])]
        for layer in artifact["layers"]:
            if wanted != "all" and layer["id"] != wanted:
                continue
            for placed in layer["cells"]:
                x, y = placed["x"], placed["y"]
                if 0 <= x < artifact["columns"] and 0 <= y < artifact["rows"]:
                    grid[y][x] = placed["cell"]["char"][0]
        body = "\n".join("".join(row) for row in grid)
        target = OUT / f"p{page}{suffix}-{wanted}.txt"
        target.write_text(body + "\n", encoding="utf-8")
        filled = sum(1 for row in grid for cell in row if cell != " ")
        print(f"p{page}{suffix} {wanted}: {filled} cells -> {target.relative_to(REPO)}")
