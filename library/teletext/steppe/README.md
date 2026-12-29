# Steppe — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p350 INDEX, p351 GRASS, p352 HERDS, p353 WIND.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 350 continues the 300s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p300 is Harbour Lights,
Estuary took p310, Fjord p320, Lagoon p330, Meadow p340,
Steppe takes p350, and the next base is p360. Book spreads
pair 350|351 and 352|353; every page carries a `P350 INDEX`
footer and the index lists 351-353.

Masthead (two rows, one-based columns, same slots as Meadow
with the same service-name length): row 1 selector `P35x`
(1-4), service `STEPPE` (6-11), page (18-20), title (22-26);
row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/steppe.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
