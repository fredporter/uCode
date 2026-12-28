# Theatre — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-28, following [../classic-edition.md](../classic-edition.md):
p110 INDEX, p111 CURTAIN, p112 INTERVAL, p113 ENCORE.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 110 is the first set under Fred's 2026-12-28
allocation decision ([../allocation.md](../allocation.md)):
decade bases continue in the 100s after the 900s decades
closed at Ferry p990, so the next bases are p120, p130 and
so on, page numbers staying three digits. Book spreads pair
110|111 and 112|113; every page carries a `P110 INDEX`
footer and the index lists 111-113.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P11x` (1-4), service `THEATRE` (6-12), page
(18-20), title (22-32); row 2 status (1-12) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/theatre.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
