# Kitchen — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-25, following [../classic-edition.md](../classic-edition.md):
p800 INDEX, p801 STOVE, p802 PANTRY, p803 PRESERVES.
Like Daybreak, Night Mail, Harbour Lights, Orchard, Stargazer
and Workshop there is no wide original, so each manifest
entry's `fixture_sha256` equals its own `sha256` — native
provenance, no source fixture to point at. Page base 800 is
the next free hundred: 700 belongs to After Hours. Book
spreads pair 800|801 and 802|803; every page carries a
`P800 INDEX` footer and the index lists 801-803.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P8xx` (1-4), service `KITCHEN` (6-12), page
(18-20), title (22-30); row 2 status (1-7) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/kitchen.test.ts`:
geometry, layers, bounds, manifest hashes/sizes, masthead and
index links.
