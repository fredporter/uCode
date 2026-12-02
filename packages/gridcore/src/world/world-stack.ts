import { cloneBuffer, createBuffer, type GridBuffer } from '../buffer/cell'
import { LAYER_GRID, MOSAIC, PAGE_CELLS } from '../layers/layer-grid'

/**
 * World grids are layers: 80 × 75 mosaic sub-cells, the teletext 2:3 dimension of a
 * 40 × 25 page (120 × 125 dots). v1 pinned 40 × 25 character cells, so a v1 document
 * must be adopted, not silently reinterpreted — see `adoptWorldStackV1`.
 */
export const WORLD_GRID_COLS = LAYER_GRID.cols
export const WORLD_GRID_ROWS = LAYER_GRID.rows
export const WORLD_LEVEL_STEP = 100
export const MAX_WORLD_STACK_GRIDS = 1_000

export interface WorldAddress { level: number; column: number; row: number }
export interface WorldGridDocument {
  id: string; name: string; address: string; buffer: GridBuffer; visible: boolean; locked: boolean
}
export interface WorldStackDocument {
  format: 'ucode-world-stack-v2'; version: 2
  cols: typeof WORLD_GRID_COLS; rows: typeof WORLD_GRID_ROWS
  activeAddress: string; grids: WorldGridDocument[]
}

const code = (value: number) => value.toString(36).toUpperCase().padStart(2, '0')

/** Native address syntax. Geography adapters may map into it, but it never stores latitude/longitude. */
export function formatWorldAddress(address: WorldAddress): string {
  if (!Number.isInteger(address.level) || address.level < 0 || address.level % WORLD_LEVEL_STEP !== 0 ||
      !Number.isInteger(address.column) || !Number.isInteger(address.row) ||
      address.column < 0 || address.row < 0 || address.column >= 36 ** 2 || address.row >= 36 ** 2) throw new Error('Invalid world address')
  return `L${address.level}-${code(address.column)}${code(address.row)}`
}

export function parseWorldAddress(value: string): WorldAddress | null {
  const match = /^L(\d+)-([A-Z0-9]{2})([A-Z0-9]{2})$/.exec(value.toUpperCase())
  if (!match) return null
  const level = Number(match[1])
  if (level % WORLD_LEVEL_STEP !== 0) return null
  return { level, column: Number.parseInt(match[2], 36), row: Number.parseInt(match[3], 36) }
}

/** Each finer grid divides its parent into an exact 2×2 set. */
export function childWorldAddresses(value: string): string[] {
  const parent = parseWorldAddress(value)
  if (!parent) throw new Error('Invalid world address')
  return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => formatWorldAddress({
    level: parent.level + WORLD_LEVEL_STEP, column: parent.column * 2 + dx, row: parent.row * 2 + dy,
  }))
}

export function parentWorldAddress(value: string): string | null {
  const child = parseWorldAddress(value)
  if (!child || child.level < WORLD_LEVEL_STEP) return null
  return formatWorldAddress({ level: child.level - WORLD_LEVEL_STEP, column: Math.floor(child.column / 2), row: Math.floor(child.row / 2) })
}

export function createWorldGrid(address: string, name = 'Untitled grid'): WorldGridDocument {
  if (!parseWorldAddress(address)) throw new Error('Invalid world address')
  return { id: `grid-${address.toLowerCase()}`, name, address, buffer: createBuffer(WORLD_GRID_COLS, WORLD_GRID_ROWS), visible: true, locked: false }
}

export function createWorldStack(rootAddress = 'L200-5533'): WorldStackDocument {
  const root = createWorldGrid(rootAddress, 'World overview')
  return { format: 'ucode-world-stack-v2', version: 2, cols: WORLD_GRID_COLS, rows: WORLD_GRID_ROWS, activeAddress: rootAddress, grids: [root] }
}

export function cloneWorldStack(stack: WorldStackDocument): WorldStackDocument {
  return { ...stack, grids: stack.grids.map(grid => ({ ...grid, buffer: cloneBuffer(grid.buffer) })) }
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

export function validateWorldStack(value: unknown): value is WorldStackDocument {
  if (!value || typeof value !== 'object') return false
  const stack = value as Partial<WorldStackDocument>
  return stack.format === 'ucode-world-stack-v2' && stack.version === 2 && stack.cols === WORLD_GRID_COLS &&
    stack.rows === WORLD_GRID_ROWS && typeof stack.activeAddress === 'string' && Array.isArray(stack.grids) &&
    stack.grids.length > 0 && stack.grids.length <= MAX_WORLD_STACK_GRIDS &&
    stack.grids.every(isWorldGrid) && stack.grids.some(grid => grid.address === stack.activeAddress) &&
    new Set(stack.grids.map(grid => grid.id)).size === stack.grids.length &&
    new Set(stack.grids.map(grid => grid.address)).size === stack.grids.length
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
  if (format !== 'ucode-world-stack-v2') throw new Error('Unsupported world stack format')
  const stack = value as Partial<WorldStackDocument>
  if (stack.version !== 2) throw new Error('Unsupported world stack version')
  if (!Array.isArray(stack.grids) || stack.grids.length > MAX_WORLD_STACK_GRIDS) {
    throw new Error(`World stack exceeds ${MAX_WORLD_STACK_GRIDS} grid limit`)
  }
  if (!validateWorldStack(stack)) throw new Error('Invalid world stack document')
  return cloneWorldStack(stack)
}

/** What an adoption did, so a caller can write a receipt and archive the original. */
export interface WorldStackAdoption {
  stack: WorldStackDocument
  migration: {
    from: 'ucode-world-stack-v1'
    to: 'ucode-world-stack-v2'
    grids: number
    /** Cell count before (40 × 25 per grid) and after (80 × 75). */
    cellsBefore: number
    cellsAfter: number
    scale: { cols: number; rows: number }
  }
}

/**
 * Adopt a v1 world stack (40 × 25 character cells) as v2 (80 × 75 sub-cells).
 *
 * Each v1 cell expands to its 2 × 3 mosaic block, which is exact: a teletext cell is
 * 2 × 3 sub-cells by construction, so no art is resampled or lost. Callers archive the
 * original document first — adoption returns the new stack and the counts, never
 * mutating the input.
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
    format: 'ucode-world-stack-v2',
    version: 2,
    cols: WORLD_GRID_COLS,
    rows: WORLD_GRID_ROWS,
    activeAddress: String(legacy.activeAddress ?? ''),
    grids,
  }
  if (!validateWorldStack(stack)) throw new Error('Invalid world stack document')

  return {
    stack,
    migration: {
      from: 'ucode-world-stack-v1',
      to: 'ucode-world-stack-v2',
      grids: grids.length,
      cellsBefore: PAGE_CELLS.cols * PAGE_CELLS.rows * grids.length,
      cellsAfter: WORLD_GRID_COLS * WORLD_GRID_ROWS * grids.length,
      scale: { cols: MOSAIC.cols, rows: MOSAIC.rows },
    },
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
