import { describe, expect, it } from 'vitest'
import {
  adoptLayerMapV1, assertLayerMapGrid, isLayerMapGrid, LAYER_MAP_GRID, type LayerMap,
} from '../src/seeds/layer-map'

function v1Map(): LayerMap {
  return {
    format: 'ucode-layer-map-v1', name: 'Fixture', projection: 'equirectangular',
    bounds: { latMin: -60, latMax: 85, lonMin: -180, lonMax: 180 },
    cols: 40, rows: 25,
    layers: [{
      id: 'terrain', name: 'Terrain', colour: 2,
      cells: [
        // Top-left dot only, and a full-sextant cell with a colour override.
        { col: 0, row: 0, pattern: 1 },
        { col: 39, row: 24, pattern: 63, fg: 5 },
      ],
    }],
  }
}

describe('layer map grid', () => {
  it('pins maps to 80 × 75', () => {
    expect(LAYER_MAP_GRID).toEqual({ cols: 80, rows: 75 })
    expect(isLayerMapGrid({ cols: 80, rows: 75 })).toBe(true)
    expect(isLayerMapGrid({ cols: 40, rows: 25 })).toBe(false)
    expect(() => assertLayerMapGrid(v1Map())).toThrow(/the layer grid is 80×75/)
  })
})

describe('v1 → v2 layer map adoption', () => {
  it('expands each sextant cell into single-dot cells', () => {
    const { map, migration } = adoptLayerMapV1(v1Map())
    expect(map.cols).toBe(80)
    expect(map.rows).toBe(75)
    expect(assertLayerMapGrid(map)).toBeUndefined()

    const cells = map.layers[0].cells
    // A single top-left dot stays one dot at (0,0).
    expect(cells[0]).toEqual({ col: 0, row: 0, pattern: 1, fg: undefined, bg: undefined })
    // A full cell becomes six single-dot cells across its 2 × 3 block.
    const full = cells.filter(cell => cell.col >= 78)
    expect(full).toHaveLength(6)
    expect(full.map(cell => [cell.col, cell.row, cell.pattern]).sort()).toEqual([
      [78, 72, 1], [78, 73, 4], [78, 74, 16], [79, 72, 2], [79, 73, 8], [79, 74, 32],
    ])
    expect(full.every(cell => cell.fg === 5)).toBe(true)

    expect(migration).toEqual({
      from: 'ucode-layer-map-v1-40x25', to: 'ucode-layer-map-v2-80x75',
      cellsBefore: 2, cellsAfter: 7, scale: { cols: 2, rows: 3 },
    })
  })

  it('keeps every sub-cell inside the new grid', () => {
    const { map } = adoptLayerMapV1(v1Map())
    for (const layer of map.layers) {
      for (const cell of layer.cells) {
        expect(cell.col).toBeGreaterThanOrEqual(0)
        expect(cell.col).toBeLessThan(map.cols)
        expect(cell.row).toBeGreaterThanOrEqual(0)
        expect(cell.row).toBeLessThan(map.rows)
      }
    }
  })

  it('does not mutate the v1 map', () => {
    const legacy = v1Map()
    adoptLayerMapV1(legacy)
    expect(legacy.cols).toBe(40)
    expect(legacy.layers[0].cells).toHaveLength(2)
  })
})
