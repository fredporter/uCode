/**
 * uvox/2 — Universal Voxel Exchange Format v2 (GridCore internal types).
 *
 * Frozen contract for uCode 1 → uCode 2 handoff.
 * These types mirror uCode2/src/uvox/v2/types.ts but use GridCore internal types.
 */

import type { LayerMap, LayerMapLayer, LayerMapCell, LayerMapBounds } from '../../seeds/layer-map'
import type { BobDefinition, BobFrame } from '../../coordinates/bob'
import type { TeletextPage, FastTextLink } from '../../teletext'
import type { GridRegion, GridRegionRole, LatticeRect } from '../../interaction/regions'
import type { ElevationRaster } from '../../world/elevation'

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
  teletextPages: UvoxTeletextPage[]
  interactionRegions: UvoxInteractionRegion[]
  behaviorRefs: UvoxBehaviorRef[]
}

export interface UvoxGeography {
  projection: string
  bounds: LayerMapBounds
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

export type UvoxGridRegionRole = GridRegionRole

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
  | { type: string; [key: string]: unknown } // Allow custom actions

export interface UvoxBehaviorRef {
  ref: string
  type: string
  description?: string
  params?: Record<string, unknown>
  appliesTo?: { layerMapId: string; col: number; row: number }[]
}

/** Convert GridCore LayerMap to UvoxLayerMap. */
export function layerMapToUvox(layerMap: LayerMap): UvoxLayerMap[] {
  return layerMap.layers.map(layer => ({
    id: layer.id,
    name: layer.name,
    colour: layer.colour,
    visible: layer.visible ?? true,
    opacity: layer.opacity ?? 1,
    blendMode: layer.blendMode ?? 'normal',
    cells: layer.cells.map(cell => ({
      col: cell.col,
      row: cell.row,
      pattern: cell.pattern,
      char: cell.char,
      fg: cell.fg,
      bg: cell.bg,
      z: cell.z,
    })),
  }))
}

/** Convert GridCore BobDefinition to UvoxBob. */
export function bobDefinitionToUvox(bob: BobDefinition): UvoxBob {
  return {
    id: bob.id,
    name: bob.name,
    widthDots: bob.widthDots,
    heightDots: bob.heightDots,
    frames: bob.frames.map(frame => ({
      widthDots: frame.widthDots,
      heightDots: frame.heightDots,
      dots: Array.from(frame.dots),
      durationMs: frame.durationMs,
    })),
    transparentIndex: bob.transparentIndex,
    hotspot: bob.hotspot,
  }
}

/** Convert GridCore TeletextPage to UvoxTeletextPage. */
export function teletextPageToUvox(page: TeletextPage): UvoxTeletextPage {
  return {
    page: page.page,
    title: page.title,
    date: page.date,
    header: page.header,
    content: page.content,
    fasttext: page.fasttext.map(link => ({
      color: link.color,
      label: link.label,
      page: link.page,
    })),
    subpage: page.subpage,
    flags: page.flags,
  }
}

/** Convert GridCore GridRegion to UvoxInteractionRegion. */
export function gridRegionToUvox(region: GridRegion): UvoxInteractionRegion {
  const action = region.action as any
  return {
    id: region.id,
    bounds: {
      x: region.bounds.x,
      y: region.bounds.y,
      width: region.bounds.width,
      height: region.bounds.height,
    },
    action: {
      type: action.type,
      ...Object.fromEntries(Object.entries(action).filter(([k]) => k !== 'type')),
    },
    label: region.label,
    role: region.role,
    disabled: region.disabled,
    selected: region.selected,
    focusOrder: region.focusOrder,
    zIndex: region.zIndex,
  }
}