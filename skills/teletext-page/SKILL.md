---
name: teletext-page
description: Generate or update GridCore teletext pages, linked spreads, companion pages, and Fastext navigation in uCode.
---

# GridCore teletext pages

Run this workflow from the uCode checkout.

Build content as a 40×25 Bedstead page using the GridCore reader model in `packages/gridcore/src/teletext/` (`page.ts` registers, `reader-model.ts`, `spread.ts`). Before allocating page numbers, read the set index in `library/teletext/README.md` — page bases in use are listed there — and follow `library/teletext/classic-edition.md` for masthead slots, book-spread pairing, manifest and acceptance proof. The reader surface that dispatches pages to a host is not in this repo, so Fastext and companion mappings are declared in the set manifest and index page, then verified in the host. Reuse the existing header, status, and Fastext rows. Wrap content by display cell, count astral characters as one code point, and use the existing paired rows for double-height text.

Link each companion page back to its primary page. Assemble the same logical pages as an 80×25 spread or an 80×50 wall when the reader has room. Check that page number entry, click targets, and Fastext resolve to the same destinations at narrow and wide sizes. Use supplied or original copy and retain provenance for archive material.
