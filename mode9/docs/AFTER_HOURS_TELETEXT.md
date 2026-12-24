# After Hours

A fictional late-night arcade channel drawn in Teletext. Start at P300, tune through the games and return to the index from the high-score table. Give every page one action or problem the viewer can read from the grid.

**Status (2026-12-24):** the first transmission shipped as a
renumbered edition — authored P300-P305, served P700-P705 from
`library/teletext/after-hours/` (`ucode.teletext.edition/1`
manifest with per-page sha256/bytes), indexed in
`library/teletext/README.md`. `AfterHoursProvider`
(`packages/gridcore/src/teletext/after-hours.ts`) mounts it beside
the catalogue, renumbers only the masthead selector/page fields,
and `packages/gridcore/test/after-hours.test.ts` pins the set.
The plan below is the record it was built from; the Pixel Editor
handoff (step 5) has no After Hours-specific implementation in
this repo yet.

## Cline round

Cline owns the implementation round and authors the generation and processing Skills. Put the graphics engine in uCodePlus and start with its existing rasterization, quantization and `/api/vector` extension. Consult the workspace `teletext-generation` Skill and revise it to route artists through the implemented engine. Keep phase-one generation deterministic and fixture-driven so it works offline.

uCode owns the shared GridCore cell, palette, mosaic and layer contracts. Reuse them or extend them in uCode when there is a shared need. uCore hosts the existing Teletext approvals matrix and uses the host extension contract to request layers. uFlow owns task and run state. Avoid introducing a second renderer, service or task store.

1. Use P301 and P302 as compatibility fixtures. Preserve the 80 × 24 export dimensions, 2 × 3 masks and header, scene and subject layer IDs. Capture enough reference metadata to reproduce a run.
2. Implement bounded header reflow, mosaic drawing and scene composition through the uCodePlus engine. Accept authored layout references and artwork instructions as data. Confirm parity at the cell level before switching the uCore matrix over.
3. Extend the same engine and Skills to P300 and P303–P305. Leave the artwork subject editable as its own layer throughout review.
4. Connect the reviewed pages to the uCode Teletext Reader through its existing page provider. Add an After Hours index entry and keep page-number navigation and back navigation working. Check the 80 × 24 artwork at desktop and narrow widths.
5. Add a handoff from the approvals matrix to the existing manual uCode Pixel Editor. Open the selected layer or region with its source page, layer ID, position, palette and 2 × 3 mask data. Return the edit as a new draft for review. Keep the approved Reader edition visible until the revision is approved.
6. Verify Rust and Python engine tests, GridCore interoperability and the browser round trip. Generate P302, manually change a motif in Pixel Editor, return it to review, approve the revision, and open P302 in the Reader. Confirm that unaffected cells match and that the export records the reviewed revision.


## Complete uCode Teletext library

After Hours is the first collection used to qualify the engine. Build the complete uCode Teletext library on the same uCodePlus capabilities for importing source layouts and artwork, reflowing headers, quantizing graphics, composing layers and generating pages. uCode owns the library and Reader experience. uCore hosts the approval and editing surfaces, and uFlow owns task and run state.

1. Inventory the existing collections, page providers and authoring paths. Record which pages are authored, generated from source data or supplied dynamically. Capture their page IDs, navigation, provenance and compatibility requirements.
2. Define a shared representation for source, reusable layout, editable layers, reviewed revision and Reader page. Keep stable page IDs and enough provenance to regenerate derived pages. Route all collection types through the same capabilities, using adapters where a collection has distinct inputs.
3. Prove the complete authoring loop with After Hours, then bring the remaining collections onto the shared path in stages. Keep discovery, page navigation, subpages and existing library content working throughout.
4. Close the library rollout when every in-scope collection has a verified Reader path and documented generation or import path. Verify that manually edited graphics round-trip through GridCore and review without losing their cell data.

## Reference import and header mapping

