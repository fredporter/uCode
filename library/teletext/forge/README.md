# Forge — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-31, following [../classic-edition.md](../classic-edition.md):
p540 INDEX, p541 FIRE, p542 ANVIL, p543 TEMPER.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 540 continues the 500s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): Mine took p530,
so Forge takes p540 and the next base is p550. Book
spreads pair 540|541 and 542|543; every page carries a
`P540 INDEX` footer and the index lists 541-543.

Masthead (two rows, one-based columns): row 1 selector `P54x`
(1-4), service `FORGE` (6-10), page (18-20), title
(22-27); row 2 status (1-27) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/forge.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
