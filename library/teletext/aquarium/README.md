# Aquarium — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-28, following [../classic-edition.md](../classic-edition.md):
p130 INDEX, p131 TANKS, p132 TUNNEL, p133 FEEDING.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 130 continues Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): decade bases in the
100s, Theatre p110, Museum p120, then Aquarium p130, next
bases p140, p150 and so on, page numbers staying three
digits. Book spreads pair 130|131 and 132|133; every page
carries a `P130 INDEX` footer and the index lists 131-133.

Masthead (two rows, one-based columns, same slots as Museum):
row 1 selector `P13x` (1-4), service `AQUARIUM` (6-13), page
(18-20), title (22-32); row 2 status (1-12) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/aquarium.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
