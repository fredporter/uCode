# Glacier — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p230 INDEX, p231 ICEFIELD, p232 CREVASSE, p233 MELTWATER.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 230 continues the decade bases in the 200s under
Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p200 is Night Mail,
Valley took p210, Canyon p220, Glacier p230; the next base
is p240. Book spreads pair 230|231 and 232|233; every page
carries a `P230 INDEX` footer and the index lists 231-233.

Masthead (two rows, one-based columns, same slots as Canyon):
row 1 selector `P23x` (1-4), service `GLACIER` (6-12), page
(18-20), title (22-30); row 2 status (1-17) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/glacier.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
