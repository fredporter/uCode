# Reef — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p250 INDEX, p251 CORAL, p252 LAGOON, p253 BREAKER.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 250 continues the decade bases in the 200s under
Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p200 is Night Mail,
Valley took p210, Canyon p220, Glacier p230, Volcano p240,
Reef p250; the next base is p260. Book spreads pair 250|251
and 252|253; every page carries a `P250 INDEX` footer and
the index lists 251-253.

Masthead (two rows, one-based columns, same slots as Volcano):
row 1 selector `P25x` (1-4), service `REEF` (6-9), page
(18-20), title (22-28); row 2 status (1-24) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/reef.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
