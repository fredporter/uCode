"""Validate active documentation against the Sprint 0 non-regression statements.

`docs/UCODE_ARCHITECTURE.md` is the locked source of truth. This guard ensures
that active documents keep one meaning for uCode 1, uCode 2, lattice, AMOS,
Teletext, capsule, LENS, SKIN, control, and the lattice-first `uvox/2` handoff,
and that the documentation index stays complete and resolvable.

Rules (each returns a list of `✗` problem strings):

  R1 index-links            every relative `*.md` link in `docs/README.md` resolves
  R2 index-coverage         every active `docs/*.md` and `docs/manual/*.md` is listed
  R3 architecture-vocab     `UCODE_ARCHITECTURE.md` still defines the ten terms
  R4 non-regression-kept    the nine non-regression bullets are still present
  R5 generation-tokens      `uCode2` / `uCode 2` only in an explicit allowlist;
                            `uCode3` / `uCode4` only in the architecture and sprints
  R6 home-paths             active docs contain no `/Users/<name>` absolute paths
  R7 active-links           every relative link in an active doc resolves
                            (fenced code examples and historical/archive
                            docs excluded; also covers runtimes/basic/docs)

`~/Code/...` tilde paths are deliberately not flagged: a tilde is user-relative,
not "a particular user's home directory", and the canonical integration
reference (`docs/INTEGRATION.md`) documents them as env-var-resolved defaults
(`$UDOS_ROOT` / `$UDOS_HOME`).

    python3 scripts/check_docs_drift.py          # report
    python3 scripts/check_docs_drift.py --quiet  # exit code only
"""
from __future__ import annotations

import argparse
import fnmatch
import pathlib
import urllib.parse
import re
import sys

REPO = pathlib.Path(__file__).resolve().parents[1]
DOCS = REPO / "docs"

# R3: the locked architecture must keep defining every exit-criterion term.
# The format name is written `uvox/1.0` and `uvox/2` in the locked document.
ARCH_TERMS = [
    "uCode 1",
    "uCode 2",
    "lattice",
    "AMOS",
    "Teletext",
    "capsule",
    "LENS",
    "SKIN",
    "control",
    "uvox",
]

# R4: the nine non-regression bullets, as phrase fragments.
NON_REGRESSION_BULLETS = [
    "GridCell is the GridCore primitive",
    "Teletext defaults to 40x25",
    "sprites or BOBs are deferred to uCode 2",
    "uCode 2 is ProseUI",
    "there are active uCode3 or uCode4 generations",
    "arbitrary BASIC is translated directly into Minecraft commands",
    "`uvox/1.0` is a frozen, lossless uCode 2 handoff",
    "programs own MCP servers",
    "runtime or Vault paths are fixed under a particular user's home directory",
]

# R5: files that may mention uCode 2 (they define or correctly use the term).
UCODE2_ALLOWED = {
    "UCODE_ARCHITECTURE.md",
    "UCODE_DELIVERY_SPRINTS_2026.md",
    "UVOX_V2_SPEC.md",
    "SOFTWARE_LIBRARY_CAPSULE_SPEC.md",
    "UCODE1_COMPLETION_LONG_SPRINT_2026-08.md",
    "UCODE_RUNTIME_SPEC.md",
    "specs/UCODE_ADAPTATION_STRATEGY.md",
}
UCODE2_ALLOWED_GLOBS = ["GRIDCORE_*_SPRINTS.md"]

# R5: files that may mention uCode 3 / uCode 4 (only as negations).
UCODE34_ALLOWED = {
    "UCODE_ARCHITECTURE.md",
    "UCODE_DELIVERY_SPRINTS_2026.md",
}

# Historical material, skipped by the token and home-path rules. `archive/`
# is handled separately; the rest are closeout records or superseded drafts
# that still carry a `SUPERSEDED` banner.
HISTORICAL = {
    "UCODE_SPRINT0_BASELINE_2026-11-28.md",
    "spatial/GRID_ALGEBRA_ARCHITECTURE.md",
    "spatial/GRIDUI_SPEC.md",
    "spatial/UDOS_SPATIAL_ALGEBRA_LOCKED_v1.2.md",
    "spatial/UDOS_UCELL_VOXEL_MAPPING_v1.md",
    "gridcore/GRID_ALGEBRA_COLUMN_SPECS_DRAFT_2026-07-01.md",
    "gridcore/TERMINAL_TELETEXT_GRID_WORK_TAG.md",
    "gridcore/12_v2_render_theme_and_gui_pipeline.md",
    "gridcore/TERMINAL_BACKEND_UNIFICATION_PLAN.md",
}

LINK_RE = re.compile(r"\]\(([^)]+)\)")
UCODE2_RE = re.compile(r"uCode ?2")
UCODE34_RE = re.compile(r"uCode ?[34]")
HOME_PATH_RE = re.compile(r"/Users/[A-Za-z]")


def relative_md_links(text: str) -> list[str]:
    """Return relative `*.md` link targets found in a Markdown document."""
    links: list[str] = []
    for target in LINK_RE.findall(text):
        target = target.strip()
        if not target.endswith(".md"):
            continue
        if target.startswith(("http://", "https://", "mailto:", "#")):
            continue
        links.append(target.split("#", 1)[0])
    return links


