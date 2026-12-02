/**
 * Elevation rasters — the sampler, and the shape a dataset must have.
 *
 * The code half of P5. What it deliberately does *not* ship is data: a raster has to come from a
 * real source (ETOPO, GEBCO) with its licence recorded, and inventing heights to fill a test file
 * would be the worst kind of fabrication — a map that looks surveyed.
 *
 * Quantisation is 8 bits across a declared vertical range, roughly 78 m per step over Earth's
 * full range. Enough for relief shading, useless for surveying, and the manifest says so.
 *
 * @see docs/GRID_UNIVERSE_MAP_SPEC.md §7
 */
import type { Extent } from './uid'
import type { LayerMap, LayerMapCell } from '../seeds/layer-map'
import { colToLon, rowToLat } from '../seeds/layer-map'

export const ELEVATION_RASTER_FORMAT = 'ucore-elevation-raster/1' as const

export interface ElevationRaster {
  format: typeof ELEVATION_RASTER_FORMAT
  /** North-west origin; rows run north to south, columns west to east. */
  bounds: Extent
  resolutionDeg: number
  /** Metres at sample 0 and at sample 255. */
  vertical: { minMetres: number; maxMetres: number }
  /** Row-major, 8-bit quantised. Length must be rows × cols. */
  samples: ArrayLike<number>
  provenance: { source: string; licence: string; sha256?: string; retrieved?: string }
}

/** Metres between quantisation steps. */
export function metresPerStep(raster: Pick<ElevationRaster, 'vertical'>): number {
  return (raster.vertical.maxMetres - raster.vertical.minMetres) / 255
}

export function decodeSample(raster: Pick<ElevationRaster, 'vertical'>, raw: number): number {
  const clamped = Math.max(0, Math.min(255, Math.round(raw)))
  return raster.vertical.minMetres + clamped * metresPerStep(raster)
}

export function encodeMetres(raster: Pick<ElevationRaster, 'vertical'>, metres: number): number {
  const raw = (metres - raster.vertical.minMetres) / metresPerStep(raster)
  return Math.max(0, Math.min(255, Math.round(raw)))
}

/** Raster dimensions implied by its bounds and resolution. */
export function rasterSize(raster: Pick<ElevationRaster, 'bounds' | 'resolutionDeg'>): { cols: number; rows: number } {
  return {
    cols: Math.round((raster.bounds.lonMax - raster.bounds.lonMin) / raster.resolutionDeg),
    rows: Math.round((raster.bounds.latMax - raster.bounds.latMin) / raster.resolutionDeg),
  }
}

export function isElevationRaster(value: unknown): value is ElevationRaster {
  if (!value || typeof value !== 'object') return false
  const raster = value as Partial<ElevationRaster>
  if (raster.format !== ELEVATION_RASTER_FORMAT) return false
  if (typeof raster.resolutionDeg !== 'number' || raster.resolutionDeg <= 0) return false
  if (!raster.bounds || typeof raster.bounds !== 'object') return false
  if (!raster.vertical || typeof raster.vertical.minMetres !== 'number' ||
      typeof raster.vertical.maxMetres !== 'number' || raster.vertical.maxMetres <= raster.vertical.minMetres) {
    return false
  }
  if (!raster.samples || typeof raster.samples.length !== 'number') return false
  const { cols, rows } = rasterSize(raster as ElevationRaster)
  if (cols <= 0 || rows <= 0) return false
  return raster.samples.length === cols * rows
    && Array.from(raster.samples as ArrayLike<number>).every(sample => Number.isFinite(sample) && sample >= 0 && sample <= 255)
}

/**
 * Elevation at a point, in metres, or null outside the raster.
 *
 * Longitude wraps: a raster that spans all 360° accepts 179.9 and −179.9 without a special case,
 * because the wrap happens before the column is chosen.
 */
export function sampleAt(raster: ElevationRaster, lon: number, lat: number): number | null {
  const { cols, rows } = rasterSize(raster)
  const { lonMin, lonMax, latMin, latMax } = raster.bounds
  const spansGlobe = Math.abs((lonMax - lonMin) - 360) < 1e-9
  let longitude = lon
  if (spansGlobe) {
    longitude = ((lon - lonMin) % 360 + 360) % 360 + lonMin
  } else if (lon < lonMin || lon > lonMax) {
    return null
  }
  if (lat < latMin || lat > latMax) return null

  const col = Math.min(cols - 1, Math.max(0, Math.floor((longitude - lonMin) / raster.resolutionDeg)))
  const row = Math.min(rows - 1, Math.max(0, Math.floor((latMax - lat) / raster.resolutionDeg)))
  return decodeSample(raster, raster.samples[row * cols + col])
}

/**
 * A layer map with `z` sampled onto its cells.
 *
 * Only cells that hold something are surveyed: an empty cell is not "sea level", it is nothing, and
 * giving it a height would put terrain where there is none. Sampling is by cell centre, which is the
 * same convention `colToLon`/`rowToLat` use.
 */
export function withElevation(map: LayerMap, raster: ElevationRaster, layerIds: readonly string[] = ['terrain']): LayerMap {
  return {
    ...map,
    layers: map.layers.map(layer => {
      if (!layerIds.includes(layer.id)) return layer
      const cells: LayerMapCell[] = layer.cells.map(cell => {
        const metres = sampleAt(raster, colToLon(map, cell.col), rowToLat(map, cell.row))
        return metres === null ? { ...cell } : { ...cell, z: metres }
      })
      return { ...layer, cells }
    }),
  }
}
