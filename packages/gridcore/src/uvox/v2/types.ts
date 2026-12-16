/**
 * uvox/2 — Universal Voxel Exchange Format v2 (GridCore types).
 *
 * The frozen uCode 1 → uCode 2 handoff contract (Sprint 4). Locked rules
 * (`docs/UCODE_ARCHITECTURE.md` "Interchange rule"; full spec in
 * `docs/UVOX_V2_SPEC.md`):
 *
 * - Every model derives from the lattice (`./lattice` in uvox terms: `dotPx`,
 *   square 2×2-dot register, reading 3×5-dot register, super-cell, the pinned
 *   80×96 layer grid). A manifest states its lattice; a validator refuses one
 *   that disagrees with GridCore's.
 * - Layer maps keep their source identity (`sourceMapId`) so mixed
 *   square/reading layers round-trip without id collisions; grid-composer
 *   layers travel as `gridLayers` with their own register.
 * - Sprites/BOBs are free lattice rectangles (dot coordinates); BOB
 *   placements carry live position/frame state, definitions carry frames.
 * - Behavior is referenced, never embedded: `behaviorRefs`/`stateRefs` name
 *   declarative contracts uCode 2 consumes without executing uCode 1 code.
 * - `uvox/1.0` stays readable and migrates explicitly (`./migrate`).
 */

import type { LayerMap, LayerMapLayer, LayerMapBounds } from '../../seeds/layer-map'
import type { BobDefinition } from '../../coordinates/bob'
import type { TeletextPage } from '../../teletext/teletext-surface'
import type { TeletextProfile } from '../../teletext/page'
import type { GridAction } from '../../interaction/actions'
import type { GridRegion, GridRegionRole, LatticeRect } from '../../interaction/regions'
import type { BlendMode, ComposedLayer } from '../../layers/LayerComposer'
import { encodeGridBuffer, type EncodedGridCell } from '../../layers/LayerComposer'
import type { LatticeRegister } from '../../lattice/lattice'
import type { CharacterAssetKind } from '../../characters/types'
import { charToPattern } from '../../seeds/render-seed'

/** Wire format name. A manifest's `format` field is exactly this string. */
export const UVOX_V2_FORMAT = 'uvox/2' as const

/** Schema revision of the `uvox/2` field set. Bump only with a spec change. */
export const UVOX_V2_SPEC_VERSION = 1 as const

export interface UvoxV2Manifest {
  format: typeof UVOX_V2_FORMAT
  specVersion: typeof UVOX_V2_SPEC_VERSION
  exportId: string
  createdAt: string
  sourceVersion: string
  lattice: UvoxLattice
  geography: UvoxGeography
  provenance: UvoxProvenance
  /** Source layer-map documents, kept whole so ids cannot collide across maps. */
  sourceMaps: UvoxSourceMap[]
  /** Flattened view of every source-map layer (kept for existing consumers). */
  layerMaps: UvoxLayerMap[]
  /** Layer-composer layers (buffer model), each with its own register. */
  gridLayers: UvoxGridLayer[]
  sprites: UvoxSprite[]
  bobs: UvoxBob[]
  bobPlacements: UvoxBobPlacement[]
  teletextPages: UvoxTeletextPage[]
  interactionRegions: UvoxInteractionRegion[]
  behaviorRefs: UvoxBehaviorRef[]
  stateRefs: UvoxStateRef[]
  assets: UvoxAssetRef[]
  elevation?: UvoxElevationMetadata
}

/** The lattice block: every measure here is derived, never restated locally. */
export interface UvoxLattice {
  dotPx: number
  registers: Record<LatticeRegister, { dotsW: number; dotsH: number }>
  superCell: { dotsW: number; dotsH: number; pxW: number; pxH: number }
  layerGrid: { subCols: number; subRows: number; dotsCols: number; dotsRows: number }
}

export interface UvoxGeography {
  projection: string
  bounds: LayerMapBounds
  /** The pinned layer canvas in mosaic sub-cells (80×96). */
  layerGrid: { cols: number; rows: number }
  worldLevelStep: number
  firstSurfaceLevel: number
  /** `ANCHOR:SPACE:L{level}-{uid}` place reference, when the export is placed. */
  placeRef?: string
}

