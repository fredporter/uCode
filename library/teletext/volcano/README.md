# Volcano — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p240 INDEX, p241 CRATER, p242 LAVA, p243 ASHFALL.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 240 continues the decade bases in the 200s under
Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p200 is Night Mail,
Valley took p210, Canyon p220, Glacier p230, Volcano p240;
the next base is p250. Book spreads pair 240|241 and 242|243;
every page carries a `P240 INDEX` footer and the index lists
241-243.

Masthead (two rows, one-based columns, same slots as Glacier):
row 1 selector `P24x` (1-4), service `VOLCANO` (6-12), page
(18-20), title (22-28); row 2 status (1-24) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/volcano.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
