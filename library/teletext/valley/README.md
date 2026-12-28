# Valley — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p210 INDEX, p211 STREAM, p212 MEADOW, p213 VILLAGE.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 210 opens the decade bases in the 200s under
Fred's 2026-12-28 allocation decision
([../allocation.md](../allocation.md)): the 100s decades
completed at Island p190, p200 is Night Mail, then Valley
p210; the next base is p220. Book spreads pair 210|211 and
212|213; every page carries a `P210 INDEX` footer and the
index lists 211-213.

Masthead (two rows, one-based columns, same slots as Island):
row 1 selector `P21x` (1-4), service `VALLEY` (6-11), page
(18-20), title (22-27); row 2 status (1-12) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/valley.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
