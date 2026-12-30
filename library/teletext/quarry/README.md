# Quarry — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-31, following [../classic-edition.md](../classic-edition.md):
p520 INDEX, p521 STONE, p522 BENCHES, p523 HAULAGE.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 520 continues the 500s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Canal took p510,
so Quarry takes p520 and the next base is p530. Book
spreads pair 520|521 and 522|523; every page carries a
`P520 INDEX` footer and the index lists 521-523.

Masthead (two rows, one-based columns): row 1 selector `P52x`
(1-4), service `QUARRY` (6-11), page (18-20), title
(22-28); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/quarry.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
