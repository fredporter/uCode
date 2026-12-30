# Mine — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-31, following [../classic-edition.md](../classic-edition.md):
p530 INDEX, p531 SHAFT, p532 SEAMS, p533 SAFETY.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 530 continues the 500s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Quarry took p520,
so Mine takes p530 and the next base is p540. Book
spreads pair 530|531 and 532|533; every page carries a
`P530 INDEX` footer and the index lists 531-533.

Masthead (two rows, one-based columns): row 1 selector `P53x`
(1-4), service `MINE` (6-9), page (18-20), title
(22-27); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/mine.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
