/**
 * Height/Depth Mapping Prototype — elevation raster + layer map `z` → voxel columns.
 *
 * Converts GridCore elevation data (metres) into Minecraft Y-coordinate ranges
 * for datapack generation. Handles sea level, mountains, and trenches.
 */

import type { ElevationRaster } from '@udos/gridcore/world/elevation'
import type { UvoxLayerMap } from '../uvox/v2'

export const SEA_LEVEL = 62
export const MAX_BUILD_HEIGHT = 320
export const MIN_BUILD_HEIGHT = -64
export const METRES_PER_BLOCK = 1

export interface HeightDepthColumn {
  col: number
  row: number
  minY: number
  maxY: number
  hasTerrain: boolean
  source: 'raster' | 'cell-z' | 'sea-level'
}

export interface HeightDepthMap {
  columns: Map<string, HeightDepthColumn>
  globalMinY: number
  globalMaxY: number
  seaLevel: number
}

function sampleElevationAt(raster: ElevationRaster, lon: number, lat: number): number | null {
  const { cols, rows } = rasterSize(raster)
  const { lonMin, lonMax, latMin, latMax } = raster.bounds

  let longitude = lon
  const spansGlobe = Math.abs((lonMax - lonMin) - 360) < 1e-9
  if (spansGlobe) {
    longitude = ((lon - lonMin) % 360 + 360) % 360 + lonMin
  } else if (lon < lonMin || lon > lonMax) {
    return null
  }

  if (lat < latMin || lat > latMax) return null

  const col = Math.min(cols - 1, Math.max(0, Math.floor((longitude - lonMin) / raster.resolutionDeg)))
  const row = Math.min(rows - 1, Math.max(0, Math.floor((latMax - lat) / raster.resolutionDeg)))

  const raw = raster.samples[row * cols + col]
  return decodeSample(raster, raw)
}

function rasterSize(raster: Pick<ElevationRaster, 'bounds' | 'resolutionDeg'>): { cols: number; rows: number } {
  return {
    cols: Math.round((raster.bounds.lonMax - raster.bounds.lonMin) / raster.resolutionDeg),
    rows: Math.round((raster.bounds.latMax - raster.bounds.latMin) / raster.resolutionDeg),
  }
}

function decodeSample(raster: Pick<ElevationRaster, 'vertical'>, raw: number): number {
  const clamped = Math.max(0, Math.min(255, Math.round(raw)))
  const step = (raster.vertical.maxMetres - raster.vertical.minMetres) / 255
  return raster.vertical.minMetres + clamped * step
}

export function computeHeightDepth(
  layerMaps: UvoxLayerMap[],
  raster?: ElevationRaster,
  options: {
    metresPerBlock?: number
    seaLevel?: number
    terrainLayerIds?: string[]
  } = {}
): HeightDepthMap {
  const metresPerBlock = options.metresPerBlock ?? METRES_PER_BLOCK
  const seaLevel = options.seaLevel ?? SEA_LEVEL
  const terrainLayerIds = options.terrainLayerIds ?? ['terrain', 'base', 'ground']

  const columns = new Map<string, HeightDepthColumn>()
  let globalMinY = MAX_BUILD_HEIGHT
  let globalMaxY = MIN_BUILD_HEIGHT

  const layerMap = layerMaps[0]
  if (!layerMap) {
    return { columns, globalMinY: seaLevel, globalMaxY: seaLevel, seaLevel }
  }

  const COLS = 80
  const ROWS = 96

  const cellZByLayer = new Map<string, Map<string, number>>()
  for (const lm of layerMaps) {
    const cellMap = new Map<string, number>()
    for (const cell of lm.cells) {
      if (cell.z !== undefined && cell.z !== null) {
        cellMap.set(`${cell.col},${cell.row}`, cell.z)
      }
    }
    cellZByLayer.set(lm.id, cellMap)
  }

  for (let col = 0; col < COLS; col++) {
    for (let row = 0; row < ROWS; row++) {
      const key = `${col},${row}`
      let elevationMetres: number | null = null
      let source: HeightDepthColumn['source'] = 'sea-level'

      for (const layerId of terrainLayerIds) {
        const cellMap = cellZByLayer.get(layerId)
        if (cellMap?.has(key)) {
          elevationMetres = cellMap.get(key)!
          source = 'cell-z'
          break
        }
      }

      if (elevationMetres === null && raster) {
        const lon = (col / COLS) * 360 - 180
        const lat = 90 - (row / ROWS) * 180
        const sampled = sampleElevationAt(raster, lon, lat)
        if (sampled !== null) {
          elevationMetres = sampled
          source = 'raster'
        }
      }

      let minY: number
      let maxY: number
      let hasTerrain = false

      if (elevationMetres !== null) {
        const blockHeight = Math.round(elevationMetres * metresPerBlock)
        const surfaceY = seaLevel + blockHeight
        minY = Math.max(MIN_BUILD_HEIGHT, surfaceY - 5)
        maxY = Math.min(MAX_BUILD_HEIGHT, surfaceY)
        hasTerrain = true
      } else {
        minY = Math.max(MIN_BUILD_HEIGHT, seaLevel - 30)
        maxY = seaLevel
        hasTerrain = false
      }

      globalMinY = Math.min(globalMinY, minY)
      globalMaxY = Math.max(globalMaxY, maxY)

      columns.set(key, { col, row, minY, maxY, hasTerrain, source })
    }
  }

  return { columns, globalMinY, globalMaxY, seaLevel }
}

export function columnToFillCommands(
  column: HeightDepthColumn,
  baseX: number,
  baseZ: number,
  options: {
    surfaceBlock?: string
    subsurfaceBlock?: string
    waterBlock?: string
  } = {}
): string[] {
  const { surfaceBlock = 'grass_block', subsurfaceBlock = 'stone', waterBlock = 'water' } = options
  const commands: string[] = []

  if (column.hasTerrain) {
    if (column.minY < column.maxY) {
      commands.push(
        `fill ${baseX + column.col} ${column.minY} ${baseZ + column.row} ` +
        `${baseX + column.col} ${column.maxY - 1} ${baseZ + column.row} ${subsurfaceBlock}`
      )
    }
    commands.push(
      `fill ${baseX + column.col} ${column.maxY} ${baseZ + column.row} ` +
      `${baseX + column.col} ${column.maxY} ${baseZ + column.row} ${surfaceBlock}`
    )
  } else {
    commands.push(
      `fill ${baseX + column.col} ${column.minY} ${baseZ + column.row} ` +
      `${baseX + column.col} ${column.maxY} ${baseZ + column.row} ${waterBlock}`
    )
  }

  return commands
}