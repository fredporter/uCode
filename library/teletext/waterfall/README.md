# Waterfall — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-30, following [../classic-edition.md](../classic-edition.md):
p420 INDEX, p421 FALLS, p422 POOL, p423 MIST.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 420 continues the 400s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Orchard holds p400,
Mangrove p410, so Waterfall takes p420 and the next base is
p430. Book spreads pair 420|421 and 422|423; every page
carries a `P420 INDEX` footer and the index lists 421-423.

Masthead (two rows, one-based columns): row 1 selector `P42x`
(1-4), service `WATERFALL` (6-14), page (18-20), title
(22-26); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/waterfall.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
