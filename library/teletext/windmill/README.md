# Windmill — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-30, following [../classic-edition.md](../classic-edition.md):
p430 INDEX, p431 SAILS, p432 MILLER, p433 WIND.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 430 continues the 400s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Waterfall holds p420,
so Windmill takes p430 and the next base is p440. Book spreads
pair 430|431 and 432|433; every page carries a `P430 INDEX`
footer and the index lists 431-433.

Masthead (two rows, one-based columns): row 1 selector `P43x`
(1-4), service `WINDMILL` (6-13), page (18-20), title
(22-27); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/windmill.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
