# Wetland — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p260 INDEX, p261 MARSH, p262 REEDS, p263 EGRET.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 260 continues the decade bases in the 200s under
Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p200 is Night Mail,
Valley took p210, Canyon p220, Glacier p230, Volcano p240,
Reef p250, Wetland p260; the next base is p270. Book spreads
pair 260|261 and 262|263; every page carries a `P260 INDEX`
footer and the index lists 261-263.

Masthead (two rows, one-based columns, same slots as Reef):
row 1 selector `P26x` (1-4), service `WETLAND` (6-12), page
(18-20), title (22-26); row 2 status (1-24) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/wetland.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
