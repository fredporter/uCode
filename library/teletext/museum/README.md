# Museum — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-28, following [../classic-edition.md](../classic-edition.md):
p120 INDEX, p121 GALLERY, p122 ARCHIVE, p123 POSTCARDS.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 120 continues Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): decade bases in the
100s, Theatre p110 then Museum p120, next bases p130, p140
and so on, page numbers staying three digits. Book spreads
pair 120|121 and 122|123; every page carries a `P120 INDEX`
footer and the index lists 121-123.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P12x` (1-4), service `MUSEUM` (6-11), page
(18-20), title (22-32); row 2 status (1-12) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/museum.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
