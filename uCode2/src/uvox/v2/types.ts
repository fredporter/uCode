/**
 * uvox/2 — Universal Voxel Exchange Format v2.
 *
 * Frozen contract for uCode 1 → uCode 2 handoff.
 * Carries layer maps, sprites, BOBs, Teletext pages, interaction regions,
 * elevation, provenance, geography, and behavior/state refs.
 *
 * @see docs/UCODE_DELIVERY_SPRINTS_2026.md — Sprint 11
 */

// Re-export GridCore types we depend on
export type {
  LayerMap,
  LayerMapLayer,
  LayerMapCell,
  LayerMapBounds,
} from '@udos/gridcore/seeds/layer-map'

export type {
  BobDefinition,
  BobFrame,
  BobInstance,
} from '@udos/gridcore/coordinates/bob'

export type {
  TeletextPage,
  FastTextLink,
} from '@udos/gridcore/teletext'

export type {
  GridRegion,
  GridRegionRole,
  LatticeRect,
} from '@udos/gridcore/interaction/regions'

export type { ElevationRaster } from '@udos/gridcore/world/elevation'

// ──────────────────────────────────────────────────────────────────────
// Core uvox/2 Types
// ──────────────────────────────────────────────────────────────────────

export const UVOX_V2_FORMAT = 'uvox/2' as const

export interface UvoxV2Manifest {
  format: typeof UVOX_V2_FORMAT
  exportId: string
  createdAt: string
  sourceVersion: string
  geography: UvoxGeography
  provenance: UvoxProvenance
  layerMaps: UvoxLayerMap[]
  sprites: UvoxSprite[]
  bobs: UvoxBob[]
  bobPlacements: UvoxBobPlacement[]
  teletextPages: UvoxTeletextPage[]
  interactionRegions: UvoxInteractionRegion[]
  behaviorRefs: UvoxBehaviorRef[]
}

export interface UvoxGeography {
  projection: string
  bounds: {
    latMin: number
    latMax: number
    lonMin: number
    lonMax: number
  }
  layerGrid: { cols: number; rows: number }
  worldLevelStep: number
  firstSurfaceLevel: number
}

export interface UvoxProvenance {
  exportedBy: string
  ucode1Commit?: string
  gridcoreVersion?: string
  sourceChecksums?: Record<string, string>
}

export interface UvoxLayerMap {
  id: string
  name: string
  colour: number
  visible: boolean
  opacity: number
  blendMode: string
  cells: UvoxLayerMapCell[]
}

export interface UvoxLayerMapCell {
  col: number
  row: number
  pattern: number
  char?: string
  fg?: number
  bg?: number
  z?: number
  behaviorRef?: string
}

export interface UvoxSprite {
  id: string
  name: string
  width: number
  height: number
  frames: UvoxSpriteFrame[]
  fps?: number
}

export interface UvoxSpriteFrame {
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
  widthDots: number
  heightDots: number
  frames: UvoxBobFrame[]
  transparentIndex?: number
  hotspot?: { x: number; y: number }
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
  /** Additive Sprint 6a field: blit order, lower paints first. Absent = 0. */
  zIndex?: number
  collisionBox?: { x: number; y: number; width: number; height: number }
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
}

export interface UvoxFastTextLink {
  color: 'red' | 'green' | 'yellow' | 'cyan'
  label: string
  page: number
}

export interface UvoxInteractionRegion {
  id: string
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

export type UvoxGridRegionRole =
  | 'button'
  | 'link'
  | 'cell'
  | 'tool'
  | 'document'
  | 'graphics'

export type UvoxGridAction =
  | { type: 'activate'; targetId?: string }
  | { type: 'back' }
  | { type: 'move'; direction: 'up' | 'down' | 'left' | 'right'; amount?: number }
  | { type: 'select'; targetId?: string; extend?: boolean }
  | { type: 'paint'; targetId?: string }
  | { type: 'erase'; targetId?: string }
  | { type: 'pan'; dx: number; dy: number }
  | { type: 'zoom'; delta: number; anchor?: { x: number; y: number } }
  | { type: 'page'; delta?: number; page?: number }
  | { type: 'subpage'; delta: number }
  | { type: 'fasttext'; index: number }
  | { type: 'tool'; tool: string }
  | { type: 'context'; targetId?: string }
  | { type: 'drag'; phase: 'start' | 'move' | 'end'; at: { x: number; y: number } }
  | { type: 'input'; text: string }
  | { type: string; [key: string]: unknown }

export interface UvoxBehaviorRef {
  ref: string
  type: string
  description?: string
  params?: Record<string, unknown>
  appliesTo?: { layerMapId: string; col: number; row: number }[]
}