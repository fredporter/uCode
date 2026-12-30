# Pottery — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-31, following [../classic-edition.md](../classic-edition.md):
p550 INDEX, p551 CLAY, p552 WHEEL, p553 GLAZE.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 550 continues the 500s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Forge took p540,
so Pottery takes p550 and the next base is p560. Book
spreads pair 550|551 and 552|553; every page carries a
`P550 INDEX` footer and the index lists 551-553.

Masthead (two rows, one-based columns): row 1 selector `P55x`
(1-4), service `POTTERY` (6-12), page (18-20), title
(22-27); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/pottery.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