def is_historical(rel: str) -> bool:
    return rel.startswith("archive/") or rel in HISTORICAL


def check_index_links(docs: pathlib.Path) -> list[str]:
    problems: list[str] = []
    text = (docs / "README.md").read_text(encoding="utf-8")
    for target in relative_md_links(text):
        if not (docs / target).resolve().is_file():
            problems.append(f"index: dangling link {target}")
    return problems


def check_index_coverage(docs: pathlib.Path) -> list[str]:
    problems: list[str] = []
    text = (docs / "README.md").read_text(encoding="utf-8")
    linked = {(docs / target).resolve() for target in relative_md_links(text)}
    expected = [p for p in sorted(docs.glob("*.md")) if p.name != "README.md"]
    expected += sorted((docs / "manual").glob("*.md"))
    for path in expected:
        if path.resolve() not in linked:
            problems.append(f"index: missing {path.relative_to(docs)}")
    return problems


def check_architecture_vocabulary(docs: pathlib.Path) -> list[str]:
    problems: list[str] = []
    text = (docs / "UCODE_ARCHITECTURE.md").read_text(encoding="utf-8")
    for term in ARCH_TERMS:
        if term not in text:
            problems.append(f"architecture: missing term {term!r}")
    return problems


def check_non_regression_kept(docs: pathlib.Path) -> list[str]:
    problems: list[str] = []
    text = (docs / "UCODE_ARCHITECTURE.md").read_text(encoding="utf-8")
    if "## Non-regression statements" not in text:
        problems.append("architecture: missing '## Non-regression statements'")
    for bullet in NON_REGRESSION_BULLETS:
        if bullet not in text:
            problems.append(f"architecture: missing non-regression bullet {bullet!r}")
    return problems


def _allowlisted_u2(rel: str) -> bool:
    if rel in UCODE2_ALLOWED:
        return True
    return any(fnmatch.fnmatch(rel, pattern) for pattern in UCODE2_ALLOWED_GLOBS)


def check_generation_tokens(docs: pathlib.Path) -> list[str]:
    problems: list[str] = []
    for path in sorted(docs.rglob("*.md")):
        rel = path.relative_to(docs).as_posix()
        if is_historical(rel):
            continue
        text = path.read_text(encoding="utf-8")
        for match in UCODE2_RE.finditer(text):
            if not _allowlisted_u2(rel):
                line = text[: match.start()].count("\n") + 1
                problems.append(f"{rel}:{line}: uCode 2 token outside allowlist")
        for match in UCODE34_RE.finditer(text):
            if rel not in UCODE34_ALLOWED:
                line = text[: match.start()].count("\n") + 1
                problems.append(f"{rel}:{line}: uCode 3/4 token outside allowlist")
    return problems


def check_home_paths(docs: pathlib.Path) -> list[str]:
    problems: list[str] = []
    for path in sorted(docs.rglob("*.md")):
        rel = path.relative_to(docs).as_posix()
        if is_historical(rel):
            continue
        text = path.read_text(encoding="utf-8")
        for match in HOME_PATH_RE.finditer(text):
            line = text[: match.start()].count("\n") + 1
            problems.append(f"{rel}:{line}: absolute home path")
    return problems


FENCE_RE = re.compile(r"^```.*?^```", re.M | re.S)


def check_active_links(docs: pathlib.Path,
                       extra_roots: tuple[pathlib.Path, ...] = ()) -> list[str]:
    """R7: relative links in active docs must resolve to a file or directory.

    Fenced code blocks are examples, not links. Historical docs (archive/
    plus the HISTORICAL set) keep their period links untouched. Planned
    pages are written as code spans marked (planned), never as links.
    """
    problems: list[str] = []
    roots = [(docs, True)] + [(root, False) for root in extra_roots]
    for root, is_docs in roots:
        if not root.is_dir():
            continue
        for path in sorted(root.rglob("*.md")):
            if is_docs and is_historical(path.relative_to(docs).as_posix()):
                continue
            text = FENCE_RE.sub("", path.read_text(encoding="utf-8"))
            for target in LINK_RE.findall(text):
                target = target.strip().split()[0].strip("<>") if target.strip() else ""
                if not target or target.startswith(
                        ("http://", "https://", "mailto:", "tel:", "#")):
                    continue
                dest = urllib.parse.unquote(target.split("#", 1)[0])
                if dest and not (path.parent / dest).exists():
                    problems.append(
                        f"{path.relative_to(REPO) if path.is_relative_to(REPO) else path}: "
                        f"dangling link {target}")
    return problems


def run_checks(docs: pathlib.Path,
               repo: pathlib.Path | None = None) -> list[str]:
    problems: list[str] = []
    problems += check_index_links(docs)
    problems += check_index_coverage(docs)
    problems += check_architecture_vocabulary(docs)
    problems += check_non_regression_kept(docs)
    problems += check_generation_tokens(docs)
    problems += check_home_paths(docs)
    extra = (repo / "runtimes" / "basic" / "docs",) if repo else ()
    problems += check_active_links(docs, extra)
    return problems


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--quiet", action="store_true")
    args = parser.parse_args(argv)

    problems = run_checks(DOCS, REPO)
    if not args.quiet:
        print("documentation drift check at", DOCS)
        for problem in problems:
            print("  ✗", problem)
        print("OK" if not problems else f"{len(problems)} problem(s)")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
