# Farm — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-30, following [../classic-edition.md](../classic-edition.md):
p460 INDEX, p461 PADDOCK, p462 BARN, p463 HARVEST.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 460 continues the 400s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Village holds p450,
so Farm takes p460 and the next base is p470. Book spreads
pair 460|461 and 462|463; every page carries a `P460 INDEX`
footer and the index lists 461-463.

Masthead (two rows, one-based columns): row 1 selector `P46x`
(1-4), service `FARM` (6-9), page (18-20), title
(22-28); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/farm.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
