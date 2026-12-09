/**
 * uvox/1.0 → uvox/2 Migration.
 *
 * Converts the simple cell export (uvox/1.0) to the full uvox/2 manifest.
 */

import type {
  UvoxV2Manifest,
  UvoxGeography,
  UvoxProvenance,
  UvoxLayerMap,
  UvoxLayerMapCell,
  UvoxTeletextPage,
  UvoxFastTextLink,
  UvoxInteractionRegion,
  UvoxGridAction,
  UvoxBehaviorRef,
} from './types'
import { LAYER_GRID } from '../../layers/layer-grid'
import { WORLD_LEVEL_STEP, FIRST_SURFACE_LEVEL } from '../../world/levels'

// uvox/1.0 types (from agents/gridsmith/src/tools/uvox.ts)
export interface UvoxV1Manifest {
  format: 'uvox/1.0'
  gridId: string
  cols: number
  rows: number
  createdAt: string
  cells: UvoxV1Cell[]
}

export interface UvoxV1Cell {
  x: number
  y: number
  layer: number
  char: string
  fg: number
  bg: number
  coord: string
}

export interface UvoxV1ToV2Options {
  /** Source uCode 1 version. */
  sourceVersion: string
  /** uCode 1 commit hash. */
  ucode1Commit?: string
  /** GridCore version. */
  gridcoreVersion?: string
  /** Layer map ID to assign cells to. */
  layerMapId?: string
  /** Layer map name. */
  layerMapName?: string
  /** Default palette colour for the layer. */
  layerColour?: number
  /** Projection (from layer map). */
  projection?: string
  /** Geographic bounds. */
  bounds?: { latMin: number; latMax: number; lonMin: number; lonMax: number }
  /** Source checksums. */
  sourceChecksums?: Record<string, string>
}

/** Default options for migration. */
const DEFAULT_OPTIONS: Partial<UvoxV1ToV2Options> = {
  layerMapId: 'terrain',
  layerMapName: 'Terrain',
  layerColour: 2,
  projection: 'equirectangular',
  bounds: { latMin: -90, latMax: 90, lonMin: -180, lonMax: 180 },
}

/**
 * Migrate uvox/1.0 manifest to uvox/2.
 */
export function migrateUvoxV1ToV2(
  v1Manifest: UvoxV1Manifest,
  options: UvoxV1ToV2Options
): UvoxV2Manifest {
  const opts = { ...DEFAULT_OPTIONS, ...options }

  const geography: UvoxGeography = {
    projection: opts.projection!,
    bounds: opts.bounds!,
    layerGrid: { cols: LAYER_GRID.cols, rows: LAYER_GRID.rows },
    worldLevelStep: WORLD_LEVEL_STEP,
    firstSurfaceLevel: FIRST_SURFACE_LEVEL,
  }

  const provenance: UvoxProvenance = {
    exportedBy: '@udos/gridcore (migrated from uvox/1.0)',
    ucode1Commit: options.ucode1Commit,
    gridcoreVersion: options.gridcoreVersion,
    sourceChecksums: options.sourceChecksums,
  }

  // Group v1 cells by layer
  const cellsByLayer = new Map<number, UvoxV1Cell[]>()
  for (const cell of v1Manifest.cells) {
    const layerCells = cellsByLayer.get(cell.layer) ?? []
    layerCells.push(cell)
    cellsByLayer.set(cell.layer, layerCells)
  }

  // Convert to uvox/2 layer maps (one per layer)
  const layerMaps: UvoxLayerMap[] = []
  for (const [layerIndex, cells] of cellsByLayer) {
    const layerId = opts.layerMapId ?? `layer-${layerIndex}`
    const layerMap: UvoxLayerMap = {
      id: layerId,
      name: opts.layerMapName ?? `Layer ${layerIndex}`,
      colour: opts.layerColour ?? 2,
      visible: true,
      opacity: 1,
      blendMode: 'normal',
      cells: cells.map(cell => ({
        col: cell.x,
        row: cell.y,
        pattern: charToPattern(cell.char),
        char: cell.char !== ' ' ? cell.char : undefined,
        fg: cell.fg,
        bg: cell.bg,
      })),
    }
    layerMaps.push(layerMap)
  }

  // Create a default Teletext page from metadata (stub)
  const teletextPages: UvoxTeletextPage[] = [{
    page: 100,
    title: `uCode Export: ${v1Manifest.gridId}`,
    date: new Date(v1Manifest.createdAt).toISOString().slice(0, 10),
    header: `uCode Export ${v1Manifest.gridId}`,
    content: [
      `Grid: ${v1Manifest.gridId}`,
      `Size: ${v1Manifest.cols}×${v1Manifest.rows}`,
      `Cells: ${v1Manifest.cells.length}`,
      `Layers: ${layerMaps.length}`,
      `Migrated from uvox/1.0`,
    ],
    fasttext: [
      { color: 'red', label: 'Main', page: 100 },
      { color: 'green', label: 'Info', page: 101 },
    ],
  }]

  // No interaction regions or behavior refs in v1
  const interactionRegions: UvoxInteractionRegion[] = []
  const behaviorRefs: UvoxBehaviorRef[] = []

  return {
    format: 'uvox/2',
    exportId: `migrated-${v1Manifest.gridId}-${Date.now()}`,
    createdAt: new Date().toISOString(),
    sourceVersion: options.sourceVersion,
    geography,
    provenance,
    layerMaps,
    sprites: [],
    bobs: [],
    teletextPages,
    interactionRegions,
    behaviorRefs,
  }
}

/** Convert character to 6-bit sextant pattern (simplified). */
function charToPattern(char: string): number {
  if (!char || char === ' ') return 0
  // Simple mapping: non-space chars get a basic pattern
  // Real implementation would use the actual mosaic pattern
  return 63 // Full cell for any visible char
}

/** Validate uvox/1.0 manifest structure. */
export function isUvoxV1Manifest(value: unknown): value is UvoxV1Manifest {
  if (!value || typeof value !== 'object') return false
  const m = value as Record<string, unknown>
  return m.format === 'uvox/1.0' &&
    typeof m.gridId === 'string' &&
    typeof m.cols === 'number' &&
    typeof m.rows === 'number' &&
    typeof m.createdAt === 'string' &&
    Array.isArray(m.cells)
}

/** Parse uvox/1.0 JSON string. */
export function parseUvoxV1(json: string): UvoxV1Manifest | null {
  try {
    const parsed = JSON.parse(json)
    return isUvoxV1Manifest(parsed) ? parsed : null
  } catch {
    return null
  }
}