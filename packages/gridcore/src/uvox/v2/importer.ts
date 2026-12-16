/**
 * uvox/2 importer — manifest → GridCore state (Sprint 4, S4-3).
 *
 * The inverse of `./exporter`: `importUvoxV2(exportUvoxV2(state))` returns
 * the same layer maps, grid layers, BOB definitions/placements, teletext
 * pages and interaction regions (behavior/state/asset refs travel as data).
 */

import type { LayerMap, LayerMapLayer } from '../../seeds/layer-map'
import { BobBlitter, type BobDefinition } from '../../coordinates/bob'
import type { TeletextPage } from '../../teletext/teletext-surface'
import type { GridRegion } from '../../interaction/regions'
import type { ComposedLayer } from '../../layers/LayerComposer'
import { createBuffer, createBufferCell } from '../../buffer/cell'
import type {
  UvoxV2Manifest,
  UvoxSourceMap,
  UvoxLayerMap,
  UvoxBehaviorRef,
  UvoxStateRef,
  UvoxAssetRef,
  UvoxGridLayer,
} from './types'
import type { LatticeRegister } from '../../lattice/lattice'
import { validateUvoxV2 } from './validate'

export interface ImportedUvoxV2 {
  manifest: UvoxV2Manifest
  layerMaps: LayerMap[]
  gridLayers: Array<{ layer: ComposedLayer; register: LatticeRegister }>
  bobs: BobDefinition[]
  bobPlacements: UvoxV2Manifest['bobPlacements']
  teletextPages: TeletextPage[]
  interactionRegions: GridRegion[]
  behaviorRefs: UvoxBehaviorRef[]
  stateRefs: UvoxStateRef[]
  assets: UvoxAssetRef[]
}

function sourceMapToLayerMap(map: UvoxSourceMap): LayerMap {
  return {
    format: map.format,
    name: map.name,
    projection: map.projection,
    bounds: { ...map.bounds },
    cols: map.cols,
    rows: map.rows,
    layers: map.layers.map((layer: UvoxLayerMap): LayerMapLayer => ({
      id: layer.id,
      name: layer.name,
      colour: layer.colour,
      visible: layer.visible,
      opacity: layer.opacity,
      blendMode: layer.blendMode,
      ...(layer.locked !== undefined ? { locked: layer.locked } : {}),
      cells: layer.cells.map(cell => ({
        col: cell.col,
        row: cell.row,
        pattern: cell.pattern,
        ...(cell.char !== undefined ? { char: cell.char } : {}),
        ...(cell.fg !== undefined ? { fg: cell.fg } : {}),
        ...(cell.bg !== undefined ? { bg: cell.bg } : {}),
        ...(cell.z !== undefined ? { z: cell.z } : {}),
      })),
    })),
  }
}

function gridLayerToComposed(layer: UvoxGridLayer): ComposedLayer {
  const buffer = createBuffer(layer.cols, layer.rows)
  for (const cell of layer.cells) {
    buffer[cell.row][cell.col] = createBufferCell(
      cell.char,
      cell.fg,
      cell.bg,
      cell.bold ?? false,
      cell.blink,
      cell.mosaic !== undefined ? true : undefined,
      cell.dh,
      cell.width,
      cell.dw,
      cell.concealed,
    )
  }
  return {
    id: layer.id,
    name: layer.name,
    zIndex: layer.zIndex,
    visible: layer.visible,
    opacity: layer.opacity,
    blendMode: layer.blendMode,
    ...(layer.locked !== undefined ? { locked: layer.locked } : {}),
    buffer,
  }
}

/**
 * Import a `uvox/2` manifest. Throws with the validator's problems when the
 * manifest is invalid — a permissive importer would silently own bad data.
 */
