# Estuary — a native classic page set

Four pages authored natively at 40x25 (`classic` profile) on
2026-12-29, following [../classic-edition.md](../classic-edition.md):
p310 INDEX, p311 MUDFLAT, p312 CHANNEL, p313 EGRET.
Like the other native sets there is no wide original, so each
manifest entry's `fixture_sha256` equals its own `sha256` —
native provenance, no source fixture to point at.

Page base 310 opens the 300s decade bases under Fred's
2026-12-28 allocation decision
([../allocation.md](../allocation.md)): p300 is Harbour Lights,
Estuary takes p310, and the next base is p320. The 100s and
200s decade bases are complete. Book spreads pair 310|311 and
312|313; every page carries a `P310 INDEX` footer and the
index lists 311-313.

Masthead (two rows, one-based columns, same slots as Tundra
with the longer service name): row 1 selector `P31x` (1-4),
service `ESTUARY` (6-12), page (18-20), title (22-28);
row 2 status (1-25) and clock right-aligned (29-40).

Pinned by `packages/gridcore/test/estuary.test.ts`: geometry,
layers, bounds, manifest hashes/sizes, masthead and index links.
