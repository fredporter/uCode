# Ferry — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-26, following [../classic-edition.md](../classic-edition.md):
p990 INDEX, p991 CROSSING, p992 WHARF, p993 LAST FERRY.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 990 is the last decade base in the 900s, closing the
run Garden opened at 910 (Weather 920, River 930, Market 940,
Station 950, Observatory 960, Bakery 970, Beacon 980): hundreds
100-900 are allocated and teletext page numbers stay three
digits, so a further set needs a new allocation decision rather
than another decade base. Book spreads pair 990|991 and
992|993; every page carries a `P990 INDEX` footer and the
index lists 991-993.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P99x` (1-4), service `FERRY` (6-10), page
(18-20), title (22-32); row 2 status (1-8) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/ferry.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
