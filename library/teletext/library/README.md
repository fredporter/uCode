# Library — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-25, following [../classic-edition.md](../classic-edition.md):
p900 INDEX, p901 READING ROOM, p902 STACKS, p903 BINDERY.
Like Daybreak, Night Mail, Harbour Lights, Orchard, Stargazer,
Workshop and Kitchen there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at. Page base
900 is the next free hundred: 700 belongs to After Hours and
800 to Kitchen. Book spreads pair 900|901 and 902|903; every
page carries a `P900 INDEX` footer and the index lists
901-903.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P9xx` (1-4), service `LIBRARY` (6-12), page
(18-20), title (22-33); row 2 status (1-7) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/library.test.ts`:
geometry, layers, bounds, manifest hashes/sizes, masthead and
index links.
