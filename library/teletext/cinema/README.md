# Cinema — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-28, following [../classic-edition.md](../classic-edition.md):
p140 INDEX, p141 MARQUEE, p142 MATINEE, p143 CREDITS.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 140 continues Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): decade bases in the
100s, Theatre p110, Museum p120, Aquarium p130, then Cinema
p140, next bases p150, p160 and so on, page numbers staying
three digits. Book spreads pair 140|141 and 142|143; every
page carries a `P140 INDEX` footer and the index lists 141-143.

Masthead (two rows, one-based columns, same slots as Aquarium):
row 1 selector `P14x` (1-4), service `CINEMA` (6-11), page
(18-20), title (22-32); row 2 status (1-12) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/cinema.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
