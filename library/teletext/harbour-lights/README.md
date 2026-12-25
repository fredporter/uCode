# Harbour Lights — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-25, following [../classic-edition.md](../classic-edition.md):
p300 INDEX, p301 LIGHTHOUSE, p302 FERRY, p303 LOW TIDE.
Like Daybreak and Night Mail there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` — native
provenance, no source fixture to point at. Book spreads pair
300|301 and 302|303; every page carries a `P300 INDEX` footer and
the index lists 301-303.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P3xx` (1-4), service `HARBOUR` (6-12), page
(18-20), title (22-32); row 2 status (1-9) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/harbour-lights.test.ts`:
geometry, layers, bounds, manifest hashes/sizes, masthead and
index links.
