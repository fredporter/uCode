/**
 * Shared GridSmith workspace resolution + persisted-grid store (S3).
 *
 * Resolution order for the workspace root (underscore: no path separators
 * invented by the caller beyond what the env var already carries):
 *   1. `GRIDSMITH_WORKSPACE_ROOT` env override (absolute or cwd-relative).
 *   2. Module-relative repository root: `<repo>/workspaces/gridcore`,
 *      walked up from this module (`agents/gridsmith/src/tools/`).
 *   3. Cwd fallback: `<cwd>/workspaces/gridcore` (pre-S3 behaviour, kept
 *      for ad-hoc runs outside a checkout).
 *
 * The canonical root is the repository `workspaces/gridcore/`; the legacy
 * `agents/gridsmith/workspaces/gridcore/` tree is no longer written.
 */
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createGrid, createCell, setCell } from '@udos/gridcore'
import type { Grid } from '@udos/gridcore'

export const WORKSPACE_ENV = 'GRIDSMITH_WORKSPACE_ROOT'

function moduleRelativeRoot(): string | null {
  // Prefer the outermost (repository-root) workspace so the legacy
  // agent-local `agents/gridsmith/workspaces/gridcore/` tree — a nearer
  // match when walking up from this module — never wins over the
  // canonical repository `workspaces/gridcore/`.
  let dir = path.dirname(fileURLToPath(import.meta.url))
  let found: string | null = null
  for (let depth = 0; depth < 8; depth++) {
    const candidate = path.join(dir, 'workspaces', 'gridcore')
    if (existsSync(candidate)) found = candidate
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return found
}

/** Resolve the GridSmith workspace root (`.../workspaces/gridcore`). */
export function resolveWorkspaceRoot(): string {
  const override = process.env[WORKSPACE_ENV]
  if (override && override.trim()) {
    return path.resolve(override.trim())
  }
  return moduleRelativeRoot() ?? path.resolve(process.cwd(), 'workspaces', 'gridcore')
}

/** Directory holding persisted CLI grids (`<workspace>/grids`). */
export function gridsDir(): string {
  return path.join(resolveWorkspaceRoot(), 'grids')
}

function safeGridId(gridId: string): string {
  const safe = gridId.replace(/[^A-Za-z0-9._-]/g, '_')
  if (!safe || safe === '.' || safe === '..') {
    throw new Error(`invalid grid id ${JSON.stringify(gridId)}`)
  }
  return safe
}

export function gridFilePath(gridId: string): string {
  return path.join(gridsDir(), `${safeGridId(gridId)}.json`)
}

/** The persisted shape (same as `world.ts` gridExport: `cells` array). */
export interface PersistedGridCell {
  x: number
  y: number
  layer: number
  char?: string
  fg?: number
  bg?: number
  coord?: string
}

export interface PersistedGrid {
  id: string
  cols: number
  rows: number
  cells: PersistedGridCell[]
}

export function gridToPersisted(grid: Grid, gridId: string): PersistedGrid {
  return {
    id: gridId,
    cols: grid.cols,
    rows: grid.rows,
    cells: [...grid.cells.values()].map(c => ({
      x: c.x,
      y: c.y,
      layer: c.layer,
      ...(c.char !== undefined ? { char: c.char } : {}),
      ...(c.fg !== undefined ? { fg: c.fg } : {}),
      ...(c.bg !== undefined ? { bg: c.bg } : {}),
      ...(c.coord !== undefined ? { coord: c.coord } : {}),
    })),
  }
}

function cellCoord(x: number, y: number): string {
  return `L340-${x.toString(36).toUpperCase().padStart(2, '0')}${y.toString(36).toUpperCase().padStart(2, '0')}-0000-0`
}

export function gridFromPersisted(persisted: PersistedGrid): Grid {
  const grid = createGrid(persisted.cols, persisted.rows)
  for (const pc of persisted.cells) {
    const cell = createCell(pc.coord ?? cellCoord(pc.x, pc.y), pc.x, pc.y, pc.layer)
    if (pc.char !== undefined) cell.char = pc.char
    if (pc.fg !== undefined) cell.fg = pc.fg
    if (pc.bg !== undefined) cell.bg = pc.bg
    setCell(grid, cell)
  }
  return grid
}

async function readPersisted(gridId: string): Promise<PersistedGrid | null> {
  try {
    const raw = await readFile(gridFilePath(gridId), 'utf-8')
    const parsed = JSON.parse(raw) as PersistedGrid
    if (!parsed || typeof parsed !== 'object' || !Number.isInteger(parsed.cols) || !Number.isInteger(parsed.rows) || !Array.isArray(parsed.cells)) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

/** Synchronous peek used by tests/diagnostics; never throws. */
export function peekPersistedGrid(gridId: string): PersistedGrid | null {
  try {
    const parsed = JSON.parse(readFileSync(gridFilePath(gridId), 'utf-8')) as PersistedGrid
    if (!parsed || typeof parsed !== 'object' || !Number.isInteger(parsed.cols) || !Number.isInteger(parsed.rows) || !Array.isArray(parsed.cells)) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

/**
 * Load the persisted grid for `gridId`, else create (and persist) a default
 * `cols`x`rows` grid. This replaces the per-process in-memory registry so
 * the subprocess-per-call bridge preserves edits across processes.
 */
export async function loadOrCreateGrid(gridId: string, cols = 80, rows = 24): Promise<Grid> {
  const persisted = await readPersisted(gridId)
  if (persisted) return gridFromPersisted(persisted)
  const grid = createGrid(cols, rows)
  await saveGrid(grid, gridId)
  return grid
}

/** Persist `grid` under `<workspace>/grids/<id>.json`. */
export async function saveGrid(grid: Grid, gridId: string): Promise<string> {
  const file = gridFilePath(gridId)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify(gridToPersisted(grid, gridId), null, 2), 'utf-8')
  return file
}
