/**
 * GridCore / uCode 1 release freeze registry (Macro D CP4).
 *
 * This module is the machine-readable form of the freeze: every persisted
 * format, geometry pin and work budget that later work (Software Library,
 * proof capsules, SKIN/LENS, and the separately rescaffolded second
 * generation) may depend on, each with its live-test witness. It deliberately
 * *references* the owning constants instead of restating them, so the
 * registry cannot drift from the code it certifies — `release-freeze.test.ts`
 * asserts that agreement.
 *
 * Freezing rules:
 * - A frozen format string / version never changes meaning in place. A
 *   breaking change mints a new format + version and an explicit adoption or
 *   migration function beside the old reader.
 * - `migration` names the exact function a host calls to bring a legacy
 *   document forward; `null` means the format is current-only and legacy
 *   documents are refused by name.
 * - `support` is `supported` only where a loader rejects corrupted,
 *   unsupported-version, partial and oversized input before allocation
 *   (the persistence matrix) and a lossless round trip is tested.
 */

import { MAX_PROJECT_CELLS } from './surface/project'
import { MAX_LAYER_PROJECT_CELLS } from './layers/LayerComposer'
import { MAX_PIXEL_ANIMATION_PIXELS } from './pixel/pixel-animation'
import { MAX_SYMBOL_MAP_GLYPHS } from './pixel/symbol-map'
import {
  WORLD_STACK_FORMAT,
  WORLD_STACK_VERSION,
  MAX_WORLD_STACK_GRIDS,
} from './world/world-stack'
import { LAYER_MAP_FORMAT } from './seeds/layer-map'
import { LAYER_GRID } from './layers/layer-grid'
import { UVOX_V2_FORMAT, UVOX_V2_SPEC_VERSION } from './uvox/v2/types'
import { ELEVATION_RASTER_FORMAT } from './world/elevation'
import { SPRITE_BANK_VERSION } from './coordinates/bob'
import { TELETEXT_PROFILES } from './teletext/page'
import { PERFORMANCE_BUDGETS } from './interaction/performance'

export type FreezeSupport = 'supported' | 'read-migration-only' | 'unsupported'

export interface FrozenFormat {
  /** Stable format discriminator written into documents. */
  format: string
  /** Numeric version where the format carries one; otherwise null. */
  version: number | null
  /** Owning loader (or validator, for uvox/2). */
  loader: string
  /** Exact migration/adoption entry point for legacy docs, or null. */
  migration: string | null
  /** Cell/pixel/entry cap enforced before allocation, where one exists. */
  cap: number | null
  support: FreezeSupport
  /** Test file that witnesses this row (repo-relative). */
  witness: string
}

/** The 1.0.0 freeze revision. Bump only with a new registry revision. */
export const GRIDCORE_FREEZE_REVISION = 'gridcore-1.0.0-freeze.1' as const

/**
 * Every persisted format later work may depend on. Order is documentation
 * order, not load order. `support: 'read-migration-only'` rows are legacy
 * formats accepted solely through their named adoption function.
 */
