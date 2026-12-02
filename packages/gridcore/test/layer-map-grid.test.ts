import { describe, expect, it } from 'vitest'
import {
  adoptLayerMapV1, adoptLayerMapV2, assertLayerMapGrid, ELEVATION_LIMITS, elevationAt,
  elevationExtent, isLayerMap, isLayerMapGrid, LAYER_MAP_FORMAT, LAYER_MAP_GRID, type LayerMap,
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
  it('pins maps to 80 × 96', () => {
    expect(LAYER_MAP_GRID).toEqual({ cols: 80, rows: 96 })
    expect(isLayerMapGrid({ cols: 80, rows: 96 })).toBe(true)
    expect(isLayerMapGrid({ cols: 40, rows: 25 })).toBe(false)
    expect(() => assertLayerMapGrid(v1Map())).toThrow(/the layer grid is 80×96/)
  })
})

describe('v1 → v2 layer map adoption', () => {
  it('expands each sextant cell into single-dot cells', () => {
    const { map, migration } = adoptLayerMapV1(v1Map())
    expect(map.cols).toBe(80)
    expect(map.rows).toBe(96)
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
      from: 'ucode-layer-map-v1-40x25', to: 'ucode-layer-map-v3-80x75',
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

/** An 80 × 75 v2 document with two cells: one surveyed, one not. */
function v2Map(): LayerMap {
  return {
    format: 'ucode-layer-map-v2',
    name: 'Survey',
    projection: 'equirectangular',
    bounds: { latMin: -10, latMax: 10, lonMin: -10, lonMax: 10 },
    cols: 80,
    rows: 96,
    layers: [{
      id: 'terrain',
      name: 'Terrain',
      colour: 2,
      cells: [
        { col: 4, row: 6, pattern: 63, z: 120 },
        { col: 5, row: 6, pattern: 1 },
      ],
    }],
  }
}

describe('v2 → v3 layer map adoption', () => {
  it('relabels the document and reports what was already surveyed', () => {
    const { map, migration } = adoptLayerMapV2(v2Map())
    expect(map.format).toBe(LAYER_MAP_FORMAT)
    expect(isLayerMap(map)).toBe(true)
    expect(map.layers[0].cells).toHaveLength(2)
    expect(migration).toEqual({
      from: 'ucode-layer-map-v2', to: 'ucode-layer-map-v3', layers: 1, cells: 2, surveyed: 1,
    })
  })

  it('leaves a survey gap a gap instead of filling it with zero', () => {
    const { map } = adoptLayerMapV2(v2Map())
    expect(map.layers[0].cells[0].z).toBe(120)
    expect(map.layers[0].cells[1].z).toBeUndefined()
  })

  it('copies cells rather than aliasing the input', () => {
    const source = v2Map()
    const { map } = adoptLayerMapV2(source)
    map.layers[0].cells[0].z = -30
    expect(source.layers[0].cells[0].z).toBe(120)
  })

  it('refuses v1, a v3 document, and one that is not pinned to the grid', () => {
    expect(() => adoptLayerMapV2(v1Map())).toThrow(/adoptLayerMapV1/)
    expect(() => adoptLayerMapV2({ ...v2Map(), format: LAYER_MAP_FORMAT })).toThrow(/Unsupported layer map format/)
    expect(() => adoptLayerMapV2({ ...v2Map(), cols: 40, rows: 25 })).toThrow(/80×96/)
  })
})

describe('layer map elevation', () => {
  it('accepts height only where it appears, and only within range', () => {
    const map = { ...v2Map(), format: LAYER_MAP_FORMAT as string }
    expect(isLayerMap(map)).toBe(true)
    map.layers[0].cells[0].z = ELEVATION_LIMITS.max + 1
    expect(isLayerMap(map)).toBe(false)
    map.layers[0].cells[0].z = Number.NaN
    expect(isLayerMap(map)).toBe(false)
  })

  it('does not mistake a v2 document for a v3 map', () => {
    expect(isLayerMap(v2Map())).toBe(false)
  })

  it('answers per cell, and distinguishes unsurveyed ground from sea level', () => {
    const { map } = adoptLayerMapV2(v2Map())
    expect(elevationAt(map, 4, 6)).toBe(120)
    expect(elevationAt(map, 5, 6)).toBeNull()
    expect(elevationAt(map, 0, 0)).toBeNull()
  })

  it('reports how much of the map is surveyed', () => {
    const { map } = adoptLayerMapV2(v2Map())
    expect(elevationExtent(map)).toEqual({ surveyed: 1, cells: 2, min: 120, max: 120 })
  })

  it('carries elevation through v1 adoption only for the cells that had it', () => {
    const legacy = v1Map()
    legacy.layers[0].cells[0].z = 42
    const { map } = adoptLayerMapV1(legacy)
    // The surveyed v1 cell expands to one dot and keeps its height; the six dots from the
    // unsurveyed cell must not acquire one.
    expect(map.layers[0].cells.filter(cell => cell.z === 42)).toHaveLength(1)
    expect(map.layers[0].cells.filter(cell => cell.z === undefined)).toHaveLength(6)
  })
})

