/**
 * uvox/2 Exporter — GridCore → uvox/2 JSON.
 *
 * Frozen uCode 1 contract: exports layer maps, sprites, BOBs, Teletext pages,
 * interaction regions, elevation, provenance, geography, behavior refs.
 */

import { randomUUID } from 'node:crypto'
import type { Grid } from '../../geometry/grid'
import type { LayerMap } from '../../seeds/layer-map'
import type { BobBlitter } from '../../coordinates/bob'
import type { TeletextSurface } from '../../teletext/teletext-surface'
import type { GridRegion } from '../../interaction/regions'
import type { ElevationRaster } from '../../world/elevation'
import { LAYER_GRID } from '../../layers/layer-grid'
import { WORLD_LEVEL_STEP, FIRST_SURFACE_LEVEL } from '../../world/levels'
import type {
  UvoxV2Manifest,
  UvoxGeography,
  UvoxProvenance,
  UvoxLayerMap,
  UvoxSprite,
  UvoxBob,
  UvoxTeletextPage,
  UvoxInteractionRegion,
  UvoxBehaviorRef,
} from './types'

export interface ExportUvoxV2Options {
  /** Unique export identifier (generated if not provided). */
  exportId?: string
  /** Source uCode 1 version. */
  sourceVersion: string
  /** uCode 1 commit hash. */
  ucode1Commit?: string
  /** GridCore version. */
  gridcoreVersion?: string
  /** Layer maps to export. */
  layerMaps: LayerMap[]
  /** Sprite definitions (from sprite system). */
  sprites?: UvoxSprite[]
  /** BOB blitter instance. */
  bobBlitter?: BobBlitter
  /** Teletext surface instance. */
  teletextSurface?: TeletextSurface
  /** Interaction regions. */
  interactionRegions?: GridRegion[]
  /** Behavior references. */
  behaviorRefs?: UvoxBehaviorRef[]
  /** Elevation raster for geography. */
  elevationRaster?: ElevationRaster
  /** Source checksums for provenance. */
  sourceChecksums?: Record<string, string>
}

/**
 * Export GridCore data to uvox/2 manifest.
 */
export function exportUvoxV2(options: ExportUvoxV2Options): UvoxV2Manifest {
  const {
    exportId = randomUUID(),
    sourceVersion,
    ucode1Commit,
    gridcoreVersion,
    layerMaps,
    sprites = [],
    bobBlitter,
    teletextSurface,
    interactionRegions = [],
    behaviorRefs = [],
    elevationRaster,
    sourceChecksums = {},
  } = options

  // Build geography from first layer map
  const firstMap = layerMaps[0]
  const geography: UvoxGeography = {
    projection: firstMap?.projection ?? 'equirectangular',
    bounds: firstMap?.bounds ?? { latMin: -90, latMax: 90, lonMin: -180, lonMax: 180 },
    layerGrid: { cols: LAYER_GRID.cols, rows: LAYER_GRID.rows },
    worldLevelStep: WORLD_LEVEL_STEP,
    firstSurfaceLevel: FIRST_SURFACE_LEVEL,
  }

  const provenance: UvoxProvenance = {
    exportedBy: '@udos/gridcore',
    ucode1Commit,
    gridcoreVersion,
    sourceChecksums,
  }

  // Convert layer maps
  const uvoxLayerMaps: UvoxLayerMap[] = layerMaps.flatMap(map =>
    map.layers.map(layer => ({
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
  )

  // Convert BOBs
  const uvoxBobs: UvoxBob[] = bobBlitter
    ? Array.from(bobBlitter.listInstances()).map(inst => ({
        id: inst.id,
        name: inst.def.name,
        widthDots: inst.def.widthDots,
        heightDots: inst.def.heightDots,
        frames: inst.def.frames.map(frame => ({
          widthDots: frame.widthDots,
          heightDots: frame.heightDots,
          dots: Array.from(frame.dots),
          durationMs: frame.durationMs,
        })),
        transparentIndex: inst.def.transparentIndex,
        hotspot: inst.def.hotspot,
      }))
    : []

  // Convert Teletext pages
  const uvoxTeletextPages: UvoxTeletextPage[] = teletextSurface
    ? [teletextPageToUvox(teletextSurface.getCurrentPage()!)].filter(Boolean) as UvoxTeletextPage[]
    : []

  // Convert interaction regions
  const uvoxInteractionRegions: UvoxInteractionRegion[] = interactionRegions.map(region => {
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
  })

  return {
    format: 'uvox/2',
    exportId,
    createdAt: new Date().toISOString(),
    sourceVersion,
    geography,
    provenance,
    layerMaps: uvoxLayerMaps,
    sprites,
    bobs: uvoxBobs,
    teletextPages: uvoxTeletextPages,
    interactionRegions: uvoxInteractionRegions,
    behaviorRefs,
  }
}

/** Serialize uvox/2 manifest to JSON string. */
export function serializeUvoxV2(manifest: UvoxV2Manifest): string {
  return JSON.stringify(manifest, null, 2)
}

/** Write uvox/2 manifest to file. */
export async function writeUvoxV2(manifest: UvoxV2Manifest, outputPath: string): Promise<void> {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const path = await import('node:path')

  const resolved = path.resolve(outputPath)
  await mkdir(path.dirname(resolved), { recursive: true })
  await writeFile(resolved, serializeUvoxV2(manifest), 'utf-8')
}

// Helper: convert TeletextPage to UvoxTeletextPage
function teletextPageToUvox(page: any): UvoxTeletextPage | null {
  if (!page) return null
  return {
    page: page.page,
    title: page.title,
    date: page.date,
    header: page.header,
    content: page.content,
    fasttext: page.fasttext?.map((link: any) => ({
      color: link.color,
      label: link.label,
      page: link.page,
    })) ?? [],
    subpage: page.subpage,
    flags: page.flags,
  }
}