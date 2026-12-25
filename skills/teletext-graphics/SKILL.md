---
name: teletext-graphics
description: Generate GridCore teletext mosaic graphics, maps, and stamps using 2×3 sextants and the Bedstead register.
---

# GridCore teletext graphics

Run this workflow from the uCode checkout.

Use the mosaic helpers in `packages/gridcore/src/teletext/` (`graphics.ts`, `mosaic.ts`, `block2x3.ts`) for stamps, lines, rectangles, and image conversion. A stamp is a boolean raster in sextant coordinates. Each page cell encodes a 2×3 mask with bits 0–5 running left-to-right, top-to-bottom. Convert masks through `blockToPattern` / `patternToBlock` and keep foreground and background in the GridCore palette.

Test graphics in the 12×20 Bedstead cell; contiguous and separated patterns are pinned by `packages/gridcore/test/` (teletext-graphics and spread tests) and previewed by rendering the page set through the reader model — there is no `frontend-vue` bitmap preview in this repo. Keep features that cross page boundaries on the same coordinate system and verify the join in the reader. When building flat world maps, keep the same logical map dimensions and render on the square 8×8 register.
