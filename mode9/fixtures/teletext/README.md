# After Hours teletext fixtures

P301 and P302 are the compatibility fixtures for the uCode Teletext library
round. They carry the reference metadata and the art primitives the uCore
approvals matrix draws today, so the uCodePlus engine can be held against it
before the matrix changes hands.

## What a fixture holds

| Field | Meaning |
| --- | --- |
| `masthead` | The six row-1 fields; `src/teletext.rs` reflows them into the After Hours slots (selector 1, service 6, page 22, title 27, status 51, clock right-aligned through 80). |
| `masthead_colours` | Per-slot colours, kept as data so a page can restyle. |
| `reference_header` | Row-1 placements the matrix writes today. Used by the parity test. |
| `scene`, `subject` | Art primitives: `lines` are mosaic-dot segments, `text` is cells at a zero-based position. |
| `provenance` | Where the placement came from and what is still missing, so a run can be reproduced. |

Geometry is fixed: 80 × 24 cells, 2 × 3 mosaics, layer ids `header`, `scene`,
`subject`.

## The six pages

| Page | Title | Scene | Subject |
| --- | --- | --- | --- |
| P300 | INDEX | 10 × 14 pixel logotype (`AFTER` / `HOURS`) in cyan, one rule | Title list with yellow numbers and a `>>` marker on the dungeon |
| P301 | FREE FLIGHT | Stepped cyan Earth limb | Astronaut: helmet with visor notch, arms out, two legs |
| P302 | WRONG DOOR | Text map: explorer, canine, doorway, dragon | Dragon head: solid mass, knocked-out eye, horns, jaw with teeth and a nostril, ribbed wing |
| P303 | NIGHT SHIFT | C64-style frame (blue bands, magenta inner rule, cyan corners), six gantries, ladders, exit | `EXIT` and `GAP` labels |
| P304 | INSERT COIN | Perspective frames and diagonals to the white gate | Twelve cyan depth fragments, `PUSH START` |
| P305 | HIGH SCORES | Yellow cup, handles, stem, base | Aligned table, HEX at 999999, `P300 RETURN TO INDEX` |

## Render and check

```bash
cargo run --quiet -- --page 303 > /tmp/p303.json   # engine export
node scripts/teletext-parity.mjs                   # GridCore reference dump
python3 scripts/teletext-preview.py                # text previews for review
python3 scripts/export_edition.py --page-base 700  # the edition the Reader mounts
```

The Reader mounts the collection at P700–P705, so the exported edition is renumbered:
`--page-base` rewrites the fixture's page, its masthead and the page numbers written
into the artwork on a temporary copy before rendering, and the manifest counts the
fields it changed per page. The fixtures stay at 3xx because they are the uCore
matrix's parity fixtures.

The export is the same shape the approvals matrix downloads: `version`, `task`,
`runner`, `page`, `columns`, `rows`, `mosaic`, `layers[]`. `scripts/teletext-preview.py`
writes `p<page>-{header,scene,subject,all}.txt` so a reviewer can check each layer
alone and then the composite without a browser.

## Verified 1 December 2026

- `cargo test` → 31 lib tests, 14 of them new for this module.
- Header: reflow matches `reference_header` character for character and colour for
  colour on all six pages (`engine_header_matches_the_matrix`).
- Scene and subject: the Rust rasteriser is **cell for cell identical** to GridCore's
  own `drawMosaicLine` / `drawMosaicRectangle` / `fillMosaicRegion` / `stampMosaic`
  replay, for every page:

  | Page | Scene cells | Subject cells |
  | --- | --- | --- |
  | P300 | 208 | 90 |
  | P301 | 142 | 53 |
  | P302 | 46 | 199 |
  | P303 | 974 | 7 |
  | P304 | 429 | 36 |
  | P305 | 112 | 76 |

  The comparison caught one real bug while it was being written: the harness
  flattened ragged stamp rows without padding, which shifted the P300 knockout by a
  dot. GridCore indexes stamp pixels as `y * width + x`, so rows must be padded.

## The 40-column decoder edition

`uvcore --page 303 --broadcast` renders a decoder-compatible 40 × 24 edition:

- **Column 1 is reserved** for a control code and is empty on every row, which a
  test asserts for all six pages.
- The masthead reflows into the decoder slots — page 2, service 6, title 18, clock
  31 right-aligned through 40 — so row 1 reads
  ` 305 AFTER HOURS HIGH SCORES    00:13/08`. The day prefix is dropped rather
  than truncated mid-value.
- Art is resampled to every second cell column, because 160 dots of master artwork
  cannot fit 80 dots of transmission.

Measured `all` cells per edition (3 December 2026, after the decoder compositions):

| Page | 40-column | Composition |
| --- | --- | --- |
| P300 | 322 | authored |
| P301 | 210 | authored |
| P302 | 304 | authored |
| P303 | 489 | authored |
| P304 | 306 | authored |
| P305 | 367 | authored |

Every After Hours page now composes its own 40-column art. A fixture may carry a
`broadcast` scene and subject drawn in the 80-dot field a 40-column page provides;
without them the engine resamples the master, which halves horizontal detail — a
fallback that remains for any new page, not a mode these six use. Authored art must
leave column 1 free; a test asserts the reserved column is empty on every row of every
page in both editions, and another asserts that any page carrying authored art also
carries a note saying what the fit cost.

What each composition had to give up:

- **P300** — the banner shortens to 76 dots so the page list fits beneath it.
- **P301** — the limb keeps its plateau and slopes, but the astronaut is drawn *larger*
  than the master's. At half the width a figure kept in proportion would be eight cells
  tall and lose both the visor and the legs.
- **P302** — the room map and the head cannot sit side by side at 39 usable cells, so
  the map keeps rows 2-5 as text and the dragon is drawn beneath it.
- **P303** — the border, gantries and exit are repositioned inside 80 dots of dot space,
  which is what its own note records.
- **P304** — the diagonals close on a narrower gate and the depth fragments shorten to an
  80-dot field.
- **P305** — the trophy keeps the top of the page at 56 dots and the table sits beneath
  it, with the winner still yellow because that row must survive a thumbnail.

P305 is the clearest case for composing: the master puts the trophy beside the table,
and 78 usable dots cannot carry both, so the cup keeps the top of the page at 56 dots
and the table sits beneath it. Authored, it is 260 scene cells against 113 for the
resample — the difference between a cup with a base narrower than its bowl and a
column of blocks.

Parity holds for **both editions**: scene and subject are cell for cell identical to
GridCore for the master pages and for the decoder editions, whether authored or
resampled.

## Known gaps

- Legibility at thumbnail size in the browser is still unconfirmed for the new P300
  logotype, the P301 astronaut and the P302 jaw; the dot previews are the only checks
  so far.
- P301's astronaut is a helmet, a visor block, arms and legs; it has no hands, and the
  visor is a dark rectangle rather than the master's erased notch, which did not survive
  the cell grid.
- P302 still lacks a brow ridge, and its wing is an outline rather than a membrane.
- P303's robot has limbs but no head detail at this scale.
- P304's depth comes from two nested frames plus fragments; a denser lattice would need
  more vertical dots than 72 allow.
- P301 and P302 decoder editions are resampled rather than composed; they are the next
  candidates now that P305's fit has shown what 78 usable dots can carry.
- Reader wiring shipped (provider mounts the edition at P700-P705);
  the Pixel Editor handoff is still a later step in
  [`mode9/docs/AFTER_HOURS_TELETEXT.md`](../../docs/AFTER_HOURS_TELETEXT.md).
