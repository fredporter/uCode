# Fjord — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p320 INDEX, p321 CLIFF, p322 FALLS, p323 FERRY.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 320 continues the 300s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p300 is Harbour Lights,
Estuary took p310, Fjord takes p320, and the next base is p330.
Book spreads pair 320|321 and 322|323; every page carries a
`P320 INDEX` footer and the index lists 321-323.

Masthead (two rows, one-based columns, same slots as Estuary
with the shorter service name): row 1 selector `P32x` (1-4),
service `FJORD` (6-10), page (18-20), title (22-27);
row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/fjord.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
