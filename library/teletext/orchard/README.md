# Orchard — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-25, following [../classic-edition.md](../classic-edition.md):
p400 INDEX, p401 BLOSSOM, p402 BEEHIVE, p403 HARVEST.
Like Daybreak, Night Mail and Harbour Lights there is no wide
original, so each manifest entry's `fixture_sha256` equals its own
`sha256` — native provenance, no source fixture to point at. Book
spreads pair 400|401 and 402|403; every page carries a `P400 INDEX`
footer and the index lists 401-403.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P4xx` (1-4), service `ORCHARD` (6-12), page
(18-20), title (22-28); row 2 status (1-9) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/orchard.test.ts`:
geometry, layers, bounds, manifest hashes/sizes, masthead and
index links.
