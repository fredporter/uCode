# Circus — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-28, following [../classic-edition.md](../classic-edition.md):
p150 INDEX, p151 BIG TOP, p152 TIGHTROPE, p153 FINALE.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 150 continues Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): decade bases in the
100s, Theatre p110, Museum p120, Aquarium p130, Cinema p140,
then Circus p150, next bases p160, p170 and so on, page
numbers staying three digits. Book spreads pair 150|151 and
152|153; every page carries a `P150 INDEX` footer and the
index lists 151-153.

Masthead (two rows, one-based columns, same slots as Cinema):
row 1 selector `P15x` (1-4), service `CIRCUS` (6-11), page
(18-20), title (22-32); row 2 status (1-12) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/circus.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