export function importUvoxV2(manifest: unknown): ImportedUvoxV2 {
  const result = validateUvoxV2(manifest)
  if (!result.valid) {
    const detail = result.problems.map(p => `${p.path}: ${p.message}`).join('; ')
    throw new Error(`Invalid uvox/2 manifest: ${detail}`)
  }
  const m = manifest as UvoxV2Manifest
  const bobs: BobDefinition[] = m.bobs.map(bob => ({
    id: bob.id,
    ...(bob.name !== undefined ? { name: bob.name } : {}),
    widthDots: bob.widthDots,
    heightDots: bob.heightDots,
    frames: bob.frames.map(frame => ({
      widthDots: frame.widthDots,
      heightDots: frame.heightDots,
      dots: new Uint8Array(frame.dots),
      ...(frame.durationMs !== undefined ? { durationMs: frame.durationMs } : {}),
    })),
    ...(bob.transparentIndex !== undefined ? { transparentIndex: bob.transparentIndex } : {}),
    ...(bob.hotspot !== undefined ? { hotspot: { ...bob.hotspot } } : {}),
    ...(bob.bankId !== undefined ? { bankId: bob.bankId } : {}),
  }))
  const teletextPages: TeletextPage[] = m.teletextPages.map(page => ({
    page: page.page,
    title: page.title,
    ...(page.date !== undefined ? { date: page.date } : {}),
    header: page.header,
    content: [...page.content],
    fasttext: page.fasttext.map(link => ({ ...link })),
    ...(page.subpage !== undefined ? { subpage: page.subpage } : {}),
    ...(page.flags !== undefined ? { flags: { ...page.flags } } : {}),
  }))
  return {
    manifest: m,
    layerMaps: m.sourceMaps.map(sourceMapToLayerMap),
    gridLayers: m.gridLayers.map(layer => ({ layer: gridLayerToComposed(layer), register: layer.register })),
    bobs,
    bobPlacements: m.bobPlacements,
    teletextPages,
    interactionRegions: m.interactionRegions.map(region => ({
      id: region.id,
      bounds: { ...region.bounds },
      action: region.action,
      label: region.label,
      role: region.role,
      ...(region.disabled !== undefined ? { disabled: region.disabled } : {}),
      ...(region.selected !== undefined ? { selected: region.selected } : {}),
      ...(region.focusOrder !== undefined ? { focusOrder: region.focusOrder } : {}),
      ...(region.zIndex !== undefined ? { zIndex: region.zIndex } : {}),
    })),
    behaviorRefs: m.behaviorRefs,
    stateRefs: m.stateRefs,
    assets: m.assets,
  }
}

/**
 * Rebuild a `BobBlitter` from imported definitions + placements.
 * Placements beyond the definition's frames wrap (runtime `bob()` rule).
 */
export function bobBlitterFromUvox(imported: ImportedUvoxV2): BobBlitter {
  const blitter = new BobBlitter()
  // Sprint 6a: re-register banks so bank-tagged definitions validate.
  const bankIds = new Set(imported.bobs.flatMap(b => (b.bankId !== undefined ? [b.bankId] : [])))
  for (const bankId of bankIds) {
    blitter.defineBank({
      id: bankId,
      version: 1,
      definitions: imported.bobs.filter(b => b.bankId === bankId),
    })
  }
  for (const def of imported.bobs) {
    if (def.bankId === undefined) blitter.defineBob(def)
  }
  for (const placement of imported.bobPlacements) {
    const inst = blitter.bob(
      placement.bobId,
      placement.xDots,
      placement.yDots,
      placement.frame,
      placement.zIndex !== undefined ? { zIndex: placement.zIndex } : undefined,
    )
    if (placement.vxDotsPerStep !== undefined) inst.vx = placement.vxDotsPerStep
    if (placement.vyDotsPerStep !== undefined) inst.vy = placement.vyDotsPerStep
    if (placement.collisionBox !== undefined) {
      inst.collisionBox = { x: placement.collisionBox.x, y: placement.collisionBox.y, w: placement.collisionBox.width, h: placement.collisionBox.height }
    }
    if (!placement.visible) blitter.bobOff(placement.bobId)
  }
  return blitter
}

/** Parse + validate + import a JSON string. */
export function parseUvoxV2(json: string): ImportedUvoxV2 {
  let parsed: unknown
  try { parsed = JSON.parse(json) } catch (err) { throw new Error(`Invalid uvox/2 JSON: ${err instanceof Error ? err.message : String(err)}`) }
  return importUvoxV2(parsed)
}

/** Display character for a mosaic pattern (convenience re-export). */
export { patternToChar } from '../../seeds/render-seed'
