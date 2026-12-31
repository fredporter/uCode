# Bindery — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-31, following [../classic-edition.md](../classic-edition.md):
p570 INDEX, p571 FOLD, p572 SEW, p573 COVER.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 570 continues the 500s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Loom took p560,
so Bindery takes p570 and the next base is p580. Book
spreads pair 570|571 and 572|573; every page carries a
`P570 INDEX` footer and the index lists 571-573.

Masthead (two rows, one-based columns): row 1 selector `P57x`
(1-4), service `BINDERY` (6-12), page (18-20), title
(22-26); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/bindery.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
