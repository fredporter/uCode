# Observatory — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-26, following [../classic-edition.md](../classic-edition.md):
p960 INDEX, p961 DOME, p962 MERIDIAN, p963 NIGHT LOG.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 960 continues the decade bases Garden opened at 910,
Weather 920, River 930, Market 940 and Station 950: hundreds
100-900 are allocated and teletext page numbers stay three
digits, so further sets take decade bases inside a hundred
(910, 920, 930, 940, 950, 960, …) clear of the hundred's own
pages. Book spreads pair 960|961 and 962|963; every page
carries a `P960 INDEX` footer and the index lists 961-963.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P96x` (1-4), service `OBSERVATORY` (6-16), page
(18-20), title (22-32); row 2 status (1-7) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/observatory.test.ts`:
geometry, layers, bounds, manifest hashes/sizes, masthead and
index links.
