# uCode modes

Direction set 2026-12-16. uCode 1/2/3 generation naming retired; modes
instead, one `ucode` repo. A mode is a runtime/renderer surface with a
fixed geometry register and input vocabulary that library content is
authored against — not a piece of hardware. The device reference in
[library/devices/](../library/devices/README.md) is the per-mode
authoring entry; this page is the ownership map above it.

| Mode | Surface | Owns | Current home |
| --- | --- | --- | --- |
| Mode 1 | Terminal | Grid algebra core, cell/layer model, code addressing, terminal widgets, BASIC bridge | `packages/gridcore`, `ucode_runtime`, `runtimes`, `programs` |
| Mode 7 | Teletext | Teletext/viewport renderer, broadcast pages, AMOS bridge | `packages/viewport-renderer`, `shell`, `mode7/` |
| Mode 9 | Spatial | Voxel lifter, spatial runtime, Minecraft export | `mode9/` (Rust `src/`, `python/`, fixtures, palettes; folded in from the former spatial repo) |

## Mode 1 — Terminal

The flat grid surface. Live default geometry is **48x27** (the exact
square-register 16:9 surface); historical **80x24** survives only as
legacy constants for callers that explicitly opt in, and the Python
PTY starts at **40x25** as an intentional pre-resize winsize — content
must not assume the PTY size is final. Author against the cell model
(char, fg/bg, bold, blink, mosaic, double-height/width halves,
concealed), not against escape sequences; ANSI and BBC VDU sequences
are a byte protocol at the stream boundary only.

- Device entry: [library/devices/mode1-terminal.md](../library/devices/mode1-terminal.md)
- Homes: `packages/gridcore` (cell/layer model, terminal surface),
  `ucode_runtime/` (Python runtime, BASIC/BBCSDL bridges),
  `runtimes/basic/` (BBC BASIC console, examples, lessons),
  `runtimes/amos/` (AMOS runtime), `programs/` (catalogued titles —
  see [library/catalogue.md](../library/catalogue.md)).
- Manual: [manual/01-first-steps.md](manual/01-first-steps.md),
  [manual/02-control-flow.md](manual/02-control-flow.md),
  [manual/04-gridcore-algebra.md](manual/04-gridcore-algebra.md).

## Mode 7 — Teletext

The broadcast-page surface. Three geometry registers, never mixed:
**74x25** reading register (the modern default reading surface),
**40x25** classic profile (authentic MODE 7 geometry, the
compatibility view, never the default), and **80x24** authored page
sets (library page-set JSON such as After Hours p700–p705, rendered
into whichever register the host selects). A classic 40-column edition
is a re-authored export, not a clip of a wide page — truncating After
Hours at column 40 loses 58% of its text cells (measured proof in
[library/teletext/README.md](../library/teletext/README.md)). Classic
pages read like a book: the reader pairs 40x25 pages side by side as a
2:1 spread flipping left to right (`packages/gridcore/src/teletext/spread.ts`).
Bedstead (SAA5050) is the sole teletext face; do not substitute.

- Device entry: [library/devices/mode7-teletext.md](../library/devices/mode7-teletext.md)
- Homes: `packages/gridcore/src/teletext/` (canonical reader
  model/renderer/state), `packages/viewport-renderer` (`TeletextWidget`
  consumer; pages arrive via injected context), `mode7/` (mapping,
  minecraft, spatial, uvox), `library/teletext/` (page sets with
  manifests; After Hours is the reference example).
- Architecture: [TELETEXT_ARCHITECTURE.md](TELETEXT_ARCHITECTURE.md);
  manual: [manual/03-teletext-mode7.md](manual/03-teletext-mode7.md).
- Skills: [skills index](../skills/README.md) —
  [skills/teletext-page](../skills/teletext-page/SKILL.md),
  [skills/teletext-graphics](../skills/teletext-graphics/SKILL.md),
  [skills/gridcore-recipe](../skills/gridcore-recipe/SKILL.md),
  [skills/gridcore-page](../skills/gridcore-page/SKILL.md).
- Craft and patterns (fastext, mosaics, page numbering) live in
  global-knowledge `teletext/` — sync, never duplicate.

## Mode 9 — Spatial

The spatial surface: voxel lifter, spatial runtime and Minecraft
export, folded in from the former spatial repo as `mode9/` (Rust
`src/`, `python/`, fixtures, palettes). Mode 9 has no fixed character
geometry — content is 3D voxel scenes and scalable spatial vectors,
rasterised down to grid surfaces for display. The one fixed-size
export is the GridCore teletext trace at **40x25**, matching the
classic Mode 7 profile. Style presets (Blueprint, Teletext, Linocut,
Pixel Art, Line Art) are surface treatments over the same scene model:
author the scene once, never per-preset copies. Legacy generation
names are retired; spatial work is Mode 9 / uCode+ only.

- Device entry: [library/devices/mode9-spatial.md](../library/devices/mode9-spatial.md)
- Homes: `mode9/src/` (Rust engine `uvcore`), `mode9/python/`
  (bindings, Banana Studio surface), `mode9/fixtures/` and
  `mode9/palettes/` (test scenes and palettes), `mode9/docs/`
  (including the After Hours teletext doc), `mode9/README.md`
  (uCode+ Spatial & Vector Studio overview).

## Boundary

Modes are runtimes/renderers. MarkSmith (prose/vaults/binders) consumes
captures/exports with receipts; grid content never shares mutable
state with vaults. PublishSmith may publish mode captures as editions.
Catalogued titles declare their runtime, skins and controls in
[library/catalogue.json](../library/catalogue.json); a title is only
"verified" for a mode when its catalogue entry says so.

## Size assessment (2026-12-16, local inventory)

- uCode: 23 top-level entries; source/docs/tests plus `node_modules` (excluded from repo weight).
- uCodePlus: 13 top-level entries; Rust + Python, `target/` build output excluded.
- The teletext generation already lived inside uCode — consolidation was mostly Mode 9 import plus naming.
- Conclusion: one repo is comfortably feasible; history-preserving import of uCodePlus as `mode9/` is the only heavy step.

## Sequence — status at 2026-12-24

1. This spec. **Done.**
2. Import the spatial repo -> `mode9/` preserving history; archive that
   repo after verification. **Imported** — `mode9/` is live in this
   repo; archiving the former repo is outside this tree and unrecorded
   here.
3. Rename the nested teletext tree -> `mode7/` references. **Done** —
   `mode7/` is live in this repo.
4. Mode manifests for MarkSmith/MCP discovery (`code.grid.tools.list`).
   **Done:** all three modes carry a `ucode.mode/1` manifest
   (`packages/gridcore/mode.json`, `mode7/mode.json`, and Mode 9's
   migrated `mode9/ucore-extension.json`, id `ucode_plus`
   unchanged), validated by drift-guard rule R9, and
   `scripts/code_grid_tools.py` serves `code.grid.tools.list`
   from them — Mode 1/7 `available`, Mode 9 `declared` until a
   host probes its `/api/vector`. Inventory, schema and discovery
   contract: [MODE_MANIFESTS.md](MODE_MANIFESTS.md).
