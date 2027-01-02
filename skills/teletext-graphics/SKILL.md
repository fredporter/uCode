---
name: teletext-graphics
lane: ucode
owner: uCode
version: 0.0.0
description: "Generate GridCore teletext mosaic graphics, maps, and stamps using 2x3 sextants and the Bedstead register."
tier: deterministic
task: author-teletext-graphics
max_input: 8000
output: mosaic-page
escalate_on: register-or-palette-fail
---

# GridCore teletext graphics

Run this workflow from the uCode checkout.

## The sextant model

Use the mosaic helpers in `packages/gridcore/src/teletext/`
(`graphics.ts`, `mosaic.ts`, `block2x3.ts`) for stamps, lines,
rectangles, ellipses, flood fill and image conversion
(`stampMosaic`, `drawMosaicLine`, `drawMosaicRectangle`,
`fillMosaicRegion`, `drawMosaicEllipse`, `imageToMosaicStamp`,
`extractMosaicStamp`; built-in stamps in `BUILTIN_MOSAIC_STAMPS`).
A stamp is a boolean raster in sextant coordinates: each page
cell encodes a 2x3 mask, bits 0-5 running left-to-right,
top-to-bottom (bit 0 top-left, 1 top-right, 2 mid-left, 3
mid-right, 4 bottom-left, 5 bottom-right). Convert masks through
`blockToPattern` / `patternToBlock` in `mosaic.ts` — that pair
round-trips all 64 patterns exactly, so author in whichever
shape is clearer and convert, never hand-pack bits elsewhere.

One trap: `calculateMosaicBlock` invents a coordinate-seeded
pattern for a plain (non-mosaic) cell. It is a fallback for
rendering, not an authoring source — never read a plain cell's
pattern back as if it were authored art, and do not pin it in a
fixture.

## Faces and registers

Bedstead (SAA5050) is the sole teletext face; do not substitute
(`library/devices/mode7-teletext.md`). Its atlas is 12x20 mono
(`packages/gridcore/src/seeds/bedstead-pixels.ts`), so test
graphics in the 12x20 Bedstead cell. The 8x8 register is Press
Start 2P, the Mode 1 terminal face — it is not a teletext map
register, and flat maps authored for teletext stay in sextant
coordinates on the page geometry they ship in.

Contiguous and separated graphics are control codes, not
different art: `CONTIGUOUS_GRAPHICS` 0x19 and
`SEPARATED_GRAPHICS` 0x1a in `control.ts`. Author the mask once
and select the rendering through the control stream; the
separated bar helper is `writeSeparatedBar` in
`reader-model.ts`. Keep foreground and background in the
GridCore palette (fastext colours red/green/yellow/cyan are
navigation, not decoration — do not spend them on art that a
reader could mistake for a link).

## Composition

Mosaic scenes are a layer, not the page: shipped sets compose
`header`, `scene`, `subject` in order, later layer wins, and a
placed cell is `{x, y, cell: {char, fg, bg, mosaic}}` (see
`library/teletext/README.md`). Keep features that cross page
boundaries on the same coordinate system and verify the join in
the reader as a book spread (81x29: two 40x25 panels, one-cell
gutter, two nav rows above and below) — a scene that joins on
single pages can still break at the gutter. Astral sextant
characters compose whole; count them as one code point when
wrapping or slicing rows.

## Verify before landing

- Every mask round-trips through `blockToPattern` /
  `patternToBlock`; no pattern outside 0-63.
- No cell out of bounds for the edition geometry (classic
  40x25, authored wide 80x24), and the scene layer does not
  overwrite masthead, status or fastext rows.
- Contiguous and separated renderings are both checked where
  the set uses them; patterns are pinned by
  `packages/gridcore/test/` (spread and classic-provider tests)
  and previewed by rendering the page set through the reader
  model — there is no `frontend-vue` bitmap preview in this
  repo.
- Manifest hashes are regenerated after any art change, and
  `python3 scripts/check_docs_drift.py` passes.
