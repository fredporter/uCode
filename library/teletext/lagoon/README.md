# Lagoon — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p330 INDEX, p331 REEF, p332 SHALLOWS, p333 CHANNEL.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 330 continues the 300s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p300 is Harbour Lights,
Estuary took p310, Fjord p320, Lagoon takes p330, and the
next base is p340. Book spreads pair 330|331 and 332|333;
every page carries a `P330 INDEX` footer and the index
lists 331-333.

Masthead (two rows, one-based columns, same slots as Fjord
with the same service-name length): row 1 selector `P33x`
(1-4), service `LAGOON` (6-11), page (18-20), title (22-29);
row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/lagoon.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
