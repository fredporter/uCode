# Grid, Universe Map and Address Spec

**Status:** Active — supersedes parts of `GRID_WORLD_STACK_SPEC.md`, the March 2026 spatial
vocabulary note and the world-map row of `GRIDCORE_1_0.md`.
**Date:** 2026-12-02
**Owner:** uCode (GridCore owns place truth). uCore validates references; uCodePlus owns Z
and scale for its own rendering.

This spec settles four questions that three earlier documents answered differently: what a
level means, what the trailing address groups mean, how big a grid is, and where vertical
space lives.

## 1. The locks

1. **`level` means scale, in uCode only.** 100-unit steps, `L100`–`L800`. A level states
   which scale you are speaking at, never where you are.
2. **The 2×2 fractal is the universal subdivision contract.** One parent divides into four
   children at the next level. Nothing else subdivides space.
3. **`Z` and `scale` belong to uCodePlus.** A uCode address carries no vertical suffix. The
   `L300-AJ11-Z1` form from the March note is retired as a uCode address.
4. **The UID is a prefix code.** Its length is its precision. Shorter means less detail is
   known, and **the shortest honest UID is the default**. Never pad a UID to look precise.
5. **`80 × 96` sub-cells is the singular GRID** — 120 × 160 dots, 40 × 32 page cells. Every
   level, every anchor, every surface. There is no second grid size.
6. **Anchors separate work from play.** `EARTH` and `GAME` share the geometry, never the
   data.
7. **Deep space is computed from the observer**, not stored. There are no BODY, SKY or
   GALAXY levels.

## 2. The grid

| Property | Value | Why |
| --- | --- | --- |
| Sub-cells | **80 × 96** | 40 × 32 page cells at a 2 × 3 mosaic |
| Dots | **120 × 160** | 3 × 5 dots per tall cell |
| Square-cell pitch (2 dots) | 60 × 80 cells | 160 / 2 = 80 ✓ (125 / 2 = 62.5 ✗) |
| Super-cell pitch (6 × 10 dots) | 20 × 16 super cells | 160 / 10 = 16 ✓ (125 / 10 = 12.5 ✗) |
| Cell halvings (2×2 fractal) | 4 shared | 80 → 40 → 20 → 10 → 5; 96 → 3 gives 5 |
| Dot halvings | 3 shared | 120 → 15 gives 3; 160 → 5 gives 5 |

`80 × 75` is retired. Its dot height of 125 is divisible by neither the 2-dot square pitch nor
the 10-dot super-cell pitch, so the canvas could not be tiled by either register — the
lattice standard's own harmony rule failed on our grid. It also offered **zero** clean cell
halvings.

`80 × 72` was rejected on data, not taste: world-map's southernmost occupied row is 72, so a
72-row grid would delete a cell. `80 × 74` fails harder — 74 is not divisible by 3, so the
2 × 3 mosaic cannot tile it, and it survives one halving.

**The HUD region.** Of the 32 page rows, traditional content takes the top 24 or 25, leaving
**7–8 rows below content for a HUD or legend**. The grid is therefore a canvas, not a page: a
teletext page is a window into it, and `LAYER_GRID` is a declared constant rather than a
derivation from a page size.

**Bodies are tile sets.** One grid cannot hold a whole globe without distortion: a 120 × 160
portrait canvas over a 360° × 145° extent stretches cells about 3.3× horizontally, against
2.6× for the retired 80 × 75 grid. A body is therefore tiled, and a tile's bounds are chosen
so the degrees-per-cell anisotropy stays under a stated threshold (proposal: 1.5×). Tiling
also drops the world seed's habit of omitting the poles.

## 3. The address and the UID

    PlaceRef := ANCHOR ':' SPACE ':' 'L' LEVEL '-' UID
    ANCHOR   := 'EARTH' | 'GAME' | ...            (extensible, uppercase)
    SPACE    := 'SUR' | 'VRT'                     (surface / virtual)
    LEVEL    := 100 | 200 | ... | 800             (scale; 2×2 fractal step)
    UID      := [0-9A-F]{1,10}                    (prefix code; shorter = coarser)

The alphabet is sixteen characters, not thirty-six. Whole-step truncation needs exactly four
bits per character (two per axis), and a base-36 digit carries 5.17 bits — enough to cut the
fractal path mid-step, so truncation would stop meaning "the enclosing area". `G`–`Z` are
therefore not valid UID characters; a legacy address that contains them is adopted in P3 rather
than reinterpreted.

**One base-36 character carries 4 bits = 2 bits per axis = two fractal steps.** So each
character divides each axis by 4, and a UID's length is exactly its precision. At L200
(planet scale, 360° across):

