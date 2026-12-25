# Station — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-26, following [../classic-edition.md](../classic-edition.md):
p950 INDEX, p951 PLATFORM, p952 DEPARTURES, p953 LAST TRAIN.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 950 continues the decade bases Garden opened at 910,
Weather continued at 920, River at 930 and Market at 940:
hundreds 100-900 are allocated and teletext page numbers stay
three digits, so further sets take decade bases inside a
hundred (910, 920, 930, 940, 950, …) clear of the hundred's
own pages. Book spreads pair 950|951 and 952|953; every page
carries a `P950 INDEX` footer and the index lists 951-953.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P95x` (1-4), service `STATION` (6-12), page
(18-20), title (22-32); row 2 status (1-7) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/station.test.ts`:
geometry, layers, bounds, manifest hashes/sizes, masthead and
index links.
