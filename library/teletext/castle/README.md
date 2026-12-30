# Castle — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-30, following [../classic-edition.md](../classic-edition.md):
p440 INDEX, p441 TOWERS, p442 GATE, p443 MOAT.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 440 continues the 400s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Windmill holds p430,
so Castle takes p440 and the next base is p450. Book spreads
pair 440|441 and 442|443; every page carries a `P440 INDEX`
footer and the index lists 441-443.

Masthead (two rows, one-based columns): row 1 selector `P44x`
(1-4), service `CASTLE` (6-11), page (18-20), title
(22-27); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/castle.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
