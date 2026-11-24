import { describe, expect, it, vi } from 'vitest'
import {
  createSonicCommandHandler,
  isSonicCommand,
  type SonicBridge,
} from '../src/terminal/sonic-commands'

function fakeBridge(overrides: Partial<SonicBridge> = {}): SonicBridge {
  return {
    depotStatus: vi.fn(async () => ({
      root: '~/Code/Depot',
      artifacts: 1,
      retainedBytes: 1349964,
      reclaimableBytes: 0,
    })),
    listCapsules: vi.fn(async () => [
      { id: 'nanocoder', version: '1.30.0', status: 'release', bytes: 1349964, verified: true },
      { id: 'elite', version: '1.0.0', status: 'research', bytes: 0, verified: false },
    ]),
    verifyCapsule: vi.fn(async (id: string) => ({
      id,
      healthy: true,
      sha256: 'ba9323207bd2d2b4d5ac9d7c77f08f7c2405415d73e8fe0b8929e7366df6dccc',
    })),
    ...overrides,
  }
}

describe('SONIC terminal commands', () => {
  it('recognises SONIC lines only', () => {
    expect(isSonicCommand('SONIC CAPSULE LIST')).toBe(true)
    expect(isSonicCommand('sonic help')).toBe(true)
    expect(isSonicCommand('LIST')).toBe(false)
  })

  it('ignores non-SONIC input so the handler can be composed', async () => {
    const handler = createSonicCommandHandler(fakeBridge())
    expect(await handler('HELP')).toEqual([])
  })

  it('prints help by default', async () => {
    const handler = createSonicCommandHandler(fakeBridge())
    const lines = await handler('SONIC')
    expect(lines.map((l) => l.text).join('\n')).toContain('SONIC DEPOT STATUS')
  })

  it('reports depot status', async () => {
    const bridge = fakeBridge()
    const handler = createSonicCommandHandler(bridge)
    const lines = await handler('SONIC DEPOT STATUS')
    const text = lines.map((l) => l.text).join('\n')
    expect(text).toContain('~/Code/Depot')
    expect(text).toContain('Artifacts:   1')
    expect(text).toContain('1.3 MB')
    expect(bridge.depotStatus).toHaveBeenCalledOnce()
  })

  it('lists capsules with verification marks', async () => {
    const handler = createSonicCommandHandler(fakeBridge())
    const lines = await handler('sonic capsule list')
    const text = lines.map((l) => l.text).join('\n')
    expect(text).toContain('* nanocoder 1.30.0 [release]')
    expect(text).toContain('! elite 1.0.0 [research]')
  })

  it('says so when the catalogue is empty', async () => {
    const handler = createSonicCommandHandler(fakeBridge({ listCapsules: vi.fn(async () => []) }))
    const lines = await handler('SONIC CAPSULE LIST')
    expect(lines[0].text).toBe('No capsules catalogued.')
  })

  it('verifies a capsule by id', async () => {
    const bridge = fakeBridge()
    const handler = createSonicCommandHandler(bridge)
    const lines = await handler('SONIC CAPSULE VERIFY nanocoder')
    expect(lines[0].text).toBe('Capsule nanocoder: OK')
    expect(lines[1].text).toContain('ba9323207bd2d2b4')
    expect(bridge.verifyCapsule).toHaveBeenCalledWith('nanocoder')
  })

  it('rejects unsafe identifiers without calling the bridge', async () => {
    const bridge = fakeBridge()
    const handler = createSonicCommandHandler(bridge)
    for (const id of ['../etc/passwd', 'nano;rm', 'a'.repeat(80), 'NanoCoder']) {
      const lines = await handler(`SONIC CAPSULE VERIFY ${id}`)
      expect(lines[0].role).toBe('error')
    }
    expect(bridge.verifyCapsule).not.toHaveBeenCalled()
  })

  it('reports usage errors for incomplete verbs', async () => {
    const handler = createSonicCommandHandler(fakeBridge())
    expect((await handler('SONIC CAPSULE VERIFY'))[0].text).toContain('Usage')
    expect((await handler('SONIC DEPOT ROLLBACK'))[0].text).toContain('Usage')
  })

  it('surfaces bridge failures as one error line', async () => {
    const handler = createSonicCommandHandler(
      fakeBridge({
        depotStatus: vi.fn(async () => {
          throw new Error('depot manifest unreadable')
        }),
      }),
    )
    const lines = await handler('SONIC DEPOT STATUS')
    expect(lines).toHaveLength(1)
    expect(lines[0].role).toBe('error')
    expect(lines[0].text).toContain('depot manifest unreadable')
  })

  it('rejects unknown SONIC verbs', async () => {
    const handler = createSonicCommandHandler(fakeBridge())
    const lines = await handler('SONIC PRUNE EVERYTHING')
    expect(lines[0].role).toBe('error')
    expect(lines[0].text).toContain('Unknown SONIC command')
  })
})
