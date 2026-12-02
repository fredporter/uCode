import { describe, expect, it } from 'vitest'
import {
  ELEVATION_RASTER_FORMAT,
  decodeSample,
  encodeMetres,
  isElevationRaster,
  metresPerStep,
  rasterSize,
  sampleAt,
  withElevation,
  type ElevationRaster,
} from '../src/world/elevation'
import { LAYER_MAP_FORMAT, type LayerMap } from '../src/seeds/layer-map'

/** A 10° synthetic raster: 36 × 18 samples, each row a tenth of the range higher. */
function raster(): ElevationRaster {
  const cols = 36
  const rows = 18
  const samples = new Array<number>(cols * rows)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) samples[row * cols + col] = row * 10 + (col % 10)
  }
  return {
    format: ELEVATION_RASTER_FORMAT,
    bounds: { lonMin: -180, lonMax: 180, latMin: -90, latMax: 90 },
    resolutionDeg: 10,
    vertical: { minMetres: -11_000, maxMetres: 9_000 },
    samples,
    provenance: { source: 'synthetic, for tests only', licence: 'none — not survey data' },
  }
}

function map(): LayerMap {
  return {
    format: LAYER_MAP_FORMAT,
    name: 'Fixture',
    projection: 'equirectangular',
    bounds: { latMin: -90, latMax: 90, lonMin: -180, lonMax: 180 },
    cols: 80,
    rows: 96,
    layers: [
      { id: 'terrain', name: 'Terrain', colour: 2, cells: [{ col: 0, row: 0, pattern: 63 }, { col: 79, row: 95, pattern: 1 }] },
      { id: 'entities', name: 'Entities', colour: 7, cells: [{ col: 40, row: 48, pattern: 0, char: 'X' }] },
    ],
  }
}

describe('quantisation', () => {
  it('spreads 8 bits across the declared vertical range', () => {
    expect(metresPerStep(raster())).toBeCloseTo(20_000 / 255, 6)
    expect(decodeSample(raster(), 0)).toBe(-11_000)
    expect(decodeSample(raster(), 255)).toBe(9_000)
    // The midpoint of -11,000..9,000 is -1,000; 128 steps is a hair above it.
    expect(decodeSample(raster(), 128)).toBeCloseTo(-960.78, 2)
  })

  it('round-trips within a step and clamps outside the range', () => {
    const r = raster()
    for (const metres of [-11_000, -6_000, 0, 4_000, 9_000]) {
      expect(Math.abs(decodeSample(r, encodeMetres(r, metres)) - metres)).toBeLessThanOrEqual(metresPerStep(r) / 2 + 1e-9)
    }
    expect(encodeMetres(r, -99_999)).toBe(0)
    expect(encodeMetres(r, 99_999)).toBe(255)
  })
})

describe('raster validation', () => {
  it('accepts a well-formed raster and rejects the plausible mistakes', () => {
    const good = raster()
    expect(isElevationRaster(good)).toBe(true)
    expect(isElevationRaster({ ...good, samples: Array.from(good.samples).slice(0, -1) })).toBe(false)
    expect(isElevationRaster({ ...good, vertical: { minMetres: 9_000, maxMetres: -11_000 } })).toBe(false)
    const outOfRange = [...Array.from(good.samples)]
    outOfRange[0] = 400
    expect(isElevationRaster({ ...good, samples: outOfRange })).toBe(false)
    expect(isElevationRaster({ ...good, format: 'ucore-elevation-raster/0' })).toBe(false)
  })

  it('derives its size from bounds and resolution', () => {
    expect(rasterSize(raster())).toEqual({ cols: 36, rows: 18 })
  })
})

describe('sampling', () => {
  it('reads the sample containing the point', () => {
    const r = raster()
    // The fixture stores row * 10 + col % 10, so a sample's value is not its index.
    // -175° and -166° are ten degrees apart: column 0 then column 1.
    expect(sampleAt(r, -175, 85)).toBe(decodeSample(r, 0))
    expect(sampleAt(r, -166, 85)).toBe(decodeSample(r, 1))
    expect(sampleAt(r, -155, 85)).toBe(decodeSample(r, 2))
  })

  it('wraps longitude across the antimeridian instead of refusing', () => {
    const r = raster()
    // +179.9° lands in the last column, whose stored value is 35 % 10 = 5; -179.9° wraps to the
    // first, whose value is 0.
    expect(sampleAt(r, 179.9, 85)).toBe(decodeSample(r, 5))
    expect(sampleAt(r, -179.9, 85)).toBe(decodeSample(r, 0))
  })

  it('refuses a point outside the raster', () => {
    expect(sampleAt(raster(), 0, 95)).toBeNull()
    const regional = { ...raster(), bounds: { lonMin: 110, lonMax: 155, latMin: -45, latMax: -10 } }
    expect(sampleAt(regional, 0, 0)).toBeNull()
  })
})

describe('elevation onto a layer map', () => {
  it('surveys terrain cells and leaves everything else alone', () => {
    const surveyed = withElevation(map(), raster())
    const terrain = surveyed.layers[0].cells
    expect(terrain.every(cell => typeof cell.z === 'number')).toBe(true)
    // An entity cell is not terrain, so it gains no height.
    expect(surveyed.layers[1].cells[0].z).toBeUndefined()
  })

  it('surveys only the layers it is asked to', () => {
    const surveyed = withElevation(map(), raster(), ['entities'])
    expect(surveyed.layers[0].cells.every(cell => cell.z === undefined)).toBe(true)
    expect(surveyed.layers[1].cells[0].z).toBeTypeOf('number')
  })

  it('gives no height to a cell outside the raster, rather than sea level', () => {
    const regional = { ...raster(), bounds: { lonMin: 110, lonMax: 155, latMin: -45, latMax: -10 } }
    const surveyed = withElevation(map(), regional)
    // The map's first cell is near -178° longitude, far outside the regional raster.
    expect(surveyed.layers[0].cells[0].z).toBeUndefined()
  })
})
