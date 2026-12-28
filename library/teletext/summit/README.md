# Summit — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-28, following [../classic-edition.md](../classic-edition.md):
p160 INDEX, p161 BASECAMP, p162 RIDGE, p163 DESCENT.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 160 continues Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): decade bases in the
100s, Theatre p110, Museum p120, Aquarium p130, Cinema p140,
Circus p150, then Summit p160, next bases p170, p180 and so on,
page numbers staying three digits. Book spreads pair 160|161
and 162|163; every page carries a `P160 INDEX` footer and the
index lists 161-163.

Masthead (two rows, one-based columns, same slots as Circus):
row 1 selector `P16x` (1-4), service `SUMMIT` (6-11), page
(18-20), title (22-29); row 2 status (1-12) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/summit.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
