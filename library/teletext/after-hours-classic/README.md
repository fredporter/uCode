# After Hours — classic 40-column edition

The classic 40x25 edition of After Hours (p700-p705), re-authored
2026-12-24 following [../classic-edition.md](../classic-edition.md):
never a clip of the wide pages (a clip loses 58% of their text
cells; see the proof in [../README.md](../README.md)). Same page
numbers, same titles, statuses and subject text as the
[wide edition](../after-hours/manifest.json); mosaic scenes redrawn
at 40 columns. Each manifest entry's `fixture_sha256` is the wide
page it was re-authored from, so provenance is checkable.

## Masthead (re-composed for 40 columns)

Two rows, slots never overlap: row 1 selector `P7xx` (1-4), service
`AFTER HOURS` (6-16), page (18-20), title (22-32); row 2 status
(1-9) and clock right-aligned (29-40). One-based columns.

## Book spread

Six pages pair as three spreads in book order — 700|701, 702|703,
704|705 — left panel the earlier page, flipping left to right.
Every content page carries a `P700 INDEX` footer (p705 also keeps
its `P700 RETURN TO INDEX` line); the index lists 701-705.

## Acceptance proof

Pinned by `packages/gridcore/test/after-hours-classic.test.ts`:
every page 40x25 with header/scene/subject layers, no cell at
x >= 40 or y >= 25, composed rows 25 x 40, manifest sha256/bytes
match the files, index and back-links present in the artwork.
