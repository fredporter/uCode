# Vineyard — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-30, following [../classic-edition.md](../classic-edition.md):
p490 INDEX, p491 VINES, p492 GRAPES, p493 HARVEST.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 490 continues the 400s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Apiary holds
p480, so Vineyard takes p490 and the next base is p500. Book
spreads pair 490|491 and 492|493; every page carries a
`P490 INDEX` footer and the index lists 491-493.

Masthead (two rows, one-based columns): row 1 selector `P49x`
(1-4), service `VINEYARD` (6-13), page (18-20), title
(22-28); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/vineyard.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
