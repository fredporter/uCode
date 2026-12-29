# Prairie — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p370 INDEX, p371 TALLGRASS, p372 BISON, p373 FIRE.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 370 continues the 300s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p300 is Harbour Lights,
Estuary took p310, Fjord p320, Lagoon p330, Meadow p340,
Steppe p350, Pampas p360, Prairie takes p370, and the next
base is p380. Book spreads pair 370|371 and 372|373; every
page carries a `P370 INDEX` footer and the index lists 371-373.

Masthead (two rows, one-based columns): row 1 selector `P37x`
(1-4), service `PRAIRIE` (6-12), page (18-20), title (22-30);
row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/prairie.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
