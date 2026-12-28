# Desert — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-28, following [../classic-edition.md](../classic-edition.md):
p180 INDEX, p181 DUNE, p182 OASIS, p183 NIGHT.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 180 continues Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): decade bases in the
100s, Theatre p110, Museum p120, Aquarium p130, Cinema p140,
Circus p150, Summit p160, Forest p170, then Desert p180, next
bases p190 and so on, page numbers staying three digits. Book
spreads pair 180|181 and 182|183; every page carries a
`P180 INDEX` footer and the index lists 181-183.

Masthead (two rows, one-based columns, same slots as Forest):
row 1 selector `P18x` (1-4), service `DESERT` (6-11), page
(18-20), title (22-29); row 2 status (1-12) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/desert.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