export interface UvoxProvenance {
  exportedBy: string
  ucode1Commit?: string
  gridcoreVersion?: string
  sourceChecksums?: Record<string, string>
  /** Set only on manifests produced by the uvox/1.0 migration. */
  migratedFrom?: 'uvox/1.0'
}

/** A catalogue/asset reference carried by the export (provenance travels with it). */
export interface UvoxAssetRef {
  id: string
  kind: CharacterAssetKind
  label?: string
  registers: LatticeRegister[]
  provenance: string
  license: string
  rendering?: 'font-atlas' | 'procedural' | 'deterministic-bitmap' | 'platform-fallback'
  bitmapId?: string
}

/** One layer-map document as exported: identity, geography and layers together. */
export interface UvoxSourceMap {
  id: string
  name: string
  format: string
  projection: string
  bounds: LayerMapBounds
  cols: number
  rows: number
  layers: UvoxLayerMap[]
}

export interface UvoxLayerMap {
  /** Owning source map; layer ids are only unique inside it. */
  sourceMapId: string
  id: string
  name: string
  colour: number
  zIndex?: number
  /** The register this layer's cells are drawn in (square 2×2 / reading 3×5 dots). */
  register: LatticeRegister
  visible: boolean
  opacity: number
  blendMode: BlendMode
  locked?: boolean
  cells: UvoxLayerMapCell[]
}

export interface UvoxLayerMapCell {
  col: number
  row: number
  /** 6-bit sextant pattern (0–63); 0 = empty/transparent sub-cell. */
  pattern: number
  char?: string
  fg?: number
  bg?: number
  /** Elevation in metres; absent means unsurveyed, never sea level. */
  z?: number
  behaviorRef?: string
}

/** A layer-composer layer in interchange form: dense cells, explicit register. */
export interface UvoxGridLayer {
  id: string
  name: string
  zIndex: number
  register: LatticeRegister
  visible: boolean
  opacity: number
  blendMode: BlendMode
  locked?: boolean
  cols: number
  rows: number
  cells: UvoxGridCell[]
}

export interface UvoxGridCell {
  col: number
  row: number
  char: string
  fg: number
  bg: number
  bold?: boolean
  blink?: boolean
  dh?: 'top' | 'bottom'
  /**
   * Additive field (specVersion stays 1): double-width glyph half.
   * Absent means single-width.
   */
  dw?: 'left' | 'right'
  /** Sextant pattern 0–63 when the cell is mosaic graphics. */
  mosaic?: number
  width?: number
  /** Additive field (specVersion stays 1): teletext CONCEAL. Absent = revealed. */
  concealed?: boolean
  behaviorRef?: string
}

export interface UvoxSprite {
  id: string
  name: string
  /** Free lattice rectangle: width/height in dots (1 dot = 4px). */
  widthDots: number
  heightDots: number
  register: LatticeRegister
  frames: UvoxSpriteFrame[]
  fps?: number
  assetRef?: string
}

export interface UvoxSpriteFrame {
  durationMs?: number
  cells: UvoxSpriteCell[]
}

export interface UvoxSpriteCell {
  col: number
  row: number
  char: string
  fg: number
  bg: number
}

export interface UvoxBob {
  id: string | number
  name?: string
  /** Free lattice rectangle: width/height in dots (1 dot = 4px). */
  widthDots: number
  heightDots: number
  frames: UvoxBobFrame[]
  transparentIndex?: number
  hotspot?: { x: number; y: number }
  assetRef?: string
  /**
   * Additive Sprint 6a field (specVersion stays 1): versioned sprite bank
   * this definition belongs to. Absent on pre-6a manifests.
   */
  bankId?: string | number
}

export interface UvoxBobFrame {
  widthDots: number
  heightDots: number
  dots: number[]
  durationMs?: number
}

/** Live placement of a BOB definition: position is lattice dots, frame is an index. */
export interface UvoxBobPlacement {
  bobId: string | number
  xDots: number
  yDots: number
  vxDotsPerStep?: number
  vyDotsPerStep?: number
  frame: number
  visible: boolean
  collisionBox?: { x: number; y: number; width: number; height: number }
  /**
   * Additive Sprint 6a field (specVersion stays 1): blit order — lower
   * paints first, ties keep placement order. Absent means 0.
   */
  zIndex?: number
}