Use a BBC One P100 capture dated **Monday 3 October**, with the year unavailable in the reference excerpt. The visible header reads `P100`, `CEEFAX 100`, `Mon 3 Oct` and a clock beginning `20:49/5`. The clock is cropped. Use the date as evidence for the captured layout and create fictional time and status values for the artwork. [P100 capture](https://ttf.uk.net/wp-content/uploads/2024/05/Peter-Cattell-Clearview-Intelligence.pdf) · [Ceefax header variants](https://teletext.mb21.co.uk/gallery/ceefax/main2.shtml)

1. Record the capture link, service, page number, date and visible clock. If the source is a TTI, EP1 or T42 file, open a working copy in ZXNet and select the matching page and subpage. For a screenshot, overlay 40 columns using the decoded page area as the bounds. [ZXNet import formats](https://teletext.wiki.zxnet.co.uk/wiki/Zxnet_teletext_editor)
2. Transcribe the receiver row separately from the larger page title. Mark missing or cropped data. Split `CEEFAX 100` into service and transmitted-page fields.
3. Reflow the fields into row 1 of an 80 × 24 master. Keep character size constant and right-align the clock. Use the new middle slots for an original title and artwork-specific status.
4. Draw the composition in rows 2–24 with 2 × 3 mosaic cells and the existing GridCore renderer. A standalone five-row header includes row 1 and four rows for a recomposed motif. A decoder-compatible 40 × 24 edition requires its own reflow with space for control codes.

| Source field | 80-column placement | P301 example |
|---|---|---|
| Receiver selector `P100` | 01–05 | `P301` |
| Service `CEEFAX` | 06–21 | `AFTER HOURS` |
| Transmitted page `100` | 22–26 | `301` |
| Page-body headline | 27–50 | `FREE FLIGHT` |
| New artwork status | 51–64 | `FUEL 03` |
| Date and time at right | 65–80 | `SAT 00:13/08` |

## First transmission

| Page | Composition | Acceptance |
|---|---|---|
| P300 INDEX | Cyan mosaic wordmark on the left and a white title list with yellow page numbers on the right. Include P301–P305. | A viewer can locate the dungeon page in one glance. |
| P301 FREE FLIGHT | Tiny white astronaut above a stepped cyan Earth. Leave enough black space to convey distance. | The astronaut reads without the title. [NASA reference](https://www.nasa.gov/image-article/astronaut-bruce-mccandless-performs-the-first-untethered-spacewalk/) |
| P302 WRONG DOOR | A map with the explorer, canine, doorway and dragon on the left. Put an original mosaic dragon portrait on the right. | The viewer can find the door and see what the explorer has found. Use classic NetHack glyph conventions and the Amiga port as references. [NetHack Guidebook](https://www.nethack.org/download/5.0.0/nethack-500-Guidebook.pdf) |
| P303 NIGHT SHIFT | A maintenance robot climbs through a C64-inspired colour border and repeated gantries. The last ladder stops one cell short of the exit. | The route and missing step read before the heading. [CC0 platformer tiles](https://kenney-assets.itch.io/1-bit-platformer-pack) |
| P304 INSERT COIN | An Atari-inspired perspective tunnel. Magenta diagonals lead to a white gate, with cyan fragments for depth. | The perspective uses the full width and the tunnel has an original layout. |
| P305 HIGH SCORES | Yellow trophy on the left, aligned score table on the right. Give HEX the top score and return to P300. | The initials and score read as cleanly as the trophy silhouette. |

Check the composite and layers for every new page at desktop and narrow widths. Exercise revision, approval, and JSON download through the matrix. Inspect widened headers and banners for clipping. For any collectible edition, retain editable cell data, palette and renderer information with the preview. TeleNFT is the broadcast art precedent and Autoglyphs is the source-data precedent. [Teletext Is Art](https://ars.electronica.art/planetb/en/teletext-is-art/) · [Larva Labs archive](https://larvalabs.com/archive)

## Browser baseline for Cline

Local Chromium exercised both existing pages at 1280 px and 390 px, including all three layer previews, a revision that blocked export, and an approved JSON download. The responsive fix preserves the 80 × 24 backing image and scales its display to the matrix width. At thumbnail size the astronaut silhouette reads immediately. The current red outline on P302 reads more like a diagram than a dragon. Give the next subject layer a distinct head, eye and wing, then check the composite with the title hidden.
