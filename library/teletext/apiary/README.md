# Apiary — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-30, following [../classic-edition.md](../classic-edition.md):
p480 INDEX, p481 HIVES, p482 BEES, p483 HONEY.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 480 continues the 400s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Lighthouse holds
p470, so Apiary takes p480 and the next base is p490. Book
spreads pair 480|481 and 482|483; every page carries a
`P480 INDEX` footer and the index lists 481-483.

Masthead (two rows, one-based columns): row 1 selector `P48x`
(1-4), service `APIARY` (6-11), page (18-20), title
(22-28); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/apiary.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
