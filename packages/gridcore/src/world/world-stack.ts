import { cloneBuffer, createBuffer, type GridBuffer } from '../buffer/cell'
import { LAYER_GRID, MOSAIC, PAGE_CELLS } from '../layers/layer-grid'
import { EDGES, validateEdgeLinks, type EdgeLink } from '../layers/edge-links'
import { childUids, isUid, parentUid } from './uid'
import { WORLD_LEVEL_STEP } from './levels'

/**
 * World grids are layers: 80 × 75 mosaic sub-cells, the teletext 2:3 dimension of a
 * 40 × 25 page (120 × 125 dots). v1 pinned 40 × 25 character cells, so a v1 document
 * must be adopted, not silently reinterpreted — see `adoptWorldStackV1`.
 */
export const WORLD_GRID_COLS = LAYER_GRID.cols
export const WORLD_GRID_ROWS = LAYER_GRID.rows
export const MAX_WORLD_STACK_GRIDS = 1_000

export interface WorldAddress { anchor: string; level: number; uid: string }
export interface WorldGridDocument {
  id: string; name: string; address: string; buffer: GridBuffer; visible: boolean; locked: boolean
}
/**
 * A world stack is a set of 80 × 96 layer grids, plus the edge links that say which grids touch
 * across which edge.
 *
 * v4 moved addresses onto the UID model: `ANCHOR:L{level}[-uid]`, where the anchor names the body
 * and the UID carries the depth. A v3 document — whose addresses were base-36 tile indices — is
 * *adopted*, never reinterpreted; see `adoptWorldStackV3`.
 */
export interface WorldStackDocument {
  format: 'ucode-world-stack-v4'; version: 4
  cols: typeof WORLD_GRID_COLS; rows: typeof WORLD_GRID_ROWS
  activeAddress: string; grids: WorldGridDocument[]
  /** Contiguity between grids; each edge appears at most once across the set. */
  links: EdgeLink[]
}

export const WORLD_STACK_FORMAT = 'ucode-world-stack-v4' as const
export const WORLD_STACK_VERSION = 4 as const
/** Two links per grid at most: one per edge. */
export const MAX_WORLD_STACK_LINKS = MAX_WORLD_STACK_GRIDS * 2

const ANCHOR = /^[A-Z]{2,8}$/

/**
 * Native address syntax: `ANCHOR:L{level}[-uid]`.
 *
 * The anchor names the body or world, the level is an advisory scale label, and the UID carries
 * the depth — one character per 2 × 2 step. Geography adapters may map into an address; it never
 * stores latitude or longitude.
 */
export function formatWorldAddress(address: WorldAddress): string {
  if (!ANCHOR.test(address.anchor) ||
      !Number.isInteger(address.level) || address.level < 0 ||
      address.level % WORLD_LEVEL_STEP !== 0 ||
      !isUid(address.uid)) throw new Error('Invalid world address')
  return `${address.anchor}:L${address.level}${address.uid ? `-${address.uid}` : ''}`
}

export function parseWorldAddress(value: string): WorldAddress | null {
  const match = /^([A-Z]{2,8}):L(\d+)(?:-([0-3]*))?$/.exec(value.trim())
  if (!match) return null
  const level = Number(match[2])
  if (!Number.isInteger(level) || level % WORLD_LEVEL_STEP !== 0) return null
  const uid = match[3] ?? ''
  if (!isUid(uid)) return null
  return { anchor: match[1], level, uid }
}

/**
 * Each finer grid divides its parent into an exact 2×2 set: one quadrant digit deeper, one level
 * finer. The level and the character move together because they are the same unit — a 2 × 2 step.
 */
export function childWorldAddresses(value: string): string[] {
  const parent = parseWorldAddress(value)
  if (!parent) throw new Error('Invalid world address')
  return childUids(parent.uid).map(uid =>
    formatWorldAddress({ ...parent, level: parent.level + WORLD_LEVEL_STEP, uid }))
}

