# Workshop — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-25, following [../classic-edition.md](../classic-edition.md):
p600 INDEX, p601 WORKBENCH, p602 TOOL WALL, p603 SHARPENING.
Like Daybreak, Night Mail, Harbour Lights, Orchard and Stargazer
there is no wide original, so each manifest entry's
`fixture_sha256` equals its own `sha256` — native provenance, no
source fixture to point at. Book spreads pair 600|601 and 602|603;
every page carries a `P600 INDEX` footer and the index lists
601-603.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P6xx` (1-4), service `WORKSHOP` (6-13), page
(18-20), title (22-32); row 2 status (1-6) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/workshop.test.ts`:
geometry, layers, bounds, manifest hashes/sizes, masthead and
index links.
