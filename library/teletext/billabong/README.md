# Billabong — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-30, following [../classic-edition.md](../classic-edition.md):
p380 INDEX, p381 LILIES, p382 HERON, p383 DRYING.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 380 continues the 300s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p300 is Harbour Lights,
Estuary took p310, Fjord p320, Lagoon p330, Meadow p340,
Steppe p350, Pampas p360, Prairie p370, Billabong takes p380,
and the next base is p390. Book spreads pair 380|381 and
382|383; every page carries a `P380 INDEX` footer and the
index lists 381-383.

Masthead (two rows, one-based columns): row 1 selector `P38x`
(1-4), service `BILLABONG` (6-14), page (18-20), title (22-27);
row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/billabong.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
