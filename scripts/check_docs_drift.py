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
  R8 mirror-parity          the duplicated docs/basic + docs/specs/{udo,usx,
                            usxd} trees and their runtimes/basic/docs mirrors
                            stay identical (relative links compared by the
                            repo path they resolve to, so each copy may spell
                            the same target from its own depth), as do the
                            three lesson files duplicated between
                            docs/tutorials/ and runtimes/basic/lessons/
                            (the rest of docs/tutorials/ has no runtime
                            counterpart, so those are file pairs, not a
                            tree pair). The mirrors exist because the July
                            2026 migration copied the runtime docs into
                            docs/ without retiring the originals; parity
                            holds until Fred picks the canonical home and
                            one tree is retired.
    R9 mode-manifests         the three ucode.mode/1 manifests parse, ids/modes
                            are unique, exactly one geometry register is
                            default, every named home/device/skill path
                            exists, and each register's COLSxROWS appears in
                            its device entry (docs/MODE_MANIFESTS.md)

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
import json
import posixpath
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
    "developer-notes/UCODE_DELIVERY_SPRINTS_2026.md",
    "UVOX_V2_SPEC.md",
    "SOFTWARE_LIBRARY_CAPSULE_SPEC.md",
    "developer-notes/UCODE1_COMPLETION_LONG_SPRINT_2026-08.md",
    "UCODE_RUNTIME_SPEC.md",
    "specs/UCODE_ADAPTATION_STRATEGY.md",
}
UCODE2_ALLOWED_GLOBS = ["GRIDCORE_*_SPRINTS.md", "developer-notes/GRIDCORE_*_SPRINTS.md"]

# R5: files that may mention uCode 3 / uCode 4 (only as negations).
UCODE34_ALLOWED = {
    "UCODE_ARCHITECTURE.md",
    "developer-notes/UCODE_DELIVERY_SPRINTS_2026.md",
}