export interface UvoxTeletextPage {
  page: number
  title: string
  date?: string
  header: string
  content: string[]
  fasttext: UvoxFastTextLink[]
  subpage?: number
  flags?: Record<string, boolean>
  /** Page geometry: `reading` = 74×25 modern default, `classic` = 40×25 MODE 7. */
  profile?: TeletextProfile
  cols?: number
  rows?: number
}

export interface UvoxFastTextLink {
  color: 'red' | 'green' | 'yellow' | 'cyan'
  label: string
  page: number
}

export interface UvoxInteractionRegion {
  id: string
  /** Free lattice rectangle in dots. */
  bounds: UvoxLatticeRect
  action: UvoxGridAction
  label: string
  role: UvoxGridRegionRole
  disabled?: boolean
  selected?: boolean
  focusOrder?: number
  zIndex?: number
}

export interface UvoxLatticeRect {
  x: number
  y: number
  width: number
  height: number
}

export type UvoxGridRegionRole = GridRegionRole

/** Wire action = the runtime `GridAction` union (`interaction/actions.ts`). */
export type UvoxGridAction = GridAction

/**
 * A declarative behavior contract, referenced by id — never embedded code.
 * uCode 2 implements the referenced behavior; uCode 1 does not ship logic in
 * the manifest. Cell-level references live on the cell (`behaviorRef`).
 */
export interface UvoxBehaviorRef {
  ref: string
  type: string
  description?: string
  params?: Record<string, unknown>
  appliesTo?: UvoxBehaviorTarget[]
}

export interface UvoxBehaviorTarget {
  /** Id of the source map, grid layer, sprite or BOB the target belongs to. */
  ownerId: string
  kind: 'layerMapCell' | 'gridLayerCell' | 'sprite' | 'bob' | 'layer'
  /** Required for cell targets. */
  col?: number
  row?: number
}

/**
 * A semantic state reference: stable runtime state uCode 2 may mirror
 * (Sprint 10's semantic export grows from this shape). Values stay JSON.
 */
export interface UvoxStateRef {
  ref: string
  kind: string
  label?: string
  value?: unknown
}

/** Elevation dataset metadata; the raster samples themselves live in layer `z`. */
export interface UvoxElevationMetadata {
  format: string
  bounds: LayerMapBounds
  resolutionDeg: number
  vertical: { minMetres: number; maxMetres: number }
  samples: number
  provenance: { source: string; licence: string; sha256?: string; retrieved?: string }
}

// ── Conversions ─────────────────────────────────────────────────────
//
// Internal → wire. Wire → internal lives in `./importer` (S4-3). Every
// converter defaults omitted rendering state to the runtime defaults so an
// exported omission and an imported default agree byte-for-byte.

function layerCellToUvox(cell: LayerMapLayer['cells'][number]): UvoxLayerMapCell {
  return {
    col: cell.col,
    row: cell.row,
    pattern: cell.pattern,
    ...(cell.char !== undefined ? { char: cell.char } : {}),
    ...(cell.fg !== undefined ? { fg: cell.fg } : {}),
    ...(cell.bg !== undefined ? { bg: cell.bg } : {}),
    ...(cell.z !== undefined ? { z: cell.z } : {}),
  }
}

/** Convert one source layer of a `LayerMap` to its wire form. */
export function layerOfMapToUvox(
  sourceMapId: string,
  layer: LayerMapLayer,
  opts: { zIndex?: number; register?: LatticeRegister } = {},
): UvoxLayerMap {
  return {
    sourceMapId,
    id: layer.id,
    name: layer.name,
    colour: layer.colour,
    ...(opts.zIndex !== undefined ? { zIndex: opts.zIndex } : {}),
    register: opts.register ?? 'reading',
    visible: layer.visible ?? true,
    opacity: layer.opacity ?? 1,
    blendMode: layer.blendMode ?? 'normal',
    ...(layer.locked !== undefined ? { locked: layer.locked } : {}),
    cells: layer.cells.map(layerCellToUvox),
  }
}

/**
 * Convert a whole `LayerMap` document, keeping its identity (`sourceMap.id`).
 * The derived id is `name/projection/bounds` joined deterministically —
 * exporting twice yields the same manifest fields (freeze rule).
 */
