# Island — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-28, following [../classic-edition.md](../classic-edition.md):
p190 INDEX, p191 SHORE, p192 LAGOON, p193 REEF.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 190 completes the decade bases in the 100s under
Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Theatre p110, Museum
p120, Aquarium p130, Cinema p140, Circus p150, Summit p160,
Forest p170, Desert p180, then Island p190; the next bases
are the 200s decades (p210 on, p200 being Night Mail), page
numbers staying three digits. Book spreads pair 190|191 and
192|193; every page carries a `P190 INDEX` footer and the
index lists 191-193.

Masthead (two rows, one-based columns, same slots as Desert):
row 1 selector `P19x` (1-4), service `ISLAND` (6-11), page
(18-20), title (22-27); row 2 status (1-12) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/island.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