# Historical material, skipped by the token and home-path rules. `archive/`
# is handled separately; the rest are closeout records or superseded drafts
# that still carry a `SUPERSEDED` banner.
HISTORICAL = {
    "developer-notes/UCODE_SPRINT0_BASELINE_2026-11-28.md",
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



# R8: duplicated doc trees and their mirrors. (left, right, recursive)
MIRROR_PAIRS = (
    ("docs/basic", "runtimes/basic/docs", False),
    ("docs/specs/udo", "runtimes/basic/docs/specs/udo", True),
    ("docs/specs/usx", "runtimes/basic/docs/specs/usx", True),
    ("docs/specs/usxd", "runtimes/basic/docs/specs/usxd", True),
)

# Individual duplicated files whose parent directories are NOT mirrors:
# docs/tutorials/ carries extra lessons with no runtime counterpart, so
# only these three files are parity-guarded, not the whole directory.
MIRROR_FILES = (
    ("docs/tutorials/README.md", "runtimes/basic/lessons/README.md"),
    ("docs/tutorials/lesson_01.md", "runtimes/basic/lessons/lesson_01.md"),
    ("docs/tutorials/lesson_02.md", "runtimes/basic/lessons/lesson_02.md"),
)


def _normalised_mirror_text(path: pathlib.Path, repo: pathlib.Path) -> str:
    """File text with relative link targets rewritten to repo-relative paths.

    The two copies of a mirrored doc sit at different depths, so the same
    target is spelled differently (``../examples/`` vs
    ``../../runtimes/basic/examples/``). Comparing resolved targets keeps
    parity about meaning, not spelling. A link into the mirror itself
    (``../usx/`` from either specs tree) resolves to different repo paths
    per copy, so mirror-internal targets are canonicalised to the left
    tree before comparing.
    """
    text = path.read_text(encoding="utf-8")
    parent = path.parent.relative_to(repo).as_posix()

    def rewrite(match: re.Match) -> str:
        target = match.group(1).strip()
        if not target or target.startswith(
                ("http://", "https://", "mailto:", "tel:", "#", "/")):
            return match.group(0)
        dest, _, frag = target.partition("#")
        resolved = posixpath.normpath(posixpath.join(parent, dest))
        # Longest right prefix first: runtimes/basic/docs/specs/... must
        # canonicalise via its specs pair, not the docs/basic pair whose
        # right root is a prefix of it.
        for left, right, _ in sorted(MIRROR_PAIRS,
                                     key=lambda pair: -len(pair[1])):
            if resolved == right or resolved.startswith(right + "/"):
                resolved = left + resolved[len(right):]
                break
        return "](" + resolved + ("#" + frag if frag else "") + ")"

    # Fenced blocks are template examples, not links (same rule as R7);
    # their example targets stay byte-identical in both copies.
    parts = FENCE_RE.split(text)
    fences = FENCE_RE.findall(text)
    out = [LINK_RE.sub(rewrite, parts[0])]
    for fence, part in zip(fences, parts[1:]):
        out.append(fence)
        out.append(LINK_RE.sub(rewrite, part))
    return "".join(out)


def check_mirror_parity(repo: pathlib.Path) -> list[str]:
    """R8: mirrored doc trees must not silently diverge.

    Every ``*.md`` in either copy needs a counterpart in the other, with
    identical content once relative links are resolved (see
    ``_normalised_mirror_text``). Editing one copy without the other —
    or adding a page to only one tree — is reported here instead of
    surfacing months later as two different manuals.
    """
    problems: list[str] = []
    for left_rel, right_rel, recursive in MIRROR_PAIRS:
        left, right = repo / left_rel, repo / right_rel
        if not left.is_dir() and not right.is_dir():
            continue
        pattern = "**/*.md" if recursive else "*.md"
        left_files = {p.relative_to(left).as_posix(): p
                      for p in left.glob(pattern)} if left.is_dir() else {}
        right_files = {p.relative_to(right).as_posix(): p
                       for p in right.glob(pattern)} if right.is_dir() else {}
        for rel in sorted(set(left_files) | set(right_files)):
            if rel not in right_files:
                problems.append(
                    f"mirror: {left_rel}/{rel} has no counterpart "
                    f"in {right_rel}/")
            elif rel not in left_files:
                problems.append(
                    f"mirror: {right_rel}/{rel} has no counterpart "
                    f"in {left_rel}/")
            elif (_normalised_mirror_text(left_files[rel], repo)
                    != _normalised_mirror_text(right_files[rel], repo)):
                problems.append(
                    f"mirror: {left_rel}/{rel} and {right_rel}/{rel} "
                    "have diverged")
    for left_rel, right_rel in MIRROR_FILES:
        left, right = repo / left_rel, repo / right_rel
        if not left.is_file() and not right.is_file():
            continue
        if not right.is_file():
            problems.append(
                f"mirror: {left_rel} has no counterpart {right_rel}")
        elif not left.is_file():
            problems.append(
                f"mirror: {right_rel} has no counterpart {left_rel}")
        elif (_normalised_mirror_text(left, repo)
                != _normalised_mirror_text(right, repo)):
            problems.append(
                f"mirror: {left_rel} and {right_rel} have diverged")
    return problems


# R9: mode discovery manifests (docs/MODE_MANIFESTS.md). Paths are the
# contract: Mode 1 has no single root yet, so its manifest lives at its
# first home (packages/gridcore); Mode 9 keeps its host-extension file.
MODE_MANIFESTS = (
    "packages/gridcore/mode.json",
    "mode7/mode.json",
    "mode9/ucore-extension.json",
)
MODE_MANIFEST_REQUIRED = (
    "schema", "id", "mode", "name", "kind", "version", "description",
    "geometry", "homes", "device", "skills", "optional",
)


def check_mode_manifests(repo: pathlib.Path) -> list[str]:
    problems: list[str] = []
    seen_ids: dict[str, str] = {}
    seen_modes: dict[int, str] = {}
    for rel in MODE_MANIFESTS:
        path = repo / rel
        if not path.is_file():
            problems.append(f"mode-manifest: {rel} is missing")
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (ValueError, UnicodeDecodeError) as exc:
            problems.append(f"mode-manifest: {rel} does not parse: {exc}")
            continue
        for field in MODE_MANIFEST_REQUIRED:
            if field not in data:
                problems.append(f"mode-manifest: {rel} lacks {field}")
        if data.get("schema") != "ucode.mode/1":
            problems.append(f"mode-manifest: {rel} schema is not ucode.mode/1")
        mid, mode = data.get("id"), data.get("mode")
        if mid in seen_ids:
            problems.append(f"mode-manifest: id {mid} also in {seen_ids[mid]}")
        elif isinstance(mid, str):
            seen_ids[mid] = rel
        if mode not in (1, 7, 9):
            problems.append(f"mode-manifest: {rel} mode {mode!r} is not 1, 7 or 9")
        elif mode in seen_modes:
            problems.append(f"mode-manifest: mode {mode} also in {seen_modes[mode]}")
        else:
            seen_modes[mode] = rel
        named = list(data.get("homes") or []) + list(data.get("skills") or [])
        if isinstance(data.get("device"), str):
            named.append(data["device"])
        for target in named:
            if not isinstance(target, str) or target.startswith(("/", "~")) \
                    or ".." in pathlib.PurePosixPath(target).parts:
                problems.append(f"mode-manifest: {rel} path {target!r} is not repo-relative")
            elif not (repo / target).exists():
                problems.append(f"mode-manifest: {rel} names missing path {target}")
        geometry = data.get("geometry") or []
        defaults = [g for g in geometry if isinstance(g, dict) and g.get("default")]
        if len(defaults) != 1:
            problems.append(
                f"mode-manifest: {rel} has {len(defaults)} default registers, want 1")
        device = repo / str(data.get("device", ""))
        device_text = device.read_text(encoding="utf-8") if device.is_file() else ""
        for reg in geometry:
            if not isinstance(reg, dict):
                problems.append(f"mode-manifest: {rel} geometry entry is not an object")
                continue
            label = f"{reg.get('columns')}x{reg.get('rows')}"
            if device_text and label not in device_text:
                problems.append(
                    f"mode-manifest: {rel} register {label} not in {data.get('device')}")
        prefix = data.get("api_prefix")
        if prefix is not None and not (isinstance(prefix, str) and prefix.startswith("/")):
            problems.append(f"mode-manifest: {rel} api_prefix {prefix!r} is not a path")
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
    if repo:
        problems += check_mirror_parity(repo)
        problems += check_mode_manifests(repo)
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