/** The enclosing grid, or null at the anchor's root. */
export function parentWorldAddress(value: string): string | null {
  const child = parseWorldAddress(value)
  if (!child) return null
  const parent = parentUid(child.uid)
  return parent === null
    ? null
    : formatWorldAddress({ ...child, level: child.level - WORLD_LEVEL_STEP, uid: parent })
}

export function createWorldGrid(address: string, name = 'Untitled grid'): WorldGridDocument {
  if (!parseWorldAddress(address)) throw new Error('Invalid world address')
  return { id: `grid-${address.toLowerCase()}`, name, address, buffer: createBuffer(WORLD_GRID_COLS, WORLD_GRID_ROWS), visible: true, locked: false }
}

export function createWorldStack(rootAddress = 'EARTH:L200'): WorldStackDocument {
  const root = createWorldGrid(rootAddress, 'World overview')
  return {
    format: WORLD_STACK_FORMAT, version: WORLD_STACK_VERSION, cols: WORLD_GRID_COLS, rows: WORLD_GRID_ROWS,
    activeAddress: rootAddress, grids: [root], links: [],
  }
}

export function cloneWorldStack(stack: WorldStackDocument): WorldStackDocument {
  return {
    ...stack,
    grids: stack.grids.map(grid => ({ ...grid, buffer: cloneBuffer(grid.buffer) })),
    links: stack.links.map(link => ({ from: { ...link.from }, to: { ...link.to }, offset: link.offset })),
  }
}

function isCanonicalWorldAddress(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const address = parseWorldAddress(value)
  return address !== null && formatWorldAddress(address) === value
}

function isWorldGrid(value: unknown): value is WorldGridDocument {
  if (!value || typeof value !== 'object') return false
  const grid = value as Partial<WorldGridDocument>
  return typeof grid.id === 'string' && !!grid.id && typeof grid.name === 'string' && !!grid.name &&
    isCanonicalWorldAddress(grid.address) && typeof grid.visible === 'boolean' && typeof grid.locked === 'boolean' &&
    Array.isArray(grid.buffer) && grid.buffer.length === WORLD_GRID_ROWS &&
    grid.buffer.every(row => Array.isArray(row) && row.length === WORLD_GRID_COLS && row.every(cell =>
      Boolean(cell) && typeof cell.char === 'string' && Number.isFinite(cell.fg) && Number.isFinite(cell.bg),
    ))
}

function isEdgeLink(value: unknown): value is EdgeLink {
  if (!value || typeof value !== 'object') return false
  const link = value as Partial<EdgeLink>
  const isEnd = (end: unknown) => {
    if (!end || typeof end !== 'object') return false
    const { layer, edge } = end as { layer?: unknown; edge?: unknown }
    return typeof layer === 'string' && layer.length > 0 && EDGES.includes(edge as never)
  }
  return isEnd(link.from) && isEnd(link.to) && Number.isInteger(link.offset)
}

export function validateWorldStack(value: unknown): value is WorldStackDocument {
  if (!value || typeof value !== 'object') return false
  const stack = value as Partial<WorldStackDocument>
  if (stack.format !== WORLD_STACK_FORMAT || stack.version !== WORLD_STACK_VERSION ||
      stack.cols !== WORLD_GRID_COLS || stack.rows !== WORLD_GRID_ROWS ||
      typeof stack.activeAddress !== 'string' || !Array.isArray(stack.grids) ||
      stack.grids.length === 0 || stack.grids.length > MAX_WORLD_STACK_GRIDS ||
      !stack.grids.every(isWorldGrid) ||
      !stack.grids.some(grid => grid.address === stack.activeAddress) ||
      new Set(stack.grids.map(grid => grid.id)).size !== stack.grids.length ||
      new Set(stack.grids.map(grid => grid.address)).size !== stack.grids.length) return false
  // Links are validated against the grids that actually exist, so a document cannot
  // carry a seam to a grid it does not contain.
  if (!Array.isArray(stack.links) || stack.links.length > MAX_WORLD_STACK_LINKS) return false
  if (!stack.links.every(isEdgeLink)) return false
  return worldStackLinkProblems(stack as WorldStackDocument).length === 0
}

/** Why a stack's links are unusable, as strings a panel can show. */
export function worldStackLinkProblems(stack: Pick<WorldStackDocument, 'links' | 'grids'>): string[] {
  return validateEdgeLinks(stack.links, { cols: WORLD_GRID_COLS, rows: WORLD_GRID_ROWS },
    stack.grids.map(grid => grid.address))
}

/** Serialize a native World stack without sharing mutable cell buffers. */
export function serializeWorldStack(stack: WorldStackDocument): WorldStackDocument {
  if (!validateWorldStack(stack)) throw new Error('Invalid world stack')
  return cloneWorldStack(stack)
}

/** Restore a validated native World stack without accepting legacy coordinates. */
export function deserializeWorldStack(value: unknown): WorldStackDocument {
  if (!value || typeof value !== 'object') throw new Error('Invalid world stack')
  const format = (value as { format?: unknown }).format
  if (format === 'ucode-world-stack-v1') {
    throw new Error('v1 world stack must be adopted with adoptWorldStackV1')
  }
  if (format === 'ucode-world-stack-v2') {
    throw new Error('v2 world stack must be adopted with adoptWorldStackV2')
  }
  if (format === 'ucode-world-stack-v3') {
    throw new Error('v3 world stack must be adopted with adoptWorldStackV3')
  }
  if (format !== WORLD_STACK_FORMAT) throw new Error('Unsupported world stack format')
  const stack = value as Partial<WorldStackDocument>
  if (stack.version !== WORLD_STACK_VERSION) throw new Error('Unsupported world stack version')
  if (!Array.isArray(stack.grids) || stack.grids.length > MAX_WORLD_STACK_GRIDS) {
    throw new Error(`World stack exceeds ${MAX_WORLD_STACK_GRIDS} grid limit`)
  }
  if (!validateWorldStack(stack)) throw new Error('Invalid world stack document')
  return cloneWorldStack(stack)
}

/** What an adoption did, so a caller can write a receipt and archive the original. */
/**
 * Re-root a legacy stack's addresses onto the UID model.
 *
 * A base-36 column and row were a tile index in the retired doubling scheme, so there is no
 * faithful translation to a position. Re-rooting preserves each grid's identity and records the
 * loss; a stack with several grids would collapse them onto one reference, so it is refused by
 * name rather than silently merged.
 */
function reRootGrids(grids: WorldGridDocument[], from: string): WorldGridDocument[] {
  if (grids.length !== 1) {
    throw new Error(
      `${from} addresses carry no position in the UID model, and re-rooting ${grids.length} grids ` +
      `would collapse them onto one reference; map this stack's addresses by hand`,
    )
  }
  const root = `EARTH:L${WORLD_LEVEL_STEP * 2}`
  return grids.map(grid => ({ ...grid, address: root }))
}

/** What an adoption did, so a caller can write a receipt and archive the original. */
export interface WorldStackAdoption {
  stack: WorldStackDocument
  migration: {
    from: 'ucode-world-stack-v1'
    to: 'ucode-world-stack-v4'
    grids: number
    /** Cell count before (40 × 25 per grid) and after (80 × 96). */
    cellsBefore: number
    cellsAfter: number
    scale: { cols: number; rows: number }
  }
}

/**
 * Adopt a v1 world stack (40 × 25 character cells) as v3 (80 × 75 sub-cells, no links).
 *
 * Each v1 cell expands to its 2 × 3 mosaic block, which is exact: a teletext cell is
 * 2 × 3 sub-cells by construction, so no art is resampled or lost. Callers archive the
 * original document first — adoption returns the new stack and the counts, never
 * mutating the input. A v1 document has no links to carry, so `links` starts empty and
 * the seam is authored deliberately rather than guessed from adjacency.
 */
export function adoptWorldStackV1(value: unknown): WorldStackAdoption {
  const legacy = value as {
    format?: unknown; version?: unknown; cols?: unknown; rows?: unknown
    activeAddress?: unknown; grids?: Array<Record<string, unknown>>
  }
  if (!legacy || typeof legacy !== 'object') throw new Error('Invalid world stack')
  if (legacy.format !== 'ucode-world-stack-v1') throw new Error('Unsupported world stack format')
  if (legacy.version !== 1) throw new Error('Unsupported world stack version')
  if (legacy.cols !== PAGE_CELLS.cols || legacy.rows !== PAGE_CELLS.rows) {
    throw new Error(`v1 world stack must be ${PAGE_CELLS.cols}×${PAGE_CELLS.rows} cells`)
  }
  if (!Array.isArray(legacy.grids) || legacy.grids.length === 0) throw new Error('Invalid world stack document')
  if (legacy.grids.length > MAX_WORLD_STACK_GRIDS) {
    throw new Error(`World stack exceeds ${MAX_WORLD_STACK_GRIDS} grid limit`)
  }

  const grids = legacy.grids.map(entry => {
    const buffer = entry.buffer as GridBuffer
    if (!Array.isArray(buffer) || buffer.length !== PAGE_CELLS.rows ||
        buffer.some(row => !Array.isArray(row) || row.length !== PAGE_CELLS.cols)) {
      throw new Error('Invalid world stack document')
    }
    return { ...(entry as unknown as WorldGridDocument), buffer: expandMosaic(buffer) }
  })

  const stack: WorldStackDocument = {
    format: WORLD_STACK_FORMAT,
    version: WORLD_STACK_VERSION,
    cols: WORLD_GRID_COLS,
    rows: WORLD_GRID_ROWS,
    activeAddress: `EARTH:L${WORLD_LEVEL_STEP * 2}`,
    grids: reRootGrids(grids, 'v1'),
    links: [],
  }
  if (!validateWorldStack(stack)) throw new Error('Invalid world stack document')

  return {
    stack,
    migration: {
      from: 'ucode-world-stack-v1',
      to: 'ucode-world-stack-v4',
      grids: grids.length,
      cellsBefore: PAGE_CELLS.cols * PAGE_CELLS.rows * grids.length,
      cellsAfter: WORLD_GRID_COLS * WORLD_GRID_ROWS * grids.length,
      scale: { cols: MOSAIC.cols, rows: MOSAIC.rows },
    },
  }
}

/** What a v2 → v3 adoption did. */
export interface WorldStackLinksAdoption {
  stack: WorldStackDocument
  migration: {
    from: 'ucode-world-stack-v2'
    to: 'ucode-world-stack-v4'
    grids: number
    /** v2 had no seam, so an adopted document always starts with none. */
    links: 0
  }
}

/**
 * Adopt a v2 world stack as v3 by adding the empty link set.
 *
 * v2 pinned the 80 × 75 grid already, so nothing is resampled: the grids carry over
 * unchanged and `links` is empty because v2 had nowhere to record a seam. Adjacency
 * between sibling grids is *not* inferred — a 2 × 2 parent puts four grids beside each
 * other, but which of them actually meet is an authored decision.
 */
export function adoptWorldStackV2(value: unknown): WorldStackLinksAdoption {
  const legacy = value as {
    format?: unknown; version?: unknown; cols?: unknown; rows?: unknown
    activeAddress?: unknown; grids?: unknown
  }
  if (!legacy || typeof legacy !== 'object') throw new Error('Invalid world stack')
  if (legacy.format !== 'ucode-world-stack-v2') throw new Error('Unsupported world stack format')
  if (legacy.version !== 2) throw new Error('Unsupported world stack version')
  if (legacy.cols !== WORLD_GRID_COLS || legacy.rows !== WORLD_GRID_ROWS) {
    throw new Error(`v2 world stack must be ${WORLD_GRID_COLS}×${WORLD_GRID_ROWS} sub-cells`)
  }
  const grids = legacy.grids as WorldGridDocument[]
  if (!Array.isArray(grids) || grids.length === 0) throw new Error('Invalid world stack document')
  if (grids.length > MAX_WORLD_STACK_GRIDS) {
    throw new Error(`World stack exceeds ${MAX_WORLD_STACK_GRIDS} grid limit`)
  }

  const stack: WorldStackDocument = {
    format: WORLD_STACK_FORMAT,
    version: WORLD_STACK_VERSION,
    cols: WORLD_GRID_COLS,
    rows: WORLD_GRID_ROWS,
    activeAddress: `EARTH:L${WORLD_LEVEL_STEP * 2}`,
    grids: reRootGrids(grids.map(grid => ({ ...grid, buffer: cloneBuffer(grid.buffer) })), 'v2'),
    links: [],
  }
  if (!validateWorldStack(stack)) throw new Error('Invalid world stack document')

  return {
    stack,
    migration: { from: 'ucode-world-stack-v2', to: 'ucode-world-stack-v4', grids: grids.length, links: 0 },
  }
}

