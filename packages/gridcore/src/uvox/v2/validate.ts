/**
 * uvox/2 validator — the freeze gate (Sprint 4, S4-3).
 *
 * A manifest is valid only when it derives from the lattice it states:
 * registers, super-cell and layer grid must match GridCore's authorities,
 * every cell must sit inside its source grid, ids must not collide, and
 * every behavior/state/asset reference must resolve. Caps mirror the
 * project loaders (`MAX_PROJECT_CELLS`, `MAX_PIXEL_ANIMATION_PIXELS`,
 * BOB budget) so a hostile manifest cannot allocate unbounded memory.
 */

import { DOT_PX, SUPER_CELL } from '../../coordinates/dot'
import { LAYER_GRID, LAYER_DOTS } from '../../layers/layer-grid'
import { WORLD_LEVEL_STEP, FIRST_SURFACE_LEVEL } from '../../world/levels'
import { MAX_PROJECT_CELLS } from '../../surface/project'
import { MAX_PIXEL_ANIMATION_PIXELS } from '../../pixel/pixel-animation'
import { isLatticeRegister } from '../../lattice/lattice'
import { UVOX_V2_FORMAT, UVOX_V2_SPEC_VERSION, type UvoxV2Manifest } from './types'
import { uvoxLattice } from './exporter'

export const MAX_UVOX_CELLS = MAX_PROJECT_CELLS
export const MAX_UVOX_SPRITE_DOTS = MAX_PIXEL_ANIMATION_PIXELS

export interface UvoxValidationProblem {
  path: string
  message: string
}

export interface UvoxValidationResult {
  valid: boolean
  problems: UvoxValidationProblem[]
}

type Rec = Record<string, unknown>

function isRec(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function problemsForLattice(m: Rec, out: UvoxValidationProblem[]): void {
  const expected = uvoxLattice()
  const lattice = m.lattice as Rec | undefined
  if (!isRec(lattice)) { out.push({ path: 'lattice', message: 'missing lattice block' }); return }
  const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  if (lattice.dotPx !== DOT_PX) out.push({ path: 'lattice.dotPx', message: `expected ${DOT_PX}, got ${String(lattice.dotPx)}` })
  if (!eq(lattice.registers, expected.registers)) out.push({ path: 'lattice.registers', message: 'registers must be square 2x2 and reading 3x5 dots' })
  if (!eq(lattice.superCell, expected.superCell)) out.push({ path: 'lattice.superCell', message: `expected ${SUPER_CELL.dotsW}x${SUPER_CELL.dotsH} dots, got ${JSON.stringify(lattice.superCell)}` })
  if (!eq(lattice.layerGrid, expected.layerGrid)) out.push({ path: 'lattice.layerGrid', message: `expected ${LAYER_GRID.cols}x${LAYER_GRID.rows} sub-cells / ${LAYER_DOTS.cols}x${LAYER_DOTS.rows} dots` })
}

function checkCell(cell: Rec, path: string, cols: number, rows: number, out: UvoxValidationProblem[], seen: Set<string>): void {
  const { col, row } = cell
  if (!Number.isInteger(col) || !Number.isInteger(row)) { out.push({ path, message: 'cell col/row must be integers' }); return }
  if ((col as number) < 0 || (col as number) >= cols || (row as number) < 0 || (row as number) >= rows) {
    out.push({ path, message: `cell ${col},${row} outside ${cols}x${rows} grid` })
  }
  const key = `${col},${row}`
  if (seen.has(key)) out.push({ path, message: `duplicate cell ${key}` })
  seen.add(key)
}

function checkGridLayer(layer: Rec, path: string, out: UvoxValidationProblem[]): void {
  if (!isLatticeRegister(layer.register)) out.push({ path: `${path}.register`, message: `register must be square|reading, got ${String(layer.register)}` })
  const cols = layer.cols as number; const rows = layer.rows as number
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols <= 0 || rows <= 0) { out.push({ path, message: 'grid layer needs positive integer cols/rows' }); return }
  if (cols * rows > MAX_UVOX_CELLS) out.push({ path, message: `grid layer exceeds ${MAX_UVOX_CELLS} cells` })
  const cells = Array.isArray(layer.cells) ? layer.cells : []
  const seen = new Set<string>()
  cells.forEach((c, i) => {
    if (!isRec(c)) { out.push({ path: `${path}.cells[${i}]`, message: 'cell must be an object' }); return }
    checkCell(c, `${path}.cells[${i}]`, cols, rows, out, seen)
    // Additive display flags: validate when present, absent stays valid
    // (pre-dw/concealed manifests).
    if (c.dw !== undefined && c.dw !== 'left' && c.dw !== 'right') {
      out.push({ path: `${path}.cells[${i}].dw`, message: "dw must be 'left' or 'right'" })
    }
    if (c.concealed !== undefined && typeof c.concealed !== 'boolean') {
      out.push({ path: `${path}.cells[${i}].concealed`, message: 'concealed must be a boolean' })
    }
  })
}