export const FROZEN_FORMATS: readonly FrozenFormat[] = [
  {
    format: 'ucode-project-v1', version: 1, loader: 'deserializeProject',
    migration: null, cap: MAX_PROJECT_CELLS, support: 'supported',
    witness: 'packages/gridcore/test/persistence-matrix.test.ts',
  },
  {
    format: 'ucode-layer-project-v2', version: 2, loader: 'deserializeLayerProject',
    migration: 'deserializeLayerProject (accepts v1)', cap: MAX_LAYER_PROJECT_CELLS,
    support: 'supported', witness: 'packages/gridcore/test/persistence-matrix.test.ts',
  },
  {
    format: 'ucode-character-catalogue-v1', version: 1, loader: 'deserializeCharacterCatalogue',
    migration: null, cap: null, support: 'supported',
    witness: 'packages/gridcore/test/persistence-matrix.test.ts',
  },
  {
    format: 'ucode-pixel-animation-v1', version: 1, loader: 'PixelAnimation.deserialize',
    migration: null, cap: MAX_PIXEL_ANIMATION_PIXELS, support: 'supported',
    witness: 'packages/gridcore/test/persistence-matrix.test.ts',
  },
  {
    format: 'ucode-symbol-map-v1', version: null, loader: 'deserializeSymbolMap',
    migration: null, cap: MAX_SYMBOL_MAP_GLYPHS, support: 'supported',
    witness: 'packages/gridcore/test/persistence-matrix.test.ts',
  },
  {
    format: WORLD_STACK_FORMAT, version: WORLD_STACK_VERSION, loader: 'deserializeWorldStack',
    migration: 'adoptWorldStackV1 / adoptWorldStackV2 / adoptWorldStackV3',
    cap: MAX_WORLD_STACK_GRIDS, support: 'supported',
    witness: 'packages/gridcore/test/persistence-matrix.test.ts',
  },
  {
    format: LAYER_MAP_FORMAT, version: null, loader: 'isLayerMap (validator)',
    migration: 'adoptLayerMapV1 / adoptLayerMapV2', cap: null, support: 'supported',
    witness: 'packages/gridcore/test/compatibility-fixtures.test.ts',
  },
  {
    format: UVOX_V2_FORMAT, version: UVOX_V2_SPEC_VERSION, loader: 'validateUvoxV2 / importUvoxV2',
    migration: 'migrateUvoxV1ToV2 (from uvox/1.0)', cap: MAX_PROJECT_CELLS,
    support: 'supported', witness: 'packages/gridcore/test/persistence-matrix.test.ts',
  },
  {
    format: ELEVATION_RASTER_FORMAT, version: null, loader: 'isElevationRaster (validator)',
    migration: null, cap: null, support: 'supported',
    witness: 'packages/gridcore/test/elevation.test.ts',
  },
  {
    format: `sprite-bank v${SPRITE_BANK_VERSION}`, version: SPRITE_BANK_VERSION,
    loader: 'BobBlitter.defineBank', migration: null, cap: null, support: 'supported',
    witness: 'packages/gridcore/test/compatibility-fixtures.test.ts',
  },
  {
    format: 'ucode-layer-project-v1', version: 1, loader: 'deserializeLayerProject',
    migration: 'deserializeLayerProject (upgrades to v2 on serialize)', cap: MAX_LAYER_PROJECT_CELLS,
    support: 'read-migration-only', witness: 'packages/gridcore/test/persistence-matrix.test.ts',
  },
  {
    format: 'ucode-layer-map-v1', version: null, loader: 'adoptLayerMapV1 (adoption only)',
    migration: 'adoptLayerMapV1', cap: null, support: 'read-migration-only',
    witness: 'packages/gridcore/test/compatibility-fixtures.test.ts',
  },
  {
    format: 'ucode-world-stack-v1..v3', version: null, loader: 'adoptWorldStackV* (adoption only)',
    migration: 'adoptWorldStackV1 / adoptWorldStackV2 / adoptWorldStackV3', cap: MAX_WORLD_STACK_GRIDS,
    support: 'read-migration-only', witness: 'packages/gridcore/test/persistence-matrix.test.ts',
  },
  {
    format: 'uvox/1.0', version: null, loader: 'migrateUvoxV1ToV2 (migration only)',
    migration: 'migrateUvoxV1ToV2', cap: MAX_PROJECT_CELLS, support: 'read-migration-only',
    witness: 'packages/gridcore/test/persistence-matrix.test.ts',
  },
] as const


/** Geometry pins frozen with the formats (values referenced, never restated). */
export const FROZEN_GEOMETRY = {
  /** Pinned layer lattice (80 x 96 sub-cells); see layers/layer-grid.ts. */
  layerGrid: LAYER_GRID,
  /** Sanctioned teletext page profiles (reading default, classic MODE 7). */
  teletextProfiles: TELETEXT_PROFILES,
} as const

/**
 * Severity scale for the certified defect sweep. Severity 1 = data loss,
 * crash or format incompatibility; severity 2 = a visible control or loader
 * misbehaving on legal input; severity 3 = cosmetic / documentation drift.
 * The Macro D exit gate is: zero open severity-1/2 GridCore defects. The
 * sweep itself is recorded in docs/GRIDCORE_RELEASE_FREEZE.md.
 */
export const DEFECT_SEVERITY = {
  sev1: 'data loss, crash, or persisted-format incompatibility',
  sev2: 'visible control or loader misbehaving on legal input',
  sev3: 'cosmetic defect or documentation drift',
} as const

/** Performance budgets frozen alongside the formats (live reference). */
export const FROZEN_PERFORMANCE_BUDGETS = PERFORMANCE_BUDGETS
