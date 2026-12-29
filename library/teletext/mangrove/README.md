# Mangrove — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-30, following [../classic-edition.md](../classic-edition.md):
p410 INDEX, p411 ROOTS, p412 CRABS, p413 TIDE.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 410 opens the 400s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Orchard already holds
p400 and the 300s decades completed with Saltpan at p390, so
Mangrove takes p410 and the next base is p420. Book spreads
pair 410|411 and 412|413; every page carries a `P410 INDEX`
footer and the index lists 411-413.

Masthead (two rows, one-based columns): row 1 selector `P41x`
(1-4), service `MANGROVE` (6-13), page (18-20), title (22-26);
row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/mangrove.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