function checkInteractionRegion(region: Rec, path: string, out: UvoxValidationProblem[]): void {
  const b = region.bounds as Rec | undefined
  if (!isRec(b) || ![b.x, b.y, b.width, b.height].every(Number.isFinite) || (b.width as number) <= 0 || (b.height as number) <= 0) {
    out.push({ path: `${path}.bounds`, message: 'bounds must be a positive free lattice rectangle in dots' })
  }
  const a = region.action as Rec | undefined
  if (!isRec(a) || typeof a.type !== 'string' || !a.type) out.push({ path: `${path}.action`, message: 'action needs a type' })
}

function checkBob(bob: Rec, path: string, out: UvoxValidationProblem[]): void {
  if (!Number.isFinite(bob.widthDots) || !Number.isFinite(bob.heightDots) || (bob.widthDots as number) <= 0 || (bob.heightDots as number) <= 0) {
    out.push({ path, message: 'BOB needs positive widthDots/heightDots' }); return
  }
  // Sprint 6a additive: bankId, when present, is a non-empty string or a number.
  if (
    bob.bankId !== undefined &&
    !((typeof bob.bankId === 'string' && bob.bankId !== '') || typeof bob.bankId === 'number')
  ) {
    out.push({ path: `${path}.bankId`, message: 'bankId must be a non-empty string or a number' })
  }
  const frames = Array.isArray(bob.frames) ? bob.frames : []
  if (!frames.length) out.push({ path, message: 'BOB needs at least one frame' })
  frames.forEach((f, i) => {
    const fr = f as Rec
    const dots = Array.isArray(fr.dots) ? fr.dots : []
    const expected = (fr.widthDots as number) * (fr.heightDots as number)
    if (dots.length !== expected) out.push({ path: `${path}.frames[${i}]`, message: `frame dots ${dots.length} != ${expected}` })
    if (dots.length > MAX_UVOX_SPRITE_DOTS) out.push({ path: `${path}.frames[${i}]`, message: 'frame exceeds sprite dot budget' })
  })
}

/**
 * Validate an unknown value as a `uvox/2` manifest. Never throws.
 * Unknown extra fields are ignored (forward-compatible readers).
 */