export function layerMapToUvox(map: LayerMap): UvoxSourceMap {
  const id = `${map.name}/${map.projection}/${map.bounds.lonMin},${map.bounds.latMin}`
  return {
    id,
    name: map.name,
    format: map.format,
    projection: map.projection,
    bounds: { ...map.bounds },
    cols: map.cols,
    rows: map.rows,
    layers: map.layers.map((layer, zIndex) => layerOfMapToUvox(id, layer, { zIndex })),
  }
}

/** Convert GridCore BobDefinition to UvoxBob. */
export function bobDefinitionToUvox(bob: BobDefinition): UvoxBob {
  return {
    id: bob.id,
    ...(bob.name !== undefined ? { name: bob.name } : {}),
    widthDots: bob.widthDots,
    heightDots: bob.heightDots,
    frames: bob.frames.map(frame => ({
      widthDots: frame.widthDots,
      heightDots: frame.heightDots,
      dots: Array.from(frame.dots),
      ...(frame.durationMs !== undefined ? { durationMs: frame.durationMs } : {}),
    })),
    ...(bob.transparentIndex !== undefined ? { transparentIndex: bob.transparentIndex } : {}),
    ...(bob.hotspot !== undefined ? { hotspot: { ...bob.hotspot } } : {}),
    ...(bob.bankId !== undefined ? { bankId: bob.bankId } : {}),
  }
}

/** Convert GridCore TeletextPage to UvoxTeletextPage. */
export function teletextPageToUvox(page: TeletextPage): UvoxTeletextPage {
  return {
    page: page.page,
    title: page.title,
    ...(page.date !== undefined ? { date: page.date } : {}),
    header: page.header,
    content: [...page.content],
    fasttext: page.fasttext.map(link => ({
      color: link.color,
      label: link.label,
      page: link.page,
    })),
    ...(page.subpage !== undefined ? { subpage: page.subpage } : {}),
    ...(page.flags !== undefined ? { flags: { ...page.flags } } : {}),
  }
}

/** Convert GridCore GridRegion to UvoxInteractionRegion (action is already wire JSON). */
export function gridRegionToUvox(region: GridRegion): UvoxInteractionRegion {
  return {
    id: region.id,
    bounds: { ...region.bounds },
    action: region.action,
    label: region.label,
    role: region.role,
    ...(region.disabled !== undefined ? { disabled: region.disabled } : {}),
    ...(region.selected !== undefined ? { selected: region.selected } : {}),
    ...(region.focusOrder !== undefined ? { focusOrder: region.focusOrder } : {}),
    ...(region.zIndex !== undefined ? { zIndex: region.zIndex } : {}),
  }
}

/**
 * Convert a layer-composer layer (dense buffer) to wire form.
 *
 * Only non-blank cells are stored; the importer pads blanks back. A cell is
 * blank when `char === ' '` and its decoded sextant pattern is empty — a
 * mosaic space still carries a pattern and must survive.
 */
export function composedLayerToUvox(layer: ComposedLayer, register: LatticeRegister): UvoxGridLayer {
  const encoded = encodeGridBuffer(layer.buffer)
  const cells: UvoxGridCell[] = []
  encoded.forEach((row, rowIndex) => {
    row.forEach((cell, colIndex) => {
      const pattern = cell.mosaic ? charToPattern(cell.c) : 0
      if (cell.c === ' ' && pattern === 0) return
      cells.push({
        col: colIndex,
        row: rowIndex,
        char: cell.c,
        fg: cell.f,
        bg: cell.b,
        ...(cell.bold ? { bold: true } : {}),
        ...(cell.blink ? { blink: true } : {}),
        ...(cell.dh ? { dh: cell.dh } : {}),
        ...(cell.dw ? { dw: cell.dw } : {}),
        ...(pattern !== 0 ? { mosaic: pattern } : cell.mosaic ? { mosaic: 0 } : {}),
        ...(cell.width !== undefined ? { width: cell.width } : {}),
        ...(cell.concealed ? { concealed: true } : {}),
      })
    })
  })
  const rows = layer.buffer.length
  return {
    id: layer.id,
    name: layer.name,
    zIndex: layer.zIndex,
    register,
    visible: layer.visible,
    opacity: layer.opacity,
    blendMode: layer.blendMode,
    ...(layer.locked !== undefined ? { locked: layer.locked } : {}),
    cols: rows > 0 ? layer.buffer[0].length : 0,
    rows,
    cells,
  }
}

/** Re-exported so exporter/migrator agree on the rect spelling. */
export type { LatticeRect }
