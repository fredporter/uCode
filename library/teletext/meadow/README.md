# Meadow — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p340 INDEX, p341 BLOOM, p342 BEES, p343 HARVEST.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 340 continues the 300s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p300 is Harbour Lights,
Estuary took p310, Fjord p320, Lagoon p330, Meadow takes
p340, and the next base is p350. Book spreads pair 340|341
and 342|343; every page carries a `P340 INDEX` footer and
the index lists 341-343.

Masthead (two rows, one-based columns, same slots as Lagoon
with the same service-name length): row 1 selector `P34x`
(1-4), service `MEADOW` (6-11), page (18-20), title (22-28);
row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/meadow.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
