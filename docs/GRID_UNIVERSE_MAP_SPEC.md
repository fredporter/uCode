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

    PlaceRef := ANCHOR ':' SPACE ':' 'L' LEVEL [ '-' UID ]
    ANCHOR   := 'EARTH' | 'GAME' | ...            (extensible, uppercase)
    SPACE    := 'SUR' | 'VRT'                     (surface / virtual)
    LEVEL    := 100 | 200 | ... | 800             (scale; 2×2 fractal step)
    UID      := [0-3]{0,20}                       (prefix code; empty = the root)

**The UID carries the depth, and one character is one fractal step.** Each character is a
quadrant — `0` north-west, `1` north-east, `2` south-west, `3` south-east, bits ordered
`y * 2 + x` — so appending a character descends one level, dropping the last climbs to the
parent, and a level step (+100), a character and a 2 × 2 quadrant are the *same unit*.

That is why the alphabet is four characters and not sixteen or thirty-six. A wider alphabet is
denser, but one glyph would span more than one step, so a single 2 × 2 step could not be written
and the level ladder and the UID ladder would disagree about what one step is.

**An empty UID is the root**: the whole of the level's extent, which is how a body's surface is
named before any subdivision — `EARTH:SUR:L200`.

At L200 (a planet's surface, 360° across), each character halves the cell:

| UID length | Per-axis divisions | Cell span |
| --- | --- | --- |
| 0 (root) | 1 | 360° |
| 1 | 2 | 180° |
| 3 | 8 | 45° |
| 5 | 32 | 11.25° (~1,250 km) |
| 6 | 64 | 5.6° (~625 km) |
| 8 | 256 | 1.41° (~156 km) |
| 10 | 1,024 | 0.35° (~39 km) |
| 20 | 1,048,576 | 0.00034° (~38 m) |

There is no fixed field width, so there is no headroom wall: precision is expressed by stopping
early, and detail beyond a level's reach comes from a deeper level rather than a longer UID.
Legacy strings such as `L200-5533` are **not** UIDs — `5` is not a quadrant — and are adopted in
P3 rather than reinterpreted.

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

**Implemented** as `world/sky.ts` (`uCode`): `skyAt({ place, time, extent?, planets? })` returns
the observer's latitude, longitude and canvas cell, the sun's declination, hour angle, altitude,
azimuth and whether it is day, and the moon's age, illuminated fraction and phase. `time` is a
parameter — the module never reads a clock — so a report is reproducible from its inputs.

The sun is a mean-solar-time model (no equation of time), good to a fraction of a degree; the moon
is measured from a real new-moon epoch. **Planets report a period derived from their semi-major
axis, and no position**, because a position needs orbital elements the dataset does not carry.
That is recorded in the report itself (`position: 'requires orbital elements the dataset does not
carry'`) rather than papered over with an invented longitude — and it is a concrete entry for the
dataset work in P5.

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
- **P3 — adoption receipt: done.** `seeds/gridcore/layers/archive/address-adoption-<stamp>/manifest.json`
  records each live address re-rooted to the reference that contains it, derived from the seed
  bounds and containment-checked:

  | Legacy | Reference | Why |
  | --- | --- | --- |
  | `L200-5533` (world) | `EARTH:SUR:L200` | covers the whole surface, so it is the anchor's root |
  | `L200-0A33` (Australia) | `EARTH:SUR:L300-3` | the south-east L300 quadrant contains it; coarsest level wins |
  | `L200-0033` (Moon) | `MOON:SUR:L200` | a body is an **anchor**, not a level — the March note's `BODY:{planet}` |

  The receipt states the loss rather than hiding it: a legacy base-36 column and row were a tile
  index in the retired doubling scheme, so re-rooting preserves identity but not position. It
  also records that the world tile's bounds stop at lat −60..85, so the poles are outside the
  tile even though the anchor reaches them.

- **P3 — code refit: next, and it must land in one piece.** `world-stack.ts` still speaks base-36
  pairs, so its `childWorldAddresses` emits strings the decoder rejects. The refit is:

  1. `WorldAddress` becomes `{ anchor, level, uid }`; `formatWorldAddress` emits
     `ANCHOR:L{level}[-uid]`; `parseWorldAddress` validates anchor, level multiple of 100, and
     `isUid`. Uniqueness is then per address string, which already carries the anchor.
  2. `childWorldAddresses` appends one quadrant digit and raises the level by 100 — four children,
     one step; `parentWorldAddress` drops a digit and lowers the level. The two move together
     because a level step, a character and a 2 × 2 quadrant are the same unit.
  3. The document becomes `ucode-world-stack-v4`, with `adoptWorldStackV3` re-rooting a stack
     that has one grid and refusing — by name — one that has several, since re-rooting many
     grids to the same reference would collide.
  4. uCore: the three constants become `EARTH:L200`, `EARTH:L300-3`, `MOON:L200`; the Australia
     locator replaces its `column`/`row` scaling with the UID suffix fraction; the layer row
     shows the anchor instead of splitting on `-`, which no longer exists.
  5. Playwright specs name the old addresses (`browses numbered map levels…`), so they move in
     the same commit or they will be testing strings the app no longer produces.
- **P4 — observer universe: done.** `world/sky.ts` resolves sun, moon and day/night from a place and
  a supplied time; planet *positions* wait on orbital elements (see §5).
- **P5 — code half done, data half blocked on sourcing.** `world/elevation.ts` defines
  `ucore-elevation-raster/1` (bounds, resolution, an 8-bit vertical range, provenance with source
  and licence), samples by cell centre with antimeridian wrapping, and writes `z` onto a layer map
  through `withElevation` — feeding the `relief.ts` hillshade that already exists. Ten tests cover
  quantisation, validation, wrap, and that an unsurveyed cell gains no height.

  What it does not ship is a raster. Elevation has to come from a real source (ETOPO 2022, GEBCO)
  with its licence and digest recorded, and inventing heights to fill a fixture would produce a map
  that looks surveyed and is not. Quantisation at 8 bits is ~78 m per step: enough for relief,
  useless for surveying, and the manifest is required to say so. Orbital elements for planet
  positions belong in the same gathering pass.

