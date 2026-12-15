#!/usr/bin/env python3
"""Validate SKIN/LENS connector manifests against the Sprint 10 contract.

Authoring SDK entry point. Third-party connector authors run::

    python3 scripts/check_connectors.py programs/repton/lens/repton.lens.yaml
    python3 scripts/check_connectors.py programs/repton/          # whole tree
    python3 scripts/check_connectors.py --all                      # this repo

``--all`` (and the no-argument default) scans ``programs/`` for the
committed connectors plus the valid fixtures under
``tests/fixtures/connectors/`` — the intentionally malformed fixtures
(``malformed.*``) are excluded there and stay asserted-invalid by the
pytest suite; pass them explicitly to see them fail.

Each ``*.skin.yaml`` / ``*.lens.yaml`` is validated through
``ucode_runtime.connector`` and every diagnostic is printed with its
JSON-pointer path. Alongside shape diagnostics the tool reports the
permission policy verdict: omitted fields fall back to
``DEFAULT_CONNECTOR_PERMISSIONS``, and a grant beyond
``PERMISSION_POLICY_CEILING`` is reported as a policy error even when the
manifest is shape-valid.

Exit code: 0 when every checked manifest validates *and* is within policy,
1 otherwise (including unreadable inputs), 2 on usage errors.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from ucode_runtime.connector import (  # noqa: E402
    check_permissions_policy,
    discover_lens_files,
    discover_skin_files,
    load_manifest,
    validate_lens_file,
    validate_skin_file,
)


# Fixtures that must intentionally stay invalid: excluded from --all
# (asserted-invalid by the pytest suite) but still checked when passed
# explicitly. A new fixture dropped here must be deliberately broken.
_MALFORMED_FIXTURE_NAMES = frozenset({"malformed.skin.yaml", "malformed.lens.yaml"})


def _resolve_targets(paths: list[str]) -> tuple[list[Path], list[str]]:
    """Expand CLI arguments (files or directories) to connector manifests."""
    found: list[Path] = []
    problems: list[str] = []
    for raw in paths:
        target = Path(raw)
        if target.is_file():
            if target.name.endswith((".skin.yaml", ".lens.yaml")):
                found.append(target)
            else:
                problems.append(f"{target}: not a .skin.yaml/.lens.yaml manifest")
        elif target.is_dir():
            found.extend(discover_skin_files(target))
            found.extend(discover_lens_files(target))
        else:
            problems.append(f"{target}: no such file or directory")
    return sorted(set(found)), problems


def _check_one(path: Path) -> tuple[bool, list[str]]:
    """Validate one manifest; return (ok, report lines)."""
    is_skin = path.name.endswith(".skin.yaml")
    result = validate_skin_file(path) if is_skin else validate_lens_file(path)
    lines = [f"{path}: {'OK' if result.valid else 'INVALID'}"]
    lines.extend(f"  {d.level} {d.path}: {d.message}" for d in result.diagnostics)
    ok = result.valid

    if result.valid:
        try:
            manifest = load_manifest(path)
        except (OSError, ValueError, RuntimeError) as exc:
            lines.append(f"  error /: could not be loaded for the policy check: {exc}")
            ok = False
        else:
            violations = check_permissions_policy(manifest.get("permissions"))
            if violations:
                ok = False
                lines.append("  policy: EXCEEDS CEILING")
                lines.extend(f"  error {v.path}: {v.message}" for v in violations)
            else:
                lines.append("  policy: within ceiling")
    return ok, lines


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Validate *.skin.yaml / *.lens.yaml connector manifests."
    )
    parser.add_argument(
        "paths",
        nargs="*",
        help="manifest files or directories to scan (default: programs/ in this repo)",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="scan programs/ and tests/fixtures/connectors/ for every "
        "committed connector in this repository (malformed.* fixtures excluded)",
    )
    args = parser.parse_args(argv)

    repo_root = Path(__file__).resolve().parents[1]
    if args.all or not args.paths:
        targets, problems = _resolve_targets(
            [str(repo_root / "programs"), str(repo_root / "tests" / "fixtures" / "connectors")]
        )
        targets = [t for t in targets if t.name not in _MALFORMED_FIXTURE_NAMES]
        if not targets:
            problems.append("no connector manifests found under programs/")
    else:
        targets, problems = _resolve_targets(args.paths)

    failed = bool(problems)
    for problem in problems:
        print(f"error: {problem}")
    for path in targets:
        ok, lines = _check_one(path)
        print("\n".join(lines))
        failed = failed or not ok

    print(f"\nchecked {len(targets)} manifest(s): {'OK' if not failed else 'FAILED'}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
