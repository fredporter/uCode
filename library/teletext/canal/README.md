# Canal — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-31, following [../classic-edition.md](../classic-edition.md):
p510 INDEX, p511 LOCKS, p512 BOATS, p513 TOWPATH.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 510 opens the 500s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p500 is Stargazer,
so Canal takes p510 and the next base is p520. Book
spreads pair 510|511 and 512|513; every page carries a
`P510 INDEX` footer and the index lists 511-513.

Masthead (two rows, one-based columns): row 1 selector `P51x`
(1-4), service `CANAL` (6-10), page (18-20), title
(22-28); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/canal.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
