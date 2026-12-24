"""Serve `code.grid.tools.list`: mode discovery from the ucode.mode/1 manifests.

Contract: docs/MODE_MANIFESTS.md. Returns the three mode manifests
verbatim, each plus a computed `status`:

- `available` — every named home exists and, when the manifest
  declares an `api_prefix`, that prefix answered a probe;
- `declared`  — manifest present, surface not proven (a home is
  missing, or an `api_prefix` was not probed / did not answer);
- `absent`    — no manifest at the expected path.

Discovery must not upgrade a claim by listing it: without
`--probe-base`, a mode declaring an `api_prefix` stays `declared`
even when its homes exist, because nothing has proven a server
answers. Consumers render `declared` as planned, never as working.

    python3 scripts/code_grid_tools.py                # JSON to stdout
    python3 scripts/code_grid_tools.py --probe-base http://127.0.0.1:8484
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys
import urllib.error
import urllib.request

REPO = pathlib.Path(__file__).resolve().parents[1]

# Expected manifest paths, one per mode (docs/MODE_MANIFESTS.md
# inventory; kept in step with drift-guard rule R9).
MODE_MANIFESTS = (
    "packages/gridcore/mode.json",
    "mode7/mode.json",
    "mode9/ucore-extension.json",
)


def _api_answers(base: str, prefix: str, timeout: float = 2.0) -> bool:
    """True when base+prefix returns any HTTP response below 500."""
    url = base.rstrip("/") + prefix
    try:
        with urllib.request.urlopen(url, timeout=timeout) as response:
            return response.status < 500
    except urllib.error.HTTPError as error:
        return error.code < 500
    except (urllib.error.URLError, OSError, ValueError):
        return False


def list_tools(repo: pathlib.Path = REPO, probe_base: str | None = None) -> dict:
    """Build the `code.grid.tools.list` payload for a repo checkout."""
    tools = []
    for rel in MODE_MANIFESTS:
        path = repo / rel
        if not path.is_file():
            tools.append({"manifest": rel, "status": "absent"})
            continue
        entry = json.loads(path.read_text(encoding="utf-8"))
        entry["manifest"] = rel
        homes = entry.get("homes") or []
        homes_present = bool(homes) and all((repo / home).exists() for home in homes)
        prefix = entry.get("api_prefix")
        if not homes_present:
            entry["status"] = "declared"
            entry["status_reason"] = "a named home is missing"
        elif prefix and not probe_base:
            entry["status"] = "declared"
            entry["status_reason"] = f"api_prefix {prefix} not probed"
        elif prefix and not _api_answers(probe_base, prefix):
            entry["status"] = "declared"
            entry["status_reason"] = f"api_prefix {prefix} did not answer"
        else:
            entry["status"] = "available"
        tools.append(entry)
    return {"method": "code.grid.tools.list", "tools": tools}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--probe-base",
        metavar="URL",
        help="host base URL to probe declared api_prefix values against",
    )
    parser.add_argument(
        "--repo",
        type=pathlib.Path,
        default=REPO,
        help="repo checkout to read manifests from (default: this repo)",
    )
    args = parser.parse_args(argv)
    json.dump(list_tools(args.repo, args.probe_base), sys.stdout, indent=2)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
