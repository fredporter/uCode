# Saltpan — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-30, following [../classic-edition.md](../classic-edition.md):
p390 INDEX, p391 CRUST, p392 MIRAGE, p393 RAIN.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 390 continues the 300s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p300 is Harbour Lights,
Estuary took p310, Fjord p320, Lagoon p330, Meadow p340,
Steppe p350, Pampas p360, Prairie p370, Billabong p380 and
Saltpan takes p390, completing the 300s decades; Orchard
already holds p400, so the next base is p410. Book spreads
pair 390|391 and 392|393; every page carries a `P390 INDEX`
footer and the index lists 391-393.

Masthead (two rows, one-based columns): row 1 selector `P39x`
(1-4), service `SALTPAN` (6-12), page (18-20), title (22-27);
row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/saltpan.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
