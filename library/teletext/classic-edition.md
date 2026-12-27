# Authoring a classic 40-column edition

How to produce the classic 40x25 edition of a teletext page set.
The index, edition contract and measured 40-column proof live in
[README.md](README.md); device geometry lives in
[../devices/mode7-teletext.md](../devices/mode7-teletext.md).
This page is the authoring procedure above that proof. Status at
2026-12-24: the first classic edition exists —
[after-hours-classic/](after-hours-classic/README.md), re-authored
page by page from the wide set with its own manifest and pinning
test. This guide is what made it honest rather than clipped.

## Why re-author, never clip

The proof in the index measured a 40-column clip of After Hours
losing 288 of 495 text cells (58%), because subject text on an
80-column art page routinely lives in the right half. Scaling,
wrapping or truncating a wide page therefore produces a broken
page that still claims classic support. A classic edition is a
separate authored export: same set, same page numbers, its own
directory, manifest and hashes.

## Layout rules for 40 columns

- One page is exactly 40 columns by 25 rows. No text or mosaic
  cell sits at x >= 40, and every composed row is 40 cells wide.
- The masthead is re-composed, not shrunk: selector, service,
  page number, title, status and clock must fit inside 40
  columns with the title still readable. If the wide title does
  not fit, shorten the title for the classic edition and record
  the change in the manifest entry; never let slots overlap.
- Body text is re-flowed by hand. Lines written for 80 columns
  become two or more 40-column lines, which costs rows: a page
  that fills 24 wide rows will not fit 25 classic rows, so the
  classic page either drops secondary material or splits across
  an extra page number. Splitting changes fastext targets, so
  the index page and every back-link are re-checked after any
  split.
- Mosaic art is redrawn at 40 columns, not sampled down. A 2x3
  mosaic cell is the smallest unit; halving wide art merges
  cells and destroys letterforms. Keep the subject silhouette
  and redraw detail at the coarser grid.
- Colour and conceal/blink attributes carry over per cell;
  they are properties of the re-authored cells, not a filter
  applied to the wide page.

## Book-spread composition

Classic pages render side by side as a 2:1 book spread, left
panel the earlier page, right panel the next, flipping left to
right (see the reader layout note in [README.md](README.md)).
Authoring consequences:

- Page order is book order. Consecutive pages form spreads, so
  an index page pairs with the first content page; design the
  pair, not two unrelated singles.
- An odd page count leaves the final right panel empty. Prefer
  an even count, or end on a deliberate closing page; never pad
  with a blank that looks like a load failure.
- Fastext links still address single pages; the reader turns
  to the spread containing the target. Link labels must name
  the target page, not a panel position.
- The spread is 81 cells wide (40 + 1 gutter + 40) and 29 rows
  with nav rows; width counts code points, so astral mosaic
  sextants stay whole and the gutter stays at cell 41. Full
  contract, including cover clamps and the no-renderer-yet
  status: [README.md](README.md) book-spread contract.

## Edition packaging

A classic edition follows the same `ucode.teletext.edition/1`
contract as a wide set, in its own directory (for example
`after-hours-classic/` beside `after-hours/`):

- `manifest.json` with `columns: 40`, `rows: 25`, the same
  `page_base` as the wide set, and per-page `sha256`/`bytes`
  recomputed from the classic files — never copied from the
  wide manifest.
- One `pNNN.json` per page with `columns: 40`, `rows: 25` and
  the same layer names (`header`, `scene`, `subject`) so hosts
  compose both editions through one path.
- A pinning test beside the wide set's test, asserting schema,
  geometry, layer order, fastext targets resolving inside the
  classic set, and no cell at x >= 40.
- The set's row in the index table in [README.md](README.md)
  gains the classic geometry and manifest link only when the
  edition and its test exist. Until then the row says wide-only.

## Acceptance proof

A classic edition is done when all of these hold, measured on
the shipped files:

1. Every page composes to 25 rows of exactly 40 cells.
2. No text or mosaic cell sits at x >= 40.
3. Masthead slots fit inside 40 columns without overlap.
4. Every fastext target resolves to a page in the classic set,
   and every page links back to the index.
5. Manifest `sha256` and `bytes` match the files on disk.
6. The pinning test passes and the docs drift guard is clean.

Anything short of that is a draft edition: keep it out of the
index table, or list it as planned, so discovery never upgrades
a claim by listing it — the same honesty rule the library
catalogue applies to titles
([../catalogue.md](../catalogue.md)).
