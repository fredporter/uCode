# Tundra — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p290 INDEX, p291 MOSS, p292 PERMAFROST, p293 AURORA.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 290 completes the decade bases in the 200s under
Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p200 is Night Mail,
Valley took p210, Canyon p220, Glacier p230, Volcano p240,
Reef p250, Wetland p260, Highland p270, Savanna p280,
Tundra p290; the next base is p310 (p300 is Harbour Lights).
Book spreads pair 290|291 and 292|293; every page carries a
`P290 INDEX` footer and the index lists 291-293.

Masthead (two rows, one-based columns, same slots as Savanna
with the shorter service name): row 1 selector `P29x` (1-4),
service `TUNDRA` (6-11), page (18-20), title (22-31);
row 2 status (1-25) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/tundra.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
