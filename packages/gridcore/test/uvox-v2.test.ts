import { describe, expect, it } from 'vitest'
import {
  exportUvoxV2,
  migrateUvoxV1ToV2,
  type UvoxV1Manifest,
} from '../src/uvox/v2'
import { createGrid } from '../src/geometry/grid'
import type { LayerMap } from '../src/seeds/layer-map'

describe('uvox/2 exporter', () => {
  it('exports a minimal uvox/2 manifest from layer maps', () => {
    const layerMap: LayerMap = {
      format: 'ucode-layer-map-v3',
      name: 'Test Map',
      projection: 'equirectangular',
      bounds: { latMin: -10, latMax: 10, lonMin: -10, lonMax: 10 },
      cols: 80,
      rows: 96,
      layers: [
        {
          id: 'terrain',
          name: 'Terrain',
          colour: 2,
          cells: [
            { col: 0, row: 0, pattern: 63, fg: 2, bg: 0, z: 100 },
            { col: 10, row: 10, pattern: 1, char: 'A', fg: 7, bg: 0 },
          ],
        },
      ],
    }

    const manifest = exportUvoxV2({
      sourceVersion: '1.0.0-test',
      layerMaps: [layerMap],
    })

    expect(manifest.format).toBe('uvox/2')
    expect(manifest.exportId).toBeDefined()
    expect(manifest.createdAt).toBeDefined()
    expect(manifest.sourceVersion).toBe('1.0.0-test')
    expect(manifest.geography.layerGrid).toEqual({ cols: 80, rows: 96 })
    expect(manifest.geography.worldLevelStep).toBe(100)
    expect(manifest.geography.firstSurfaceLevel).toBe(200)
    expect(manifest.layerMaps).toHaveLength(1)
    expect(manifest.layerMaps[0].id).toBe('terrain')
    expect(manifest.layerMaps[0].cells).toHaveLength(2)
    expect(manifest.layerMaps[0].cells[0].z).toBe(100)
    expect(manifest.layerMaps[0].cells[1].char).toBe('A')
  })
})

describe('uvox/1.0 → uvox/2 migration', () => {
  function v1Manifest(): UvoxV1Manifest {
    return {
      format: 'uvox/1.0',
      gridId: 'test-grid',
      cols: 40,
      rows: 25,
      createdAt: '2024-01-01T00:00:00.000Z',
      cells: [
        { x: 0, y: 0, layer: 0, char: '#', fg: 2, bg: 0, coord: 'L340-0000-0000-0' },
        { x: 39, y: 24, layer: 0, char: 'A', fg: 7, bg: 0, coord: 'L340-2718-0000-0' },
        { x: 5, y: 5, layer: 1, char: 'B', fg: 1, bg: 0, coord: 'L340-0505-0001-0' },
      ],
    }
  }

  it('migrates uvox/1.0 to uvox/2', () => {
    const v2 = migrateUvoxV1ToV2(v1Manifest(), { sourceVersion: '1.0.0-test' })

    expect(v2.format).toBe('uvox/2')
    expect(v2.exportId).toContain('migrated-test-grid')
    expect(v2.sourceVersion).toBe('1.0.0-test')
    expect(v2.geography.layerGrid).toEqual({ cols: 80, rows: 96 })
    expect(v2.layerMaps).toHaveLength(2) // Two layers in v1

    // Layer 0 cells
    const layer0 = v2.layerMaps.find(lm => lm.id === 'layer-0') ?? v2.layerMaps[0]
    expect(layer0.cells).toHaveLength(2)
    expect(layer0.cells[0].col).toBe(0)
    expect(layer0.cells[0].row).toBe(0)
    expect(layer0.cells[0].char).toBe('#')
    expect(layer0.cells[0].fg).toBe(2)

    // Layer 1 cells
    const layer1 = v2.layerMaps.find(lm => lm.id === 'layer-1') ?? v2.layerMaps[1]
    expect(layer1.cells).toHaveLength(1)
    expect(layer1.cells[0].col).toBe(5)
    expect(layer1.cells[0].row).toBe(5)
    expect(layer1.cells[0].char).toBe('B')
    expect(layer1.cells[0].fg).toBe(1)
  })

  it('includes default teletext page', () => {
    const v2 = migrateUvoxV1ToV2(v1Manifest(), { sourceVersion: '1.0.0-test' })

    expect(v2.teletextPages).toHaveLength(1)
    expect(v2.teletextPages[0].page).toBe(100)
    expect(v2.teletextPages[0].title).toContain('test-grid')
  })

  it('includes provenance', () => {
    const v2 = migrateUvoxV1ToV2(v1Manifest(), {
      sourceVersion: '1.0.0-test',
      ucode1Commit: 'abc123',
      gridcoreVersion: '1.0.0',
    })

    expect(v2.provenance.exportedBy).toContain('gridcore')
    expect(v2.provenance.ucode1Commit).toBe('abc123')
    expect(v2.provenance.gridcoreVersion).toBe('1.0.0')
  })
})