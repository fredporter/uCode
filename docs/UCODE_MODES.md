# ucode modes

Direction set 2026-12-16. uCode 1/2/3 generation naming retired; modes instead, one `ucode` repo.

| Mode | Surface | Owns | Current home |
| --- | --- | --- | --- |
| Mode 1 | Terminal | Grid algebra core, cell/layer model, code addressing, terminal widgets, BASIC bridge | `packages/gridcore`, `ucode_runtime`, `runtimes`, `programs` |
| Mode 7 | Teletext | Teletext/viewport renderer, broadcast pages, AMOS bridge | `packages/viewport-renderer`, `shell`, `uCode2/` (already nested in this repo) |
| Mode 9 | Spatial | Voxel lifter, spatial runtime, Minecraft export | `uCodePlus` repo (Rust `src/`, `python/`, fixtures, palettes) — to fold in as `mode9/` |

## Size assessment (2026-12-16, local inventory)

- uCode: 23 top-level entries; source/docs/tests plus `node_modules` (excluded from repo weight).
- uCodePlus: 13 top-level entries; Rust + Python, `target/` build output excluded.
- uCode2 already lives inside uCode — consolidation is mostly Mode 9 import plus naming.
- Conclusion: one repo is comfortably feasible; history-preserving import of uCodePlus as `mode9/` is the only heavy step.

## Boundary

Modes are runtimes/renderers. MarkSmith (prose/vaults/binders) consumes captures/exports with receipts; grid content never shares mutable state with vaults. PublishSmith may publish mode captures as editions.

## Sequence

1. This spec. 2. Import uCodePlus -> `mode9/` preserving history; archive uCodePlus repo after verification. 3. Rename `uCode2/` -> `mode7/` references. 4. Mode manifests for MarkSmith/MCP discovery (`code.grid.tools.list`).
