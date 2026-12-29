# Pampas — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p360 INDEX, p361 PLAINS, p362 CATTLE, p363 STORMS.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 360 continues the 300s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p300 is Harbour Lights,
Estuary took p310, Fjord p320, Lagoon p330, Meadow p340,
Steppe p350, Pampas takes p360, and the next base is p370.
Book spreads pair 360|361 and 362|363; every page carries a
`P360 INDEX` footer and the index lists 361-363.

Masthead (two rows, one-based columns, same slots as Steppe
with the same service-name length): row 1 selector `P36x`
(1-4), service `PAMPAS` (6-11), page (18-20), title (22-27);
row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/pampas.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
