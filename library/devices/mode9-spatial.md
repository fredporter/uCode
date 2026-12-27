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

## Manifest register

`mode9/ucore-extension.json` is the mode's `ucode.mode/1` manifest
(id `ucode_plus`, kind `tool`, surface `voxel`, `optional: true`,
`skills: []`). It declares exactly one geometry register,
`teletext-trace` at 40 columns x 25 rows, marked default — the
register this entry documents, kept in agreement by drift-guard R9
(see [docs/MODE_MANIFESTS.md](../../docs/MODE_MANIFESTS.md)). The
voxel scene itself declares no register: there is no fixed scene
size to author against, only the trace export is sized.

## Trace export contract

Measured in `mode9/src/trace.rs` and `mode9/src/char_map.rs`:

- `trace_bitmap(grayscale, width, height, threshold, style_preset)`
  returns both an SVG (run-length foreground rects, `viewBox` at the
  input bitmap's own width/height) and a teletext screen as plain
  text, 40 characters x 25 lines, in one `TracedVectorResult`.
- The teletext side quantises any input size down to the fixed
  40x25 screen: each cell samples its `img_width/40` x
  `img_height/25` pixel block as 2x3 sub-blocks against the
  threshold, producing a G1 mosaic sextant per cell. Input size
  never changes output size.
- Foreground is `luminance >= threshold`; there is no separate
  background pass, so a fully-foreground bitmap traces as full-width
  runs and a fully-background one as an empty SVG body with a blank
  40x25 screen.
- Style presets are colour treatments over the same geometry
  (`mono_blueprint`, `mono_paper`, `mono_teletext`, `pixel_art`,
  default minimal line); an unknown preset name falls through to
  the default rather than erroring.
- The screen buffer also renders back to SVG at 40x25 character
  blocks (`char_map.rs`), so trace output round-trips
  bitmap -> teletext text -> block SVG without a second geometry.

## Discovery status

Mode 9 is the only mode that declares an `api_prefix`
(`/api/vector`), so discovery reads it as `declared`, not
`available`, until a host actually answers that prefix under
`--probe-base` (Modes 1 and 7, with no `api_prefix`, read
`available` on homes alone). Consumers render `declared` as
planned. Host embedding of that probe is still open; nothing in
this repo serves `/api/vector` by itself.

## Catalogue position

No catalogued title declares a Mode 9, spatial or voxel runtime
in [catalogue.json](../catalogue.json), and no title declares a
Mode 9 skin (see [skins-and-controls.md](skins-and-controls.md)).
Mode 9 is a tool surface other content is exported through, not a
target any library title is verified against today.

## Homes in this repo

- `mode9/src/` — Rust engine (`uvcore`): SVG parsing, software
  rasterizer, quantisation into Bedstead glyphs and GridCore layers.
- `mode9/python/` — Python bindings and Banana Studio surface.
- `mode9/fixtures/`, `mode9/palettes/` — test scenes and palettes.
- `mode9/docs/` — integration spec, After Hours teletext spec and
  assistant delivery sprints, indexed by `mode9/docs/README.md`.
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
