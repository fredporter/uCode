# Garden — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-25, following [../classic-edition.md](../classic-edition.md):
p910 INDEX, p911 SEED BEDS, p912 WATERING, p913 COMPOST.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 910 opens the decade bases: every hundred from 100
(Daybreak) to 900 (Library) is allocated, and teletext page
numbers stay three digits, so further sets take decade bases
inside a hundred (910, 920, …) clear of the hundred's own
pages. Book spreads pair 910|911 and 912|913; every page
carries a `P910 INDEX` footer and the index lists 911-913.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P91x` (1-4), service `GARDEN` (6-11), page
(18-20), title (22-33); row 2 status (1-7) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/garden.test.ts`:
geometry, layers, bounds, manifest hashes/sizes, masthead and
index links.