| UID length | Per-axis divisions | Cell span |
| --- | --- | --- |
| 1 | 4 | ≈ 90° |
| 3 | 64 | ≈ 5.6° (~625 km) |
| 5 | 1,024 | ≈ 0.35° (~39 km) |
| 6 | 4,096 | ≈ 0.088° (~9.8 km) |
| 8 | 65,536 | ≈ 0.0055° (~610 m) |
| 10 | 1,048,576 | ≈ 0.00034° (~38 m) |

Truncating a UID yields its ancestor. There is no fixed field width, so there is no headroom
wall: precision is expressed by stopping early, and `L200-5533` is a legitimate four-character
UID that simply claims eight fractal steps of detail.

**Decoding returns, in this order:** anchor and space → level extent → de-interleaved
`(x, y)` → `col`/`row` in the 80 × 96 grid → `dotX`/`dotY` in the 120 × 160 dot grid →
lon/lat. It is a pure function: no clock, no network, no registry lookup.

**A level's extent belongs to its tile, not to the level.** Only L200 — a body's surface — has
an extent the level alone determines. At L300 and deeper the extent is one quadrant of the
parent, and the UID's first step chooses which, so deriving it as `360 / 2ⁿ` silently files
every deep address in the north-east quadrant and excludes, for one, Australia (lon 110–155).
`levelExtent` therefore answers for L200 only and requires the tile's bounds at any depth.

**Two invariants that keep it honest:**

- **Length is precision, and precision is not accuracy.** A ten-character UID resolves to ~38 m
  inside a 4.5° world cell; the terrain there is still one cell of data. A readout must never
  imply the second from the first.
- **Redundant forms normalise to the coarsest level.** A long UID at L200 and a short UID at
  L400 can denote the same area; on write, the **coarsest level that still contains the area**
  wins, so one place has one canonical spelling.

**Existing addresses are string-compatible but not meaning-compatible.** `L200-5533` still
parses, because its characters are all valid base-36 digits — but it used to mean "Grid column
185, row 111" (a tile index) and now means "four characters of fractal path" (an area). That
is a semantic change and needs an adoption with a receipt, not a quiet reuse.

## 4. Anchors, work and play

Coordinates are anchor-independent; anchors are distinct address spaces that share geometry.

- `EARTH:SUR:…` — the physical world. Canon data (Layer 0), with `~/Shared` and `~/Vault`
  overlays above it.
- `GAME:VRT:…` — the play world. Authored, never canon.
- The same UID under two anchors is the **same shape at the same place** in two worlds, which
  is what makes an overlay meaningful: work and play are drawn on one lattice, selected by
  anchor, not kept in two coordinate systems.

## 5. The universe

There is no stored galactic map and no BODY, SKY or GALAXY level. Deep space is a **view
computed from the observer**: given an observer PlaceRef and host time, the resolver returns
what is above the observer, using parameters the canon already holds
(`global-knowledge/datasets/world_parameters.json`: `earth_metrics`, `planetary_order`,
`celestial_parameters`). The host supplies clock and location; this spec adds no second clock
and no daemon.

## 6. What this supersedes

| Document | Claim it made | Now |
| --- | --- | --- |
| `GRID_WORLD_STACK_SPEC.md` | `AA`/`33` are the Grid column/row of a stack entry | trailing groups are a **UID path**; a Grid is the 80 × 96 view of a level extent |
| that same doc | a Grid maxes at 40 × 25 Cells | 80 × 96 sub-cells, declared, not derived from a page |
| March 2026 spatial vocabulary note | `L300-AJ11-Z1`, EARTH 300–305 / GAME 420+ / BODY 610+ / SKY 700+ / GALAXY 800+ | **no Z** in uCode; domains are **anchors**, not level ranges; deep space is computed |
| `GRIDCORE_1_0.md` | world maps use the square register at 40 × 25 cells / 80 × 50 dots | **80 × 96 sub-cells / 120 × 160 dots**; one grid for every surface |
| `GRID_WORLD_STACK_SPEC.md` (vocabulary) | Channel ≠ zoom level — correct and kept | channels (`terrain`…`entities`) are data planes; a *layer* is a scale level |

## 7. Outstanding work

- **P1** `world/uid.ts`: prefix encode/decode, truncation, `ancestor()`; round-trip at every
  length 1–10.
- **P2** PlaceRef parse/format with anchors; reject a vertical suffix in uCode addresses.
- **P3** Adopt the three live addresses (`L200-5533`, `L200-0A33`, `L200-0033`) with a receipt
  naming the semantic change; migrate seeds to `rows: 96`. **Blocked on one decision:** whether
  level or UID carries the depth, because `world-stack.ts` still implements the retired absolute
  scheme (`column * 2 + dx`) alongside the new prefix UID, and its output can no longer be fed to
  the decoder — `childWorldAddresses` returns strings containing `K`, which is not a UID
  character.
- **P4** Observer-relative universe resolver over `celestial_parameters`.
- **P5** Elevation raster dataset and sampler, feeding the existing optional cell `z` and the
  `layers/relief.ts` hillshade.

