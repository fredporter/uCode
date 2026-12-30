# Village — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-30, following [../classic-edition.md](../classic-edition.md):
p450 INDEX, p451 GREEN, p452 SHOP, p453 WELL.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 450 continues the 400s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Castle holds p440,
so Village takes p450 and the next base is p460. Book spreads
pair 450|451 and 452|453; every page carries a `P450 INDEX`
footer and the index lists 451-453.

Masthead (two rows, one-based columns): row 1 selector `P45x`
(1-4), service `VILLAGE` (6-12), page (18-20), title
(22-27); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/village.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
