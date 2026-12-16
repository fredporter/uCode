# GridCore / uCode 1 Release Freeze

**Freeze revision:** `gridcore-1.0.0-freeze.1` (Macro D CP4)
**Machine registry:** `packages/gridcore/src/release-freeze.ts`
(`GRIDCORE_FREEZE_REVISION`, `FROZEN_FORMATS`, `FROZEN_GEOMETRY`,
`FROZEN_PERFORMANCE_BUDGETS`) — witnessed by
`packages/gridcore/test/release-freeze.test.ts`, which asserts the registry
cannot drift from the owning constants.

This document is the supported/unsupported matrix Macro D publishes. A
frozen format string never changes meaning in place: a breaking change
mints a new format + version with an explicit adoption/migration function
beside the old reader.

## Persisted formats (frozen)

| Format | Version | Loader | Migration from legacy | Cap before allocation | Support |
| --- | --- | --- | --- | --- | --- |
| `ucode-project-v1` | 1 | `deserializeProject` | — (v1 only) | 1,000,000 cells | supported |
| `ucode-layer-project-v2` | 2 | `deserializeLayerProject` | accepts v1 | 1,000,000 cells/layer, aggregate cap | supported |
| `ucode-character-catalogue-v1` | 1 | `deserializeCharacterCatalogue` | — | entry validation | supported |
| `ucode-pixel-animation-v1` | 1 | `PixelAnimation.deserialize` | — | 1,000,000 px aggregate | supported |
| `ucode-symbol-map-v1` | — | `deserializeSymbolMap` | — | 4,096 glyphs | supported |
| `ucode-world-stack-v4` | 4 | `deserializeWorldStack` | `adoptWorldStackV1/V2/V3` | 1,000 grids | supported |
| `ucode-layer-map-v3` | — | `isLayerMap` | `adoptLayerMapV1/V2` | pinned 80x96 grid | supported |
| `uvox/2` | 1 (spec) | `validateUvoxV2` / `importUvoxV2` | `migrateUvoxV1ToV2` | 1,000,000 cells | supported |
| `ucore-elevation-raster/1` | — | `isElevationRaster` | — | elevation ranges | supported |
| sprite bank v1 | 1 | `BobBlitter.defineBank` | — | 128 KB RAM / 60 KB GIF | supported |

## Read-migration-only (legacy, never written)

| Format | How to read it |
| --- | --- |
| `ucode-layer-project-v1` | `deserializeLayerProject` (upgrades to v2 on serialize) |
| `ucode-layer-map-v1` / `v2` | `adoptLayerMapV1` / `adoptLayerMapV2` |
| `ucode-world-stack-v1` / `v2` / `v3` | `adoptWorldStackV1` / `V2` / `V3` (multi-grid legacy stacks refused by name) |
| `uvox/1.0` | `migrateUvoxV1ToV2` |

Every loader above rejects null, wrong format/version, partial rows/frames
and oversized headers with a named error before allocating its buffers —
the matrix in `persistence-matrix.test.ts` (Macro D CP3).

## Compatibility surface (frozen)

- BBC BASIC / MODE 7 stream handling: VDU 17 (colour) and VDU 31 (TAB) are
  implemented; all other VDU codes are consumed with their correct arity
  and never emitted as glyphs. MODE 7 control codes (alpha/graphics
  colours, flash/steady, double-height, new background, hold/release)
  interpret per authentic hardware; classic geometry is 40x25, the modern
  reading register is 74x25 and remains the default.
  Witness: `test/compatibility-fixtures.test.ts` (Macro D CP2).
- Retro assets: sextant grid seeds (`ucode-grid-seed-v1`) render
  deterministically; ASCII-art sprites/BOBs register and refuse cross-bank
  re-tagging; sprite banks carry version 1.

## Geometry and budgets (frozen)

- Layer lattice: 80 x 96 sub-cells, 120 x 160 dots
  (`layers/layer-grid.ts` — the single source; do not redefine locally).
- Teletext profiles: `reading` 74x25 (default), `wide` 80x25, `classic`
  40x25 MODE 7 compatibility view (`teletext/page.ts`).
- Deterministic work budgets (`interaction/performance.ts`, Macro D CP1):
  catalogue search 250,000; hit testing 10,000; paint stroke 1,000,000;
  layer composition 6,000,000; atlas resolution 1,000,000; animation
  timing 10,000. Each budget is charged by its production operation.

## Explicitly unsupported / deferred (honest boundaries)

- No real BBC BASIC engine runs inside GridCore: immediate/tokenised
  program execution, SDL packaging and the Depot bundle remain Python
  runtime / host concerns (Workstream 1), not certified here.
- No live-browser or PNG screenshot matrix is claimed by this repository:
  deterministic text goldens (74x25 + classic 40x25) and the
  desktop/touch size matrix in the viewport-renderer suite are the
  in-repo evidence; Macro C owns the reviewed screenshot matrix.
- VDU 13/28/29 window semantics and teletext box rendering remain
  documented deferrals. (Double-width `dw` cells and teletext CONCEAL
  shipped additively after this freeze — CP1–CP3, 2026-12-16: frozen
  formats keep their meaning; new fields are optional everywhere, and
  every pre-existing document/manifest still loads unchanged.)
- The local-demo bridge dispatcher is a labelled canned fallback, never a
  runtime claim; real dispatch is the PTY (`basic`/`QUIT` cycle) or the
  Python process bridge.
- Proprietary legacy media is user-supplied and verified; nothing is
  silently downloaded or represented as bundled.

## Defect sweep (severity gate)

Severity scale (`DEFECT_SEVERITY` in the registry): sev1 = data loss,
crash or format incompatibility; sev2 = a visible control or loader
misbehaving on legal input; sev3 = cosmetic/documentation drift.

Macro D sweep result at this freeze: **zero open sev1/sev2 GridCore
defects found in-repository.** Evidence: full GridCore suite green
(including the CP1 budget wiring, CP2 compatibility fixtures, CP3
persistence matrix and CP4 registry agreement), no skipped/todo tests in
the GridCore suite, and the module-layering guard keeping the source
graph cycle-free. Remaining known limitations above are documented
deferrals (sev3-class honesty), not defects against the frozen contracts.
