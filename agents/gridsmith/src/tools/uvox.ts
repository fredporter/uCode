import { writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import type { Grid } from '@udos/gridcore'
import { listCells, migrateUvoxV1ToV2, validateUvoxV2 } from '@udos/gridcore'

export interface UvoxManifest {
  format: 'uvox/1.0'
  gridId: string
  cols: number
  rows: number
  createdAt: string
  cells: UvoxCell[]
}

export interface UvoxCell {
  x: number
  y: number
  layer: number
  char: string
  fg: number
  bg: number
  coord: string
}

export type UvoxExportFormat = 'v1' | 'v2'

export interface ExportUvoxOptions {
  /** Wire format: `'v1'` (default, unchanged `uvox/1.0`) or `'v2'` (`uvox/2`). */
  format?: UvoxExportFormat
  /** `uvox/2` only: pin the export id for deterministic artifacts. */
  exportId?: string
  /**
   * `uvox/2` only: pin the export timestamp. When omitted for `v2`, the v1
   * manifest's `createdAt` (now) is reused so a single export stays coherent.
   */
  createdAt?: string
  /** `uvox/2` only: source version recorded in provenance (default `'gridsmith-0.2.0'`). */
  sourceVersion?: string
}

export interface ExportUvoxResult {
  path: string
  bytes: number
  cellCount: number
  format: UvoxExportFormat
}

/** Build the legacy `uvox/1.0` manifest for a grid (shared v1/v2 path). */
export function buildUvoxV1Manifest(grid: Grid, gridId: string): UvoxManifest {
  const cells: UvoxCell[] = listCells(grid).map(cell => ({
    x: cell.x,
    y: cell.y,
    layer: cell.layer,
    char: cell.char ?? ' ',
    fg: cell.fg ?? 7,
    bg: cell.bg ?? 0,
    coord: cell.coord,
  }))

  return {
    format: 'uvox/1.0',
    gridId,
    cols: grid.cols,
    rows: grid.rows,
    createdAt: new Date().toISOString(),
    cells,
  }
}

export async function exportUvox(
  grid: Grid,
  gridId: string,
  outputPath: string,
  options: ExportUvoxOptions = {},
): Promise<ExportUvoxResult> {
  const format: UvoxExportFormat = options.format ?? 'v1'
  if (format !== 'v1' && format !== 'v2') {
    throw new Error(`exportUvox: unsupported format ${JSON.stringify(format)} (expected 'v1' or 'v2')`)
  }

  const resolved = path.resolve(outputPath)
  const manifest = buildUvoxV1Manifest(grid, gridId)

  let payload: unknown = manifest
  if (format === 'v2') {
    const v2 = migrateUvoxV1ToV2(manifest, {
      sourceVersion: options.sourceVersion ?? 'gridsmith-0.2.0',
      ...(options.exportId !== undefined ? { exportId: options.exportId } : {}),
      createdAt: options.createdAt ?? manifest.createdAt,
    })
    const validation = validateUvoxV2(v2)
    if (!validation.valid) {
      const detail = validation.problems.map(p => `${p.path}: ${p.message}`).join('; ')
      throw new Error(`exportUvox: refusing to write invalid uvox/2 manifest (${detail})`)
    }
    payload = v2
  }

  const v1Cells = manifest.cells.length
  const json = JSON.stringify(payload, null, 2)
  await mkdir(path.dirname(resolved), { recursive: true })
  await writeFile(resolved, json, 'utf-8')

  return {
    path: resolved,
    bytes: Buffer.byteLength(json, 'utf-8'),
    cellCount: v1Cells,
    format,
  }
}
