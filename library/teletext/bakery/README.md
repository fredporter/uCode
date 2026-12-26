# Bakery — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-26, following [../classic-edition.md](../classic-edition.md):
p970 INDEX, p971 OVEN, p972 DOUGH, p973 FIRST LOAF.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 970 continues the decade bases Garden opened at 910,
Weather 920, River 930, Market 940, Station 950 and Observatory
960: hundreds 100-900 are allocated and teletext page numbers
stay three digits, so further sets take decade bases inside a
hundred (910, 920, …, 970) clear of the hundred's own pages.
Book spreads pair 970|971 and 972|973; every page carries a
`P970 INDEX` footer and the index lists 971-973.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P97x` (1-4), service `BAKERY` (6-11), page
(18-20), title (22-32); row 2 status (1-7) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/bakery.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
