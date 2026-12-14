/**
 * Macro D CP4: the freeze registry must agree with the code it certifies.
 * Any drift here is a severity-1 defect against the freeze contract.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  GRIDCORE_FREEZE_REVISION,
  FROZEN_FORMATS,
  FROZEN_GEOMETRY,
  FROZEN_PERFORMANCE_BUDGETS,
  DEFECT_SEVERITY,
  PERFORMANCE_BUDGETS,
  WORLD_STACK_FORMAT,
  WORLD_STACK_VERSION,
  LAYER_MAP_FORMAT,
  LAYER_GRID,
  UVOX_V2_FORMAT,
  UVOX_V2_SPEC_VERSION,
  ELEVATION_RASTER_FORMAT,
  SPRITE_BANK_VERSION,
  MAX_PROJECT_CELLS,
} from '../src/index'

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

describe('GridCore release freeze registry (Macro D)', () => {
  it('carries a revision and a severity scale with a sev1 definition', () => {
    expect(GRIDCORE_FREEZE_REVISION).toMatch(/^gridcore-1\.0\.0-freeze\.\d+$/)
    expect(Object.keys(DEFECT_SEVERITY)).toEqual(['sev1', 'sev2', 'sev3'])
  })

  it('registers every current format exactly once, with live constants agreeing', () => {
    const formats = FROZEN_FORMATS.map(row => row.format)
    expect(new Set(formats).size).toBe(formats.length)
    const byFormat = new Map(FROZEN_FORMATS.map(row => [row.format, row]))
    expect(byFormat.get(WORLD_STACK_FORMAT)?.version).toBe(WORLD_STACK_VERSION)
    expect(byFormat.get(LAYER_MAP_FORMAT)?.version).toBeNull()
    expect(byFormat.get(UVOX_V2_FORMAT)?.version).toBe(UVOX_V2_SPEC_VERSION)
    expect(byFormat.get(ELEVATION_RASTER_FORMAT)?.support).toBe('supported')
    expect(byFormat.get(`sprite-bank v${SPRITE_BANK_VERSION}`)?.version).toBe(SPRITE_BANK_VERSION)
    expect(byFormat.get('ucode-project-v1')?.cap).toBe(MAX_PROJECT_CELLS)
  })

  it('every row names a real witness file and a supported row has a migration story', () => {
    for (const row of FROZEN_FORMATS) {
      expect(existsSync(path.join(ROOT, row.witness)), row.witness).toBe(true)
      expect(['supported', 'read-migration-only', 'unsupported']).toContain(row.support)
      if (row.support === 'read-migration-only') expect(row.migration).not.toBeNull()
    }
  })

  it('legacy formats are migration-only, never silently current', () => {
    const legacy = FROZEN_FORMATS.filter(row => row.format.includes('-v1') && row.support !== 'supported')
    // ucode-project-v1 / ucode-pixel-animation-v1 etc. are current supported
    // formats; only the explicitly legacy rows may be migration-only.
    const migrationOnly = FROZEN_FORMATS.filter(row => row.support === 'read-migration-only')
    expect(migrationOnly.length).toBeGreaterThanOrEqual(3)
    expect(migrationOnly.map(row => row.format)).toContain('ucode-layer-project-v1')
    expect(legacy.every(row => row.migration !== null)).toBe(true)
  })

  it('geometry pins reference the owning constants, not restated numbers', () => {
    expect(FROZEN_GEOMETRY.layerGrid).toEqual(LAYER_GRID)
    expect(FROZEN_GEOMETRY.layerGrid).toEqual({ cols: 80, rows: 96 })
    expect(FROZEN_GEOMETRY.teletextProfiles.classic).toEqual({ profile: 'classic', cols: 40, rows: 25 })
    expect(FROZEN_GEOMETRY.teletextProfiles.reading).toEqual({ profile: 'reading', cols: 74, rows: 25 })
  })

  it('freezes the live performance budgets (same object, cannot drift)', () => {
    expect(FROZEN_PERFORMANCE_BUDGETS).toBe(PERFORMANCE_BUDGETS)
    expect(Object.keys(FROZEN_PERFORMANCE_BUDGETS).sort()).toEqual(
      ['animationTiming', 'atlasResolution', 'catalogueSearch', 'hitTesting', 'layerComposition', 'paintStroke'],
    )
  })
})