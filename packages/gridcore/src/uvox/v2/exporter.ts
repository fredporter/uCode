/**
 * uvox/2 exporter — GridCore → uvox/2 manifest (Sprint 4, S4-2).
 *
 * Lattice-first: the manifest's `lattice` block derives from
 * `coordinates/dot` + `layers/layer-grid` (never restated numbers), and
 * every layer states its register. Frozen rule: exporting the same state
 * twice yields identical fields except `exportId`/`createdAt`, and
 * `sourceChecksums` is computed when the caller does not supply it.
 */

import { createHash, randomUUID } from 'node:crypto'
import type { LayerMap } from '../../seeds/layer-map'
import type { BobBlitter } from '../../coordinates/bob'
import type { TeletextSurface, TeletextPage } from '../../teletext/teletext-surface'
import type { GridRegion } from '../../interaction/regions'
import type { ElevationRaster } from '../../world/elevation'
import type { ComposedLayer } from '../../layers/LayerComposer'
import type { CharacterCatalogueEntry } from '../../characters/catalogue'
import { DOT_PX, SUPER_CELL } from '../../coordinates/dot'
import { LAYER_GRID, LAYER_DOTS } from '../../layers/layer-grid'
import { WORLD_LEVEL_STEP, FIRST_SURFACE_LEVEL } from '../../world/levels'
import { latticeRegisterDots, type LatticeRegister } from '../../lattice/lattice'
import type {
  UvoxV2Manifest,
  UvoxLattice,
  UvoxGeography,
  UvoxProvenance,
  UvoxSourceMap,
  UvoxLayerMap,
  UvoxGridLayer,
  UvoxSprite,
  UvoxBob,
  UvoxBobPlacement,
  UvoxTeletextPage,
  UvoxInteractionRegion,
  UvoxBehaviorRef,
  UvoxStateRef,
  UvoxAssetRef,
  UvoxElevationMetadata,
} from './types'
import {
  bobDefinitionToUvox,
  composedLayerToUvox,
  gridRegionToUvox,
  layerMapToUvox,
  teletextPageToUvox,
} from './types'

export interface ExportUvoxV2Options {
  /** Unique export identifier (generated if not provided). */
  exportId?: string
  /** ISO timestamp override — exports/tests pin this for determinism. */
  createdAt?: string
  /** Source uCode 1 version. */
  sourceVersion: string
  /** uCode 1 commit hash. */
  ucode1Commit?: string
  /** GridCore version. */
  gridcoreVersion?: string
  /** Source layer maps; identity is kept so layer ids cannot collide. */
  layerMaps?: LayerMap[]
  /** Layer-composer layers (dense buffer model), each with a register. */
  gridLayers?: Array<{ layer: ComposedLayer; register: LatticeRegister }>
  /** Sprite definitions. */
  sprites?: UvoxSprite[]
  /** BOB blitter: definitions *and* live placements are exported. */
  bobBlitter?: BobBlitter
  /** BOB definitions supplied directly (no blitter instance). */
  bobs?: UvoxBob[]
  /** Teletext pages to export. */
  teletextPages?: TeletextPage[]
  /** Teletext surface: its current page is exported when pages are not given. */
  teletextSurface?: TeletextSurface
  /** Interaction regions (bounds are free lattice rectangles in dots). */
  interactionRegions?: GridRegion[]
  /** Declarative behavior contracts, referenced by id. */
  behaviorRefs?: UvoxBehaviorRef[]
  /** Semantic state references. */
  stateRefs?: UvoxStateRef[]
  /** Character-catalogue entries referenced by sprites/layers. */
  assets?: CharacterCatalogueEntry[]
  /** Elevation raster: only its metadata travels; samples live in layer `z`. */
  elevationRaster?: ElevationRaster
  /** `ANCHOR:SPACE:L{level}-{uid}` placement of the export. */
  placeRef?: string
  /** Source checksums for provenance (computed over the manifest when omitted). */
  sourceChecksums?: Record<string, string>
}

/** The lattice block, derived from the authorities — never restated numbers. */
export function uvoxLattice(): UvoxLattice {
  return {
    dotPx: DOT_PX,
    registers: {
      square: (() => { const d = latticeRegisterDots('square'); return { dotsW: d.w, dotsH: d.h } })(),
      reading: (() => { const d = latticeRegisterDots('reading'); return { dotsW: d.w, dotsH: d.h } })(),
    },
    superCell: { dotsW: SUPER_CELL.dotsW, dotsH: SUPER_CELL.dotsH, pxW: SUPER_CELL.pxW, pxH: SUPER_CELL.pxH },
    layerGrid: { subCols: LAYER_GRID.cols, subRows: LAYER_GRID.rows, dotsCols: LAYER_DOTS.cols, dotsRows: LAYER_DOTS.rows },
  }
}

/** SHA-256 hex over a string (node:crypto). */
function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex')
}

function checksumOf(manifestFields: Record<string, unknown>): Record<string, string> {
  return { 'uvox/2': sha256Hex(JSON.stringify(manifestFields)) }
}

function assetRefOf(entry: CharacterCatalogueEntry): UvoxAssetRef {
  return {
    id: entry.id,
    kind: entry.kind,
    label: entry.label,
    registers: [...entry.registers] as LatticeRegister[],
    provenance: entry.provenance,
    license: entry.license,
    rendering: entry.rendering,
    ...(entry.bitmapId !== undefined ? { bitmapId: entry.bitmapId } : {}),
  }
}

/**
 * Export GridCore data to a `uvox/2` manifest.
 *
 * Deterministic apart from `exportId`/`createdAt` (both pinnable): identical
 * input state yields identical fields, and `provenance.sourceChecksums`
 * defaults to a SHA-256 over the manifest body.
 */
