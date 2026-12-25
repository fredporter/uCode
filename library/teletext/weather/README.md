# Weather — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-26, following [../classic-edition.md](../classic-edition.md):
p920 INDEX, p921 BAROMETER, p922 RAIN GAUGE, p923 FORECAST.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 920 continues the decade bases Garden opened at 910:
hundreds 100-900 are allocated and teletext page numbers stay
three digits, so further sets take decade bases inside a
hundred (910, 920, …) clear of the hundred's own pages. Book
spreads pair 920|921 and 922|923; every page carries a
`P920 INDEX` footer and the index lists 921-923.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P92x` (1-4), service `WEATHER` (6-12), page
(18-20), title (22-32); row 2 status (1-7) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/weather.test.ts`:
geometry, layers, bounds, manifest hashes/sizes, masthead and
index links.
