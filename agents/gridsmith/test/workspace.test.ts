import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { importBasicProgram } from '../src/tools/basic'
import { importAmosProgram } from '../src/tools/amos'
import { createWorld } from '../src/tools/world'
import { resolveWorkspaceRoot, gridFilePath, peekPersistedGrid } from '../src/tools/workspace'

const HERE = dirname(fileURLToPath(import.meta.url))
const AGENT_DIR = resolve(HERE, '..')
const REPO_ROOT = resolve(AGENT_DIR, '..', '..')

let tmp: string
let savedEnv: string | undefined

function withWorkspace(fn: () => Promise<void> | void): Promise<void> {
  return Promise.resolve(fn())
}

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'gridsmith-ws-'))
  savedEnv = process.env.GRIDSMITH_WORKSPACE_ROOT
  process.env.GRIDSMITH_WORKSPACE_ROOT = tmp
})

afterEach(() => {
  if (savedEnv === undefined) delete process.env.GRIDSMITH_WORKSPACE_ROOT
  else process.env.GRIDSMITH_WORKSPACE_ROOT = savedEnv
  rmSync(tmp, { recursive: true, force: true })
})

describe('workspace resolver (S3)', () => {
  it('env override wins over module-relative and cwd', () => {
    expect(resolveWorkspaceRoot()).toBe(tmp)
    expect(gridFilePath('g1')).toBe(join(tmp, 'grids', 'g1.json'))
  })

  it('without env var resolves the canonical repo workspaces/gridcore', () => {
    delete process.env.GRIDSMITH_WORKSPACE_ROOT
    expect(resolveWorkspaceRoot()).toBe(join(REPO_ROOT, 'workspaces', 'gridcore'))
  })

  it('importers + world write under the env workspace, not the legacy agent tree', async () => {
    const basic = await importBasicProgram('10 PRINT "Hi"', 'Ws Basic')
    expect(basic.files.manifest).toContain(tmp)
    expect(existsSync(basic.files.manifest)).toBe(true)

    const amos = await importAmosProgram('SPRITE 1, 10, 20, 1', 'Ws Amos')
    expect(amos.files.manifest).toContain(tmp)

    const world = await createWorld({ name: 'Ws World', type: 'earth', cols: 5, rows: 4 })
    expect(world.files.grid).toContain(tmp)
    expect(existsSync(world.files.grid)).toBe(true)
    expect(existsSync(join(AGENT_DIR, 'workspaces', 'gridcore', 'worlds', 'ws-world', 'grid.json'))).toBe(false)
  })
})

