# Daybreak — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-25, following [../classic-edition.md](../classic-edition.md):
p100 INDEX, p101 FIRST LIGHT, p102 TIDE TABLE, p103 MARKET DAY.
Unlike After Hours classic there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` — native
provenance, no source fixture to point at. Book spreads pair
100|101 and 102|103; every page carries a `P100 INDEX` footer and
the index lists 101-103.

Masthead (two rows, one-based columns, same slots as After Hours
classic): row 1 selector `P1xx` (1-4), service `DAYBREAK` (6-13),
page (18-20), title (22-32); row 2 status (1-9) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/daybreak.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
