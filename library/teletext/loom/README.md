# Loom — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-31, following [../classic-edition.md](../classic-edition.md):
p560 INDEX, p561 WARP, p562 WEFT, p563 CLOTH.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 560 continues the 500s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Pottery took p550,
so Loom takes p560 and the next base is p570. Book
spreads pair 560|561 and 562|563; every page carries a
`P560 INDEX` footer and the index lists 561-563.

Masthead (two rows, one-based columns): row 1 selector `P56x`
(1-4), service `LOOM` (6-9), page (18-20), title
(22-27); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/loom.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
