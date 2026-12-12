/**
 * uvox/1.0 → uvox/2 migration (Sprint 4, S4-4).
 *
 * `uvox/1.0` is a compatibility format (architecture non-regression: it is
 * not a frozen lossless handoff). The migration is explicit and lossless for
 * what v1 holds: cells keep their layer-derived id (`${prefix}-${layer}`),
 * char, fg/bg, and their sextant pattern via the shared `charToPattern`
 * table; the gridId becomes the source-map identity. Nothing is invented
 * beyond the derived ids, which are recorded in the provenance.
 */

import type {
  UvoxV2Manifest,
  UvoxGeography,
  UvoxProvenance,
  UvoxLayerMap,
  UvoxSourceMap,
  UvoxTeletextPage,
} from './types'
import { UVOX_V2_FORMAT, UVOX_V2_SPEC_VERSION } from './types'
import { uvoxLattice } from './exporter'
import { LAYER_GRID } from '../../layers/layer-grid'
import { WORLD_LEVEL_STEP, FIRST_SURFACE_LEVEL } from '../../world/levels'
import { charToPattern } from '../../seeds/render-seed'

// uvox/1.0 types (compatibility reader; see spec §8).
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
  sourceVersion: string
  ucode1Commit?: string
  gridcoreVersion?: string
  /** Prefix for derived layer ids; layer `n` becomes `${prefix}-${n}`. */
  layerIdPrefix?: string
  layerColour?: number
  projection?: string
  bounds?: { latMin: number; latMax: number; lonMin: number; lonMax: number }
  sourceChecksums?: Record<string, string>
  /** Pin the export id/timestamp (tests, reproducible migrations). */
  exportId?: string
  createdAt?: string
}

/**
 * Migrate a `uvox/1.0` manifest to `uvox/2`. Deterministic: identical input
 * and options yield identical fields apart from `exportId`/`createdAt`.
 */
export function migrateUvoxV1ToV2(
  v1Manifest: UvoxV1Manifest,
  options: UvoxV1ToV2Options,
): UvoxV2Manifest {
  const layerIdPrefix = options.layerIdPrefix ?? 'layer'
  const layerColour = options.layerColour ?? 2
  const projection = options.projection ?? 'equirectangular'
  const bounds = options.bounds ?? { latMin: -90, latMax: 90, lonMin: -180, lonMax: 180 }

  const geography: UvoxGeography = {
    projection,
    bounds: { ...bounds },
    layerGrid: { cols: LAYER_GRID.cols, rows: LAYER_GRID.rows },
    worldLevelStep: WORLD_LEVEL_STEP,
    firstSurfaceLevel: FIRST_SURFACE_LEVEL,
  }

  // Group v1 cells by layer, preserving first-seen order.
  const cellsByLayer = new Map<number, UvoxV1Cell[]>()
  for (const cell of v1Manifest.cells) {
    const bucket = cellsByLayer.get(cell.layer) ?? []
    bucket.push(cell)
    cellsByLayer.set(cell.layer, bucket)
  }

  const layerMaps: UvoxLayerMap[] = []
  for (const [layerIndex, cells] of cellsByLayer) {
    layerMaps.push({
      sourceMapId: v1Manifest.gridId,
      id: `${layerIdPrefix}-${layerIndex}`,
      name: `${layerIdPrefix} ${layerIndex}`,
      colour: layerColour,
      register: 'reading',
      visible: true,
      opacity: 1,
      blendMode: 'normal',
      // Sort by (row, col) so the output order is input-order independent.
      cells: cells
        .map(cell => ({
          col: cell.x,
          row: cell.y,
          pattern: charToPattern(cell.char),
          ...(cell.char !== ' ' ? { char: cell.char } : {}),
          fg: cell.fg,
          bg: cell.bg,
        }))
        .sort((a, b) => a.row - b.row || a.col - b.col),
    })
  }

  const sourceMap: UvoxSourceMap = {
    id: v1Manifest.gridId,
    name: v1Manifest.gridId,
    format: 'uvox/1.0 (migrated)',
    projection,
    bounds: { ...bounds },
    cols: v1Manifest.cols,
    rows: v1Manifest.rows,
    layers: layerMaps,
  }

  const teletextPages: UvoxTeletextPage[] = [{
    page: 100,
    title: `uCode Export: ${v1Manifest.gridId}`,
    date: new Date(v1Manifest.createdAt).toISOString().slice(0, 10),
    header: `uCode Export ${v1Manifest.gridId}`,
    content: [
      `Grid: ${v1Manifest.gridId}`,
      `Size: ${v1Manifest.cols}x${v1Manifest.rows}`,
      `Cells: ${v1Manifest.cells.length}`,
      `Layers: ${layerMaps.length}`,
      'Migrated from uvox/1.0',
    ],
    fasttext: [
      { color: 'red', label: 'Main', page: 100 },
      { color: 'green', label: 'Info', page: 101 },
    ],
  }]

  const provenance: UvoxProvenance = {
    exportedBy: '@udos/gridcore (migrated from uvox/1.0)',
    ...(options.ucode1Commit !== undefined ? { ucode1Commit: options.ucode1Commit } : {}),
    ...(options.gridcoreVersion !== undefined ? { gridcoreVersion: options.gridcoreVersion } : {}),
    ...(options.sourceChecksums !== undefined ? { sourceChecksums: options.sourceChecksums } : {}),
    migratedFrom: 'uvox/1.0',
  }

  return {
    format: UVOX_V2_FORMAT,
    specVersion: UVOX_V2_SPEC_VERSION,
    exportId: options.exportId ?? `migrated-${v1Manifest.gridId}`,
    createdAt: options.createdAt ?? new Date().toISOString(),
    sourceVersion: options.sourceVersion,
    lattice: uvoxLattice(),
    geography,
    provenance,
    sourceMaps: [sourceMap],
    layerMaps,
    gridLayers: [],
    sprites: [],
    bobs: [],
    bobPlacements: [],
    teletextPages,
    interactionRegions: [],
    behaviorRefs: [],
    stateRefs: [],
    assets: [],
  }
}

/** Validate `uvox/1.0` manifest structure. */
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

/** Parse `uvox/1.0` JSON string, or null when it is not one. */
export function parseUvoxV1(json: string): UvoxV1Manifest | null {
  try {
    const parsed = JSON.parse(json)
    return isUvoxV1Manifest(parsed) ? parsed : null
  } catch {
    return null
  }
}
