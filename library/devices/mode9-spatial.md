# Mode 9 — Spatial

The spatial surface: voxel lifter, spatial runtime and Minecraft
export ([docs/UCODE_MODES.md](../../docs/UCODE_MODES.md)), folded in
from the former spatial repo as `mode9/` (Rust `src/`, `python/`,
fixtures, palettes). Its own overview is
[mode9/README.md](../../mode9/README.md) (uCode+ Spatial & Vector
Studio).

## Geometry

Mode 9 has no fixed character geometry: content is 3D voxel scenes
and scalable spatial vectors, rasterised down to grid surfaces for
display. The one fixed-size export is the GridCore teletext trace:
**40x25** character grid (`mode9/src/trace.rs`), matching the
classic Mode 7 profile in [mode7-teletext.md](mode7-teletext.md).
Banana Studio compositions likewise target a blocky 40x25 grid.

## Homes in this repo

- `mode9/src/` — Rust engine (`uvcore`): SVG parsing, software
  rasterizer, quantisation into Bedstead glyphs and GridCore layers.
- `mode9/python/` — Python bindings and Banana Studio surface.
- `mode9/fixtures/`, `mode9/palettes/` — test scenes and palettes.
- `mode9/ucore-extension.json` — host extension manifest
  (`ucode_plus`, `/api/vector`).

## Authoring notes

- Modes are runtimes/renderers: MarkSmith consumes captures/exports
  with receipts; grid content never shares mutable state with
  vaults. PublishSmith may publish mode captures as editions.
- Style presets (Blueprint, Teletext, Linocut, Pixel Art, Line Art)
  are surface treatments over the same scene model — author the
  scene once, never per-preset copies.
- Legacy uCode3/uCode4 names are retired; spatial work is Mode 9 /
  uCode+ only.
