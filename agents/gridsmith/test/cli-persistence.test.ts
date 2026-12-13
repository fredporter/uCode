import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const AGENT_DIR = resolve(HERE, '..')
const REPO_ROOT = resolve(AGENT_DIR, '..', '..')
const CLI_ENTRY = join(AGENT_DIR, 'dist', 'cli.js')
const TSUP_BIN = join(REPO_ROOT, 'node_modules', '.bin', 'tsup')

function buildCli(): void {
  execFileSync(TSUP_BIN, ['src/cli.ts', '--format', 'esm', '--out-dir', 'dist'], {
    cwd: AGENT_DIR,
    stdio: 'pipe',
    timeout: 180_000,
  })
}

describe('CLI persistence across processes (S3)', () => {
  it('grid create -> cell edit -> uvox export as separate processes preserves the edit', () => {
    buildCli()
    expect(existsSync(CLI_ENTRY)).toBe(true)
    const tmp = mkdtempSync(join(tmpdir(), 'gridsmith-cli-'))
    try {
      const env = { ...process.env, GRIDSMITH_WORKSPACE_ROOT: tmp }
      const run = (args: string[]) => {
        const res = spawnSync(process.execPath, [CLI_ENTRY, ...args], {
          cwd: tmp,
          env,
          encoding: 'utf-8',
          timeout: 60_000,
        })
        return { status: res.status ?? -1, stdout: res.stdout ?? '', stderr: res.stderr ?? '' }
      }

      const created = run(['grid', 'create', '--grid-id', 'persist1', '--cols', '6', '--rows', '4'])
      expect(created.status, created.stderr).toBe(0)
      expect(JSON.parse(created.stdout).gridId).toBe('persist1')
      expect(existsSync(join(tmp, 'grids', 'persist1.json'))).toBe(true)

      const edited = run(['cell', 'edit', '--grid-id', 'persist1', '--x', '2', '--y', '1', '--char', '@', '--fg', '3'])
      expect(edited.status, edited.stderr).toBe(0)
      expect(JSON.parse(edited.stdout).cell.char).toBe('@')

      const out = join(tmp, 'export.uvox')
      const exported = run(['uvox', 'export', '--grid-id', 'persist1', '--output', out])
      expect(exported.status, exported.stderr).toBe(0)
      const manifest = JSON.parse(readFileSync(out, 'utf-8'))
      expect(manifest.format).toBe('uvox/1.0')
      const cell = manifest.cells.find((c: { x: number; y: number }) => c.x === 2 && c.y === 1)
      expect(cell.char).toBe('@')
      expect(cell.fg).toBe(3)
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  }, 240_000)
})
