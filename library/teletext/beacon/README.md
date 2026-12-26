# Beacon — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-26, following [../classic-edition.md](../classic-edition.md):
p980 INDEX, p981 LAMP, p982 ROCKS, p983 DAWN.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 980 continues the decade bases Garden opened at 910,
Weather 920, River 930, Market 940, Station 950, Observatory
960 and Bakery 970: hundreds 100-900 are allocated and teletext
page numbers stay three digits, so further sets take decade
bases inside a hundred (910, 920, …, 980) clear of the
hundred's own pages; 990 is the last decade base in the 900s.
Book spreads pair 980|981 and 982|983; every page carries a
`P980 INDEX` footer and the index lists 981-983.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P98x` (1-4), service `BEACON` (6-11), page
(18-20), title (22-32); row 2 status (1-7) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/beacon.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
