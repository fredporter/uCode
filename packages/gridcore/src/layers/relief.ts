/**
 * Relief — turning elevation into something eight teletext colours can show.
 *
 * Teletext has no luminance, only eight palette entries, so relief is approximated: the
 * slope and aspect of a cell decide which entry of a ramp it takes. That is a hillshade,
 * not a hypsometric tint — colouring by absolute height is a separate data decision, and
 * confusing the two produces a map that looks like terrain but encodes nothing.
 *
 * Unsurveyed cells are left exactly as they were. A cell with no `z` has no slope, and
 * inventing one would shade a coastline as if it were a sea cliff.
 */
import type { LayerMap, LayerMapLayer } from '../seeds/layer-map'

/** Where the light comes from: degrees, azimuth 0 = north and clockwise, altitude above horizon. */
export interface ReliefLight {
  azimuth: number
  altitude: number
}

export const DEFAULT_LIGHT: ReliefLight = { azimuth: 315, altitude: 45 }

/**
 * Palette indices from shadow to highlight. Blue → green → yellow → white reads as relief
 * on a teletext palette; a caller with its own convention passes its own ramp.
 */
export const DEFAULT_RAMP: readonly number[] = [4, 4, 2, 2, 2, 3, 7, 7]

export interface ElevationGrid {
  cols: number
  rows: number
  /** Metres per cell, or null where the cell was never surveyed. */
  z: Array<Array<number | null>>
}

/** Sample a map's elevation. First layer that surveys a cell wins, as in `elevationAt`. */
export function elevationGrid(map: LayerMap): ElevationGrid {
  const z: Array<Array<number | null>> = Array.from({ length: map.rows }, () =>
    new Array<number | null>(map.cols).fill(null),
  )
  for (const layer of map.layers) {
    for (const cell of layer.cells) {
      if (cell.z === undefined) continue
      if (cell.row < 0 || cell.row >= map.rows) continue
      if (cell.col < 0 || cell.col >= map.cols) continue
      if (z[cell.row][cell.col] === null) z[cell.row][cell.col] = cell.z
    }
  }
  return { cols: map.cols, rows: map.rows, z }
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180

/**
 * Lambert shading of the surface normal against the light direction.
 *
 * The normal is built from central differences in metres, so `cellSize` is what makes the
 * slope real: at 1 km per cell a 200 m step is a gentle hill, at 10 m per cell it is a cliff.
 * Returns 0..1, or null where either neighbour is unsurveyed — a slope cannot be guessed
 * from one side.
 */
export function hillshade(
  grid: ElevationGrid,
  options: { light?: ReliefLight; cellSize?: number } = {},
): Array<Array<number | null>> {
  const light = options.light ?? DEFAULT_LIGHT
  const cellSize = options.cellSize ?? 1_000
  const azimuth = toRadians(360 - light.azimuth + 90)
  const altitude = toRadians(light.altitude)
  const lightX = Math.cos(altitude) * Math.cos(azimuth)
  const lightY = Math.cos(altitude) * Math.sin(azimuth)
  const lightZ = Math.sin(altitude)

  const shade: Array<Array<number | null>> = Array.from({ length: grid.rows }, () =>
    new Array<number | null>(grid.cols).fill(null),
  )

  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const west = grid.z[row][col - 1] ?? null
      const east = grid.z[row][col + 1] ?? null
      const north = grid.z[row - 1]?.[col] ?? null
      const south = grid.z[row + 1]?.[col] ?? null
      if (west === null || east === null || north === null || south === null) continue

      const dx = (east - west) / (2 * cellSize)
      const dy = (south - north) / (2 * cellSize)
      // Surface normal of z = f(x, y) is (-dx, -dy, 1); north is -y, hence the signs.
      const length = Math.sqrt(dx * dx + dy * dy + 1)
      const nx = -dx / length
      const ny = dy / length
      const nz = 1 / length
      const intensity = nx * lightX + ny * lightY + nz * lightZ
      shade[row][col] = Math.min(1, Math.max(0, intensity))
    }
  }
  return shade
}

/** The ramp entry an intensity selects. */
export function shadeToPalette(intensity: number, ramp: readonly number[] = DEFAULT_RAMP): number {
  if (ramp.length === 0) throw new Error('A relief ramp needs at least one colour')
  const index = Math.round(Math.min(1, Math.max(0, intensity)) * (ramp.length - 1))
  return ramp[index]
}

/**
 * The layer recoloured by relief. Patterns, characters and survey gaps are untouched: only
 * `fg` changes, and only on cells whose slope could be computed.
 */
export function shadeLayer(
  map: LayerMap,
  layerId = 'terrain',
  options: { light?: ReliefLight; cellSize?: number; ramp?: readonly number[] } = {},
): LayerMapLayer | null {
  const layer = map.layers.find(candidate => candidate.id === layerId)
  if (!layer) return null
  const grid = elevationGrid(map)
  const shade = hillshade(grid, options)
  const ramp = options.ramp ?? DEFAULT_RAMP
  return {
    ...layer,
    cells: layer.cells.map(cell => {
      const intensity = shade[cell.row]?.[cell.col]
      if (intensity === null || intensity === undefined) return { ...cell }
      return { ...cell, fg: shadeToPalette(intensity, ramp) }
    }),
  }
}
