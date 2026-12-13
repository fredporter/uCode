# uvox/2 — Universal Voxel Exchange Format v2 (Frozen)

**Status:** Frozen (Sprint 4, 2026-12-12) — spec version 1  
**Format:** `uvox/2` (`format` field), `specVersion: 1`  
**Implementation:** `packages/gridcore/src/uvox/v2/` (`types`, `exporter`,
`validate`, `importer`, `migrate`)  
**Authority:** locked `UCODE_ARCHITECTURE.md` "Interchange rule"; delivery
plan `UCODE_DELIVERY_SPRINTS_2026.md` Sprint 4.

`uvox/2` is the lattice-first handoff from uCode 1 to uCode 2. Every render
and interchange model derives from the lattice: a manifest states its
lattice, and anything disagreeing with GridCore's lattice is invalid.
Version 2 froze only after the mixed square/reading fixtures passed
(`packages/gridcore/test/uvox-v2.test.ts`, Sprint 4 S4-5).

## 1. Lattice block

| Field | Value (derived, never restated) |
|---|---|
| `dotPx` | 4 (`DOT_PX`) |
| `registers.square` | `{ dotsW: 2, dotsH: 2 }` |
| `registers.reading` | `{ dotsW: 3, dotsH: 5 }` (cell layer spelling: `tall`) |
| `superCell` | `{ dotsW: 6, dotsH: 10, pxW: 24, pxH: 40 }` |
| `layerGrid` | `{ subCols: 80, subRows: 96, dotsCols: 120, dotsRows: 160 }` |

Sources: `coordinates/dot.ts`, `layers/layer-grid.ts`. Free rectangles
(sprites, BOBs, interaction regions) are in **dots**; frames store dot
indices row-major.

## 2. Manifest shape

Top level: `format`, `specVersion`, `exportId`, `createdAt`, `sourceVersion`,
`lattice`, `geography`, `provenance`, `sourceMaps`, `layerMaps` (flattened
view), `gridLayers`, `sprites`, `bobs`, `bobPlacements`, `teletextPages`,
`interactionRegions`, `behaviorRefs`, `stateRefs`, `assets`, optional
`elevation` metadata.

- **Geography:** projection, bounds, pinned `layerGrid` 80×96, world level
  step 100, first surface level 200, optional `placeRef`
  (`ANCHOR:SPACE:L{level}-{uid}`).
- **Provenance:** `exportedBy`, optional commit/version, `sourceChecksums`
  (exporter computes SHA-256 over the body when omitted), `migratedFrom`
  only on migrated manifests. Determinism rule: identical input yields
  identical fields apart from `exportId`/`createdAt` (both pinnable).

## 3. Layers

- **`sourceMaps[]`** keeps each layer-map document whole (id, geography,
  layers). Layer identity is `(sourceMapId, layer.id)` — two maps may both
  carry a `terrain` layer. Each layer states its `register`
  (`square`/`reading`). Cells: `col`, `row`, sextant `pattern` 0–63,
  optional `char`/`fg`/`bg`/`z` (elevations; absent = unsurveyed) and
  optional `behaviorRef`.
- **`gridLayers[]`** carries layer-composer buffers densely-to-sparsely:
  non-blank cells only, each with register, zIndex, visibility, opacity,
  blend, lock, and full cell attributes incl. sextant `mosaic` patterns.

## 4. Sprites, BOBs, placements

Sprites and BOB definitions use free lattice rectangles (`widthDots`/
`heightDots`) with per-frame dot data. `bobPlacements[]` carries live
position (dots), velocity, frame index, visibility and collision box;
placements must reference a defined BOB.

**Sprint 6a additive fields (specVersion stays 1):** `bobs[].bankId`
(string|number, absent = unbanked) names the versioned sprite bank a BOB
belongs to; `bobPlacements[].zIndex` (integer, absent = 0) is the blit
order — lower paints first, ties keep placement order. Both are optional
and ignored by pre-6a readers (unknown fields are ignored, §8); manifests
without them are unchanged.

## 5. Interaction regions

Semantic regions (`interaction/regions.ts`): free-rectangle `bounds` in dots,
a `GridAction`, label, role and focus metadata. Wire action
shape is exactly the runtime `GridAction` union (`interaction/actions.ts`).

## 6. Behavior and state references

Behavior is **referenced, never embedded**: `behaviorRefs[]` name declarative
contracts by `ref`/`type` with optional `params`; `appliesTo` targets name
an owner (`sourceMap`/`gridLayer`/`sprite`/`bob`/`layer`) and a cell where
applicable. Cell-level `behaviorRef` fields must resolve. `stateRefs[]`
carry stable semantic state (kind, label, JSON value) for future consumers;
Sprint 10's semantic export grows from this shape.

## 7. Assets and elevation

`assets[]` are character-catalogue references (id, kind, registers,
provenance, license, rendering). Elevation travels as metadata
(format/bounds/resolution/vertical/provenance/sample count); surveyed
samples live in layer-cell `z` values.

## 8. Validation (the freeze gate)

`validateUvoxV2` never throws and reports `{ path, message }` problems:
format/spec, lattice agreement, geography pins, provenance, in-grid and
in-range cells (incl. duplicate detection and pattern/elevation ranges),
unique ids at every level, BOB frame lengths and budgets
(`MAX_PROJECT_CELLS`, pixel-animation cap), placement resolution, region
shape, and behavior/state/asset reference resolution. `importUvoxV2`
refuses invalid manifests with the same problems. Unknown extra fields are
ignored for forward-compatible readers.

## 9. Migration from `uvox/1.0`

`uvox/1.0` remains readable (compatibility format, not a lossless handoff).
`migrateUvoxV1ToV2` is explicit and deterministic: cells keep
layer-derived ids (`layer-<n>`), char, fg/bg, and their sextant pattern via
the shared `charToPattern` table; the v1 `gridId` becomes the source-map
identity; provenance records `migratedFrom: 'uvox/1.0'`. Migrated manifests
validate with the same gate as native exports.

## 10. Non-goals

No executable behavior, no uCode 2 import semantics (Sprint 11), no
Minecraft translation (Sprint 11 consumes frozen `uvox/2`), no raster
payloads beyond cell `z`.