export function exportUvoxV2(options: ExportUvoxV2Options): UvoxV2Manifest {
  const {
    exportId = randomUUID(),
    createdAt = new Date().toISOString(),
    sourceVersion,
    ucode1Commit,
    gridcoreVersion,
    layerMaps = [],
    gridLayers = [],
    sprites = [],
    bobBlitter,
    bobs,
    teletextPages,
    teletextSurface,
    interactionRegions = [],
    behaviorRefs = [],
    stateRefs = [],
    assets = [],
    elevationRaster,
    placeRef,
    sourceChecksums,
  } = options

  const sourceMaps: UvoxSourceMap[] = layerMaps.map((map, index) => {
    const exported = layerMapToUvox(map)
    // Duplicate layer ids inside one source map are refused, not merged.
    const seen = new Set<string>()
    for (const layer of exported.layers) {
      if (seen.has(layer.id)) {
        throw new Error(`uvox/2 export: duplicate layer id ${JSON.stringify(layer.id)} in source map ${JSON.stringify(exported.id)}`)
      }
      seen.add(layer.id)
    }
    void index
    return exported
  })
  const flatLayerMaps: UvoxLayerMap[] = sourceMaps.flatMap(map => map.layers)

  const wireGridLayers: UvoxGridLayer[] = gridLayers.map(({ layer, register }) =>
    composedLayerToUvox(layer, register),
  )

  const placements: UvoxBobPlacement[] = bobBlitter
    ? bobBlitter.listInstances().map(inst => ({
        bobId: inst.id,
        xDots: inst.x,
        yDots: inst.y,
        ...(inst.vx !== 0 ? { vxDotsPerStep: inst.vx } : {}),
        ...(inst.vy !== 0 ? { vyDotsPerStep: inst.vy } : {}),
        frame: inst.activeFrame,
        visible: inst.visible,
        ...(inst.zIndex !== 0 ? { zIndex: inst.zIndex } : {}),
        ...(inst.collisionBox !== undefined
          ? { collisionBox: { x: inst.collisionBox.x, y: inst.collisionBox.y, width: inst.collisionBox.w, height: inst.collisionBox.h } }
          : {}),
      }))
    : []
  const wireBobs: UvoxBob[] = bobs ?? (bobBlitter
    ? [...new Map(
        bobBlitter.listInstances().map(inst => [String(inst.def.id), bobDefinitionToUvox(inst.def)]),
      ).values()]
    : [])

  const pages: TeletextPage[] = teletextPages ?? (teletextSurface?.getCurrentPage() ? [teletextSurface.getCurrentPage()!] : [])
  const wirePages: UvoxTeletextPage[] = pages.map(page => {
    const wire = teletextPageToUvox(page)
    if (teletextSurface) {
      wire.profile = teletextSurface.profile
      wire.cols = teletextSurface.cols
      wire.rows = teletextSurface.rows
    }
    return wire
  })

  const firstMap = layerMaps[0]
  const geography: UvoxGeography = {
    projection: firstMap?.projection ?? 'equirectangular',
    bounds: firstMap ? { ...firstMap.bounds } : { latMin: -90, latMax: 90, lonMin: -180, lonMax: 180 },
    layerGrid: { cols: LAYER_GRID.cols, rows: LAYER_GRID.rows },
    worldLevelStep: WORLD_LEVEL_STEP,
    firstSurfaceLevel: FIRST_SURFACE_LEVEL,
    ...(placeRef !== undefined ? { placeRef } : {}),
  }

  const elevation: UvoxElevationMetadata | undefined = elevationRaster
    ? {
        format: elevationRaster.format,
        bounds: { ...elevationRaster.bounds },
        resolutionDeg: elevationRaster.resolutionDeg,
        vertical: { ...elevationRaster.vertical },
        samples: elevationRaster.samples.length,
        provenance: { ...elevationRaster.provenance },
      }
    : undefined

  const body = {
    format: 'uvox/2' as const,
    specVersion: 1 as const,
    exportId,
    createdAt,
    sourceVersion,
    lattice: uvoxLattice(),
    geography,
    sourceMaps,
    layerMaps: flatLayerMaps,
    gridLayers: wireGridLayers,
    sprites,
    bobs: wireBobs,
    bobPlacements: placements,
    teletextPages: wirePages,
    interactionRegions: interactionRegions.map(gridRegionToUvox),
    behaviorRefs,
    stateRefs,
    assets: assets.map(assetRefOf),
    ...(elevation !== undefined ? { elevation } : {}),
  }

  const provenance: UvoxProvenance = {
    exportedBy: '@udos/gridcore',
    ...(ucode1Commit !== undefined ? { ucode1Commit } : {}),
    ...(gridcoreVersion !== undefined ? { gridcoreVersion } : {}),
    sourceChecksums: sourceChecksums ?? checksumOf(body),
  }

  return { ...body, provenance }
}

/** Serialize `uvox/2` manifest to a JSON string (2-space, stable key order). */
export function serializeUvoxV2(manifest: UvoxV2Manifest): string {
  return JSON.stringify(manifest, null, 2)
}

/** Write `uvox/2` manifest to a file (parent directories created). */
export async function writeUvoxV2(manifest: UvoxV2Manifest, outputPath: string): Promise<void> {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const path = await import('node:path')
  const resolved = path.resolve(outputPath)
  await mkdir(path.dirname(resolved), { recursive: true })
  await writeFile(resolved, serializeUvoxV2(manifest), 'utf-8')
}