/** Expand one character cell into its 2 × 3 mosaic sub-cells. */
function expandMosaic(buffer: GridBuffer): GridBuffer {
  const out = createBuffer(WORLD_GRID_COLS, WORLD_GRID_ROWS)
  for (let row = 0; row < buffer.length; row++) {
    for (let col = 0; col < buffer[row].length; col++) {
      const cell = buffer[row][col]
      for (let dy = 0; dy < MOSAIC.rows; dy++) {
        for (let dx = 0; dx < MOSAIC.cols; dx++) {
          out[row * MOSAIC.rows + dy][col * MOSAIC.cols + dx] = { ...cell }
        }
      }
    }
  }
  return out
}
/** What a v3 → v4 adoption did. */
export interface WorldStackAddressAdoption {
  stack: WorldStackDocument
  migration: {
    from: 'ucode-world-stack-v3'
    to: 'ucode-world-stack-v4'
    grids: number
    /** A v3 stack with links has more than one grid, so re-rooting it is refused. */
    links: 0
  }
}

/**
 * Adopt a v3 world stack as v4.
 *
 * v3 stored base-36 column/row addresses, which were a tile index in the retired doubling scheme
 * and carry no position in the UID model. The grids therefore cannot be *translated*; they are
 * re-rooted, which is only faithful while there is a single grid — a linked stack has at least
 * two, and collapsing them onto one reference would silently merge distinct places. Such a stack
 * is refused by name, and its addresses have to be mapped by hand.
 */
export function adoptWorldStackV3(value: unknown): WorldStackAddressAdoption {
  const legacy = value as {
    format?: unknown; version?: unknown; cols?: unknown; rows?: unknown; grids?: unknown
  }
  if (!legacy || typeof legacy !== 'object') throw new Error('Invalid world stack')
  if (legacy.format !== 'ucode-world-stack-v3') throw new Error('Unsupported world stack format')
  if (legacy.version !== 3) throw new Error('Unsupported world stack version')
  if (legacy.cols !== WORLD_GRID_COLS || legacy.rows !== WORLD_GRID_ROWS) {
    throw new Error(`v3 world stack must be ${WORLD_GRID_COLS}×${WORLD_GRID_ROWS} sub-cells`)
  }
  const grids = legacy.grids as WorldGridDocument[]
  if (!Array.isArray(grids) || grids.length === 0) throw new Error('Invalid world stack document')
  if (grids.length > MAX_WORLD_STACK_GRIDS) {
    throw new Error(`World stack exceeds ${MAX_WORLD_STACK_GRIDS} grid limit`)
  }

  const stack: WorldStackDocument = {
    format: WORLD_STACK_FORMAT,
    version: WORLD_STACK_VERSION,
    cols: WORLD_GRID_COLS,
    rows: WORLD_GRID_ROWS,
    activeAddress: `EARTH:L${WORLD_LEVEL_STEP * 2}`,
    grids: reRootGrids(grids.map(grid => ({ ...grid, buffer: cloneBuffer(grid.buffer) })), 'v3'),
    links: [],
  }
  if (!validateWorldStack(stack)) throw new Error('Invalid world stack document')
  return {
    stack,
    migration: { from: 'ucode-world-stack-v3', to: 'ucode-world-stack-v4', grids: grids.length, links: 0 },
  }
}
