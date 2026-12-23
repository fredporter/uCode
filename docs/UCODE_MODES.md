# ucode modes

Direction set 2026-12-16. uCode 1/2/3 generation naming retired; modes instead, one `ucode` repo.

| Mode | Surface | Owns | Current home |
| --- | --- | --- | --- |
| Mode 1 | Terminal | Grid algebra core, cell/layer model, code addressing, terminal widgets, BASIC bridge | `packages/gridcore`, `ucode_runtime`, `runtimes`, `programs` |
| Mode 7 | Teletext | Teletext/viewport renderer, broadcast pages, AMOS bridge | `packages/viewport-renderer`, `shell`, `mode7/` |
| Mode 9 | Spatial | Voxel lifter, spatial runtime, Minecraft export | `mode9/` (Rust `src/`, `python/`, fixtures, palettes; folded in from the former spatial repo) |

## Size assessment (2026-12-16, local inventory)

- uCode: 23 top-level entries; source/docs/tests plus `node_modules` (excluded from repo weight).
- uCodePlus: 13 top-level entries; Rust + Python, `target/` build output excluded.
- The teletext generation already lived inside uCode — consolidation was mostly Mode 9 import plus naming.
- Conclusion: one repo is comfortably feasible; history-preserving import of uCodePlus as `mode9/` is the only heavy step.

## Boundary

Modes are runtimes/renderers. MarkSmith (prose/vaults/binders) consumes captures/exports with receipts; grid content never shares mutable state with vaults. PublishSmith may publish mode captures as editions.

## Sequence

1. This spec. 2. Import the spatial repo -> `mode9/` preserving history; archive that repo after verification. 3. Rename the nested teletext tree -> `mode7/` references. 4. Mode manifests for MarkSmith/MCP discovery (`code.grid.tools.list`).

Status 2026-12-24: `mode7/` and `mode9/` both live in this repo. No mode
manifest for step 4 was found in the tree at this check, so it remains
the open step.
