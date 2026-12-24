# Night Mail — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-25, following [../classic-edition.md](../classic-edition.md):
p200 INDEX, p201 SIGNAL BOX, p202 NIGHT MAIL, p203 LAST TRAIN.
Like Daybreak there is no wide original, so each manifest entry's
`fixture_sha256` equals its own `sha256` — native provenance, no
source fixture to point at. Book spreads pair 200|201 and 202|203;
every page carries a `P200 INDEX` footer and the index lists
201-203.

Masthead (two rows, one-based columns, same slots as Daybreak):
row 1 selector `P2xx` (1-4), service `NIGHTMAIL` (6-14), page
(18-20), title (22-32); row 2 status (1-9) and clock
right-aligned (29-40).

Pinned by `packages/gridcore/test/night-mail.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
