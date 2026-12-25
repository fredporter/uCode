# Stargazer — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-25, following [../classic-edition.md](../classic-edition.md):
p500 INDEX, p501 TELESCOPE, p502 STAR MAP, p503 METEORS.
Like Daybreak, Night Mail, Harbour Lights and Orchard there is no
wide original, so each manifest entry's `fixture_sha256` equals its
own `sha256` — native provenance, no source fixture to point at.
Book spreads pair 500|501 and 502|503; every page carries a
`P500 INDEX` footer and the index lists 501-503.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P5xx` (1-4), service `STARGAZER` (6-14), page
(18-20), title (22-30); row 2 status (1-7) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/stargazer.test.ts`:
geometry, layers, bounds, manifest hashes/sizes, masthead and
index links.