export function validateUvoxV2(value: unknown): UvoxValidationResult {
  const problems: UvoxValidationProblem[] = []
  const push = (path: string, message: string) => problems.push({ path, message })
  if (!isRec(value)) return { valid: false, problems: [{ path: '$', message: 'manifest must be an object' }] }
  const m = value as Rec

  if (m.format !== UVOX_V2_FORMAT) push('format', `expected ${UVOX_V2_FORMAT}, got ${String(m.format)}`)
  if (m.specVersion !== UVOX_V2_SPEC_VERSION) push('specVersion', `expected ${UVOX_V2_SPEC_VERSION}, got ${String(m.specVersion)}`)
  if (typeof m.exportId !== 'string' || !m.exportId) push('exportId', 'exportId must be a non-empty string')
  if (typeof m.createdAt !== 'string' || Number.isNaN(Date.parse(m.createdAt))) push('createdAt', 'createdAt must be an ISO timestamp')
  if (typeof m.sourceVersion !== 'string' || !m.sourceVersion) push('sourceVersion', 'sourceVersion must be a non-empty string')

  problemsForLattice(m, problems)

  const geography = m.geography as Rec | undefined
  if (!isRec(geography)) push('geography', 'missing geography')
  else {
    if (geography.worldLevelStep !== WORLD_LEVEL_STEP) push('geography.worldLevelStep', `expected ${WORLD_LEVEL_STEP}`)
    if (geography.firstSurfaceLevel !== FIRST_SURFACE_LEVEL) push('geography.firstSurfaceLevel', `expected ${FIRST_SURFACE_LEVEL}`)
    const lg = geography.layerGrid as Rec | undefined
    if (!lg || lg.cols !== LAYER_GRID.cols || lg.rows !== LAYER_GRID.rows) push('geography.layerGrid', `expected ${LAYER_GRID.cols}x${LAYER_GRID.rows}`)
    const b = geography.bounds as Rec | undefined
    if (!isRec(b) || ![b.latMin, b.latMax, b.lonMin, b.lonMax].every(Number.isFinite)) push('geography.bounds', 'bounds need finite lat/lon')
  }

  const provenance = m.provenance as Rec | undefined
  if (!isRec(provenance) || typeof provenance.exportedBy !== 'string' || !provenance.exportedBy) push('provenance.exportedBy', 'provenance.exportedBy is required')

  const sourceMaps = Array.isArray(m.sourceMaps) ? m.sourceMaps : []
  if (!Array.isArray(m.sourceMaps)) push('sourceMaps', 'sourceMaps must be an array')
  const mapIds = new Set<string>()
  const layerKeys = new Set<string>()
  let totalCells = 0
  sourceMaps.forEach((sm, i) => {
    const map = sm as Rec; const path = `sourceMaps[${i}]`
    if (typeof map.id !== 'string' || !map.id) { push(`${path}.id`, 'source map id required'); return }
    if (mapIds.has(map.id)) push(`${path}.id`, `duplicate source map id ${map.id}`)
    mapIds.add(map.id)
    const layers = Array.isArray(map.layers) ? map.layers : []
    const seen = new Set<string>()
    layers.forEach((l, j) => {
      const layer = l as Rec; const lp = `${path}.layers[${j}]`
      if (layer.sourceMapId !== map.id) push(`${lp}.sourceMapId`, 'layer must belong to its source map')
      if (typeof layer.id !== 'string' || !layer.id) { push(`${lp}.id`, 'layer id required'); return }
      const key = `${map.id}/${layer.id}`
      if (layerKeys.has(key)) push(`${lp}.id`, `duplicate layer ${key}`)
      layerKeys.add(key)
      if (seen.has(layer.id)) push(`${lp}.id`, `duplicate layer id ${layer.id} in map ${map.id}`)
      seen.add(layer.id)
      const cells = Array.isArray(layer.cells) ? layer.cells : []
      totalCells += cells.length
      const cellSeen = new Set<string>()
      cells.forEach((c, k) => { if (isRec(c)) checkCell(c, `${lp}.cells[${k}]`, map.cols as number, map.rows as number, problems, cellSeen) })
      cells.forEach((c, k) => {
        const cell = c as Rec
        if (!Number.isInteger(cell.pattern) || (cell.pattern as number) < 0 || (cell.pattern as number) > 63) push(`${lp}.cells[${k}].pattern`, 'pattern must be 0..63')
        if (cell.z !== undefined && (!Number.isFinite(cell.z) || (cell.z as number) < -11000 || (cell.z as number) > 9000)) push(`${lp}.cells[${k}].z`, 'z outside elevation limits')
      })
    })
  })

  // Flat layerMaps must agree with sourceMaps (when both present).
  const flat = Array.isArray(m.layerMaps) ? m.layerMaps : null
  if (flat) {
    const derived = sourceMaps.flatMap(sm => ((sm as Rec).layers as Rec[]) ?? [])
    if (flat.length !== derived.length || flat.some((l, i) => (l as Rec).id !== derived[i]?.id || (l as Rec).sourceMapId !== derived[i]?.sourceMapId)) {
      push('layerMaps', 'flat layerMaps disagree with sourceMaps')
    }
  }

  const gridLayers = Array.isArray(m.gridLayers) ? m.gridLayers : []
  if (!Array.isArray(m.gridLayers)) push('gridLayers', 'gridLayers must be an array')
  const gridIds = new Set<string>()
  gridLayers.forEach((gl, i) => {
    const layer = gl as Rec; const path = `gridLayers[${i}]`
    if (typeof layer.id !== 'string' || !layer.id) { push(`${path}.id`, 'grid layer id required'); return }
    if (gridIds.has(layer.id)) push(`${path}.id`, `duplicate grid layer id ${layer.id}`)
    gridIds.add(layer.id)
    checkGridLayer(layer, path, problems)
  })

  const bobs = Array.isArray(m.bobs) ? m.bobs : []
  const bobIds = new Set<string>()
  bobs.forEach((b, i) => { const bob = b as Rec; if (bobIds.has(String(bob.id))) push(`bobs[${i}].id`, `duplicate BOB id ${String(bob.id)}`); bobIds.add(String(bob.id)); checkBob(bob, `bobs[${i}]`, problems) })

  const placements = Array.isArray(m.bobPlacements) ? m.bobPlacements : []
  placements.forEach((p, i) => {
    const pl = p as Rec
    if (!bobIds.has(String(pl.bobId))) push(`bobPlacements[${i}].bobId`, `placement references unknown BOB ${String(pl.bobId)}`)
    if (!Number.isInteger(pl.frame) || (pl.frame as number) < 0) push(`bobPlacements[${i}].frame`, 'frame must be a non-negative integer')
    // Sprint 6a additive: zIndex, when present, is an integer (absent = 0).
    if (pl.zIndex !== undefined && !Number.isInteger(pl.zIndex)) push(`bobPlacements[${i}].zIndex`, 'zIndex must be an integer')
    const bob = bobs.find(b => String((b as Rec).id) === String(pl.bobId)) as Rec | undefined
    if (bob && Number.isInteger(pl.frame) && Array.isArray(bob.frames) && (pl.frame as number) >= bob.frames.length) push(`bobPlacements[${i}].frame`, 'frame out of range for BOB definition')
  })

  const regions = Array.isArray(m.interactionRegions) ? m.interactionRegions : []
  regions.forEach((r, i) => checkInteractionRegion(r as Rec, `interactionRegions[${i}]`, problems))

  // Reference resolution: behaviorRefs / stateRefs / assets.
  const behaviorRefIds = new Set()
  const behaviorRefs = Array.isArray(m.behaviorRefs) ? m.behaviorRefs : []
  const stateRefs = Array.isArray(m.stateRefs) ? m.stateRefs : []
  const assets = Array.isArray(m.assets) ? m.assets : []
  behaviorRefs.forEach((b, i) => { const br = b as Rec; if (typeof br.ref !== 'string' || !br.ref) push(`behaviorRefs[${i}].ref`, 'behavior ref id required'); else behaviorRefIds.add(br.ref) })
  const refTargets = new Set([...mapIds, ...gridIds, ...bobIds])
  behaviorRefs.forEach((b, i) => {
    const targets = ((b as Rec).appliesTo as Rec[]) ?? []
    if (!Array.isArray(targets)) return
    targets.forEach((t, j) => { if (isRec(t) && !refTargets.has(String(t.ownerId))) push(`behaviorRefs[${i}].appliesTo[${j}].ownerId`, `unknown owner ${String(t.ownerId)}`) })
  })
  stateRefs.forEach((s, i) => { const sr = s as Rec; if (typeof sr.ref !== 'string' || !sr.ref) push(`stateRefs[${i}].ref`, 'state ref id required') })
  assets.forEach((a, i) => { const ar = a as Rec; if (typeof ar.id !== 'string' || !ar.id || typeof ar.provenance !== 'string' || !ar.provenance || typeof ar.license !== 'string' || !ar.license) push(`assets[${i}]`, 'asset needs id, provenance and license') })

  // Cell behaviorRefs must resolve.
  const checkCellRefs = (cells: unknown, path: string) => {
    if (!Array.isArray(cells)) return
    cells.forEach((c, i) => { const cell = c as Rec; if (cell?.behaviorRef !== undefined && !behaviorRefIds.has(cell.behaviorRef)) push(`${path}[${i}].behaviorRef`, `unresolved behavior ref ${String(cell.behaviorRef)}`) })
  }
  sourceMaps.forEach((sm, i) => (((sm as Rec).layers as Rec[]) ?? []).forEach((l, j) => checkCellRefs(l.cells, `sourceMaps[${i}].layers[${j}].cells`)))
  gridLayers.forEach((gl, i) => checkCellRefs((gl as Rec).cells, `gridLayers[${i}].cells`))

  if (totalCells > MAX_UVOX_CELLS) push('layerMaps', `total cells ${totalCells} exceeds ${MAX_UVOX_CELLS} cap`)

  return { valid: problems.length === 0, problems }
}

/** Type-guard form of {@link validateUvoxV2} (same checks, no report). */
export function isUvoxV2Manifest(value: unknown): value is UvoxV2Manifest {
  return validateUvoxV2(value).valid
}
