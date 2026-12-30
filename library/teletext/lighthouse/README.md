# Lighthouse — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-30, following [../classic-edition.md](../classic-edition.md):
p470 INDEX, p471 LAMP, p472 ROCKS, p473 KEEPER.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 470 continues the 400s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Farm holds p460,
so Lighthouse takes p470 and the next base is p480. Book
spreads pair 470|471 and 472|473; every page carries a
`P470 INDEX` footer and the index lists 471-473.

Masthead (two rows, one-based columns): row 1 selector `P47x`
(1-4), service `LIGHTHOUSE` (6-15), page (18-20), title
(22-28); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/lighthouse.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
