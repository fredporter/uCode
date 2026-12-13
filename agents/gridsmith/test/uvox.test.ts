import { describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validateUvoxV2, migrateUvoxV1ToV2 } from '@udos/gridcore'
import { createGridWorld, editCell, GRIDSMITH_TOOLS } from '../src/index'
import { exportUvox, buildUvoxV1Manifest } from '../src/tools/uvox'

const PINNED = { exportId: 'gridsmith-test-export', createdAt: '2026-12-13T00:00:00.000Z' }

function tmpOut(): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), 'gridsmith-uvox-'))
  return { dir, file: join(dir, 'out.uvox') }
}

describe('UVOX export (S2)', () => {
  it('tool definition advertises format v1/v2 and stays at 16 tools', () => {
    expect(GRIDSMITH_TOOLS).toHaveLength(16)
    const tool = GRIDSMITH_TOOLS.find(t => t.name === 'export_uvox')
    expect(tool).toBeDefined()
    expect(tool!.parameters.format).toBeDefined()
    expect(tool!.parameters.format.default).toBe('v1')
    expect(tool!.parameters.export_id).toBeDefined()
    expect(tool!.parameters.created_at).toBeDefined()
  })

  it('v1 default output is unchanged uvox/1.0', async () => {
    const { grid } = createGridWorld(4, 3)
    editCell(grid, 1, 1, 0, { char: '@', fg: 2, bg: 0 })
    const { dir, file } = tmpOut()
    try {
      const result = await exportUvox(grid, 'g1', file)
      expect(result.format).toBe('v1')
      expect(result.cellCount).toBe(12)
      const manifest = JSON.parse(readFileSync(file, 'utf-8'))
      expect(manifest.format).toBe('uvox/1.0')
      expect(manifest.gridId).toBe('g1')
      expect(manifest.cols).toBe(4)
      expect(manifest.rows).toBe(3)
      expect(manifest.cells).toHaveLength(12)
      const edited = manifest.cells.find((c: { x: number; y: number }) => c.x === 1 && c.y === 1)
      expect(edited.char).toBe('@')
      expect(edited.fg).toBe(2)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('v2 output passes validateUvoxV2 and carries the edit', async () => {
    const { grid } = createGridWorld(4, 3)
    editCell(grid, 2, 0, 0, { char: '#', fg: 1, bg: 0 })
    const { dir, file } = tmpOut()
    try {
      const result = await exportUvox(grid, 'g2', file, { format: 'v2', ...PINNED })
      expect(result.format).toBe('v2')
      const manifest = JSON.parse(readFileSync(file, 'utf-8'))
      expect(manifest.format).toBe('uvox/2')
      expect(manifest.exportId).toBe(PINNED.exportId)
      expect(manifest.createdAt).toBe(PINNED.createdAt)
      expect(validateUvoxV2(manifest).valid).toBe(true)
      const layer = manifest.layerMaps.find((l: { id: string }) => l.id === 'layer-0')
      expect(layer).toBeDefined()
      const cell = layer.cells.find((c: { col: number; row: number }) => c.col === 2 && c.row === 0)
      expect(cell.char).toBe('#')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('v2 export is deterministic with pinned id/timestamp', async () => {
    const { grid } = createGridWorld(3, 2)
    editCell(grid, 0, 0, 0, { char: 'X' })
    const a = tmpOut()
    const b = tmpOut()
    try {
      await exportUvox(grid, 'det', a.file, { format: 'v2', ...PINNED })
      await exportUvox(grid, 'det', b.file, { format: 'v2', ...PINNED })
      expect(readFileSync(a.file, 'utf-8')).toBe(readFileSync(b.file, 'utf-8'))
    } finally {
      rmSync(a.dir, { recursive: true, force: true })
      rmSync(b.dir, { recursive: true, force: true })
    }
  })

  it('v2 matches direct GridCore migration of the same v1 manifest', async () => {
    const { grid } = createGridWorld(3, 2)
    const { dir, file } = tmpOut()
    try {
      await exportUvox(grid, 'g3', file, { format: 'v2', ...PINNED })
      const manifest = JSON.parse(readFileSync(file, 'utf-8'))
      const v1 = buildUvoxV1Manifest(grid, 'g3')
      const expected = migrateUvoxV1ToV2(v1, { sourceVersion: 'gridsmith-0.2.0', ...PINNED })
      expect(manifest).toEqual(expected)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('refuses an unsupported format before writing', async () => {
    const { grid } = createGridWorld(2, 2)
    const { dir, file } = tmpOut()
    try {
      await expect(
        exportUvox(grid, 'g4', file, { format: 'v3' as never }),
      ).rejects.toThrow(/unsupported format/)
      expect(existsSync(file)).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('refuses invalid v2 input (bad pinned timestamp) without writing', async () => {
    const { grid } = createGridWorld(2, 2)
    const { dir, file } = tmpOut()
    try {
      await expect(
        exportUvox(grid, 'g5', file, { format: 'v2', exportId: 'x', createdAt: 'not-a-date' }),
      ).rejects.toThrow(/refusing to write invalid uvox\/2/)
      expect(existsSync(file)).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
