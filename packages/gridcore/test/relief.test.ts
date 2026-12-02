import { describe, expect, it } from 'vitest'
import { DEFAULT_LIGHT, DEFAULT_RAMP, elevationGrid, hillshade, shadeLayer, shadeToPalette } from '../src/layers/relief'
import { LAYER_MAP_FORMAT, type LayerMap } from '../src/seeds/layer-map'

/** A map whose terrain is a constant slope descending toward the east. */
function slopeMap(step = 200): LayerMap {
  const cells = []
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      cells.push({ col, row, pattern: 63, z: col * step })
    }
  }
  return {
    format: LAYER_MAP_FORMAT,
    name: 'Slope',
    projection: 'equirectangular',
    bounds: { latMin: -10, latMax: 10, lonMin: -10, lonMax: 10 },
    cols: 80,
    rows: 75,
    layers: [{ id: 'terrain', name: 'Terrain', colour: 2, cells }],
  }
}

describe('elevation sampling', () => {
  it('reads surveyed height and leaves gaps as null', () => {
    const grid = elevationGrid(slopeMap())
    expect(grid.z[0][0]).toBe(0)
    expect(grid.z[0][3]).toBe(600)
    // The map is 80 × 75 but only a 4 × 4 corner is surveyed.
    expect(grid.z[0][4]).toBeNull()
    expect(grid.z[4][0]).toBeNull()
  })

  it('lets the first layer that surveys a cell win', () => {
    const map = slopeMap()
    map.layers.push({ id: 'details', name: 'Details', colour: 3, cells: [{ col: 0, row: 0, pattern: 1, z: -5 }] })
    expect(elevationGrid(map).z[0][0]).toBe(0)
  })
})

describe('hillshade', () => {
  it('flattens to the light altitude on level ground', () => {
    const flat: LayerMap = slopeMap(0)
    const shade = hillshade(elevationGrid(flat), { cellSize: 1_000 })
    // sin(45°) — the normal points straight up, so only the light's altitude contributes.
    expect(shade[1][1]).toBeCloseTo(Math.SQRT1_2, 5)
  })

  it('shades the face turned away from the light darker than the one turned toward it', () => {
    // Light from the north-west (315°). Ground rising toward the east has its surface
    // facing west, into the light; ground falling toward the east faces away from it.
    const facingLight = slopeMap(200)
    const facingAway = slopeMap(-200)
    const lit = hillshade(elevationGrid(facingLight), { cellSize: 1_000 })[1][1]!
    const shaded = hillshade(elevationGrid(facingAway), { cellSize: 1_000 })[1][1]!
    expect(lit).toBeGreaterThan(shaded)
    expect(shaded).toBeLessThan(Math.SQRT1_2) // darker than level ground
  })

  it('refuses to guess a slope from one side', () => {
    const map = slopeMap()
    const shade = hillshade(elevationGrid(map), { cellSize: 1_000 })
    // Corner cells lack a neighbour on two sides.
    expect(shade[0][0]).toBeNull()
    expect(shade[3][3]).toBeNull()
    expect(shade[1][1]).not.toBeNull()
  })

  it('gets steeper as the cell gets smaller', () => {
    const grid = elevationGrid(slopeMap(200))
    const coarse = hillshade(grid, { cellSize: 1_000 })[1][1]!
    const fine = hillshade(grid, { cellSize: 100 })[1][1]!
    // A 200 m step over 100 m is a cliff, so it turns away from the sky and darkens.
    expect(fine).toBeLessThan(coarse)
  })
})

describe('shading to a palette', () => {
  it('walks the ramp from end to end and clamps outside it', () => {
    expect(shadeToPalette(0)).toBe(DEFAULT_RAMP[0])
    expect(shadeToPalette(1)).toBe(DEFAULT_RAMP[DEFAULT_RAMP.length - 1])
    expect(shadeToPalette(-5)).toBe(DEFAULT_RAMP[0])
    expect(shadeToPalette(5)).toBe(DEFAULT_RAMP[DEFAULT_RAMP.length - 1])
  })

  it('refuses an empty ramp rather than returning undefined', () => {
    expect(() => shadeToPalette(0.5, [])).toThrow(/ramp/)
  })
})

describe('shaded terrain layer', () => {
  it('recolours surveyed cells and leaves the rest alone', () => {
    const map = slopeMap()
    const shaded = shadeLayer(map, 'terrain', { light: DEFAULT_LIGHT })!
    expect(shaded.cells).toHaveLength(map.layers[0].cells.length)
    // Every pattern survives; only colour may change.
    expect(shaded.cells.map(cell => cell.pattern)).toEqual(map.layers[0].cells.map(cell => cell.pattern))
    // The surveyed corner gains a ramp colour; the untouched map had none (falls back to layer.colour).
    expect(shaded.cells[5].fg).toBeTypeOf('number')
  })

  it('returns null for a layer that is not there', () => {
    expect(shadeLayer(slopeMap(), 'no-such-layer')).toBeNull()
  })
})
