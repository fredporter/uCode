# Savanna — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p280 INDEX, p281 ACACIA, p282 WATERHOLE, p283 DUST.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 280 continues the decade bases in the 200s under
Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p200 is Night Mail,
Valley took p210, Canyon p220, Glacier p230, Volcano p240,
Reef p250, Wetland p260, Highland p270, Savanna p280; the
next base is p290.
Book spreads pair 280|281 and 282|283; every page carries a
`P280 INDEX` footer and the index lists 281-283.

Masthead (two rows, one-based columns, same slots as Highland
with the shorter service name): row 1 selector `P28x` (1-4),
service `SAVANNA` (6-12), page (18-20), title (22-30);
row 2 status (1-25) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/savanna.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
