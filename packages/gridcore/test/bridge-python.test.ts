import { execSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { PythonProcessBridge } from '../src/bridge/python-process-bridge'
import { createProcessBridge } from '../src/bridge/runtime-bridge'

function hasPython(): boolean {
  try {
    execSync('python3 --version', { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

// Skip the whole suite when no Python interpreter is available.
const describeBridge = hasPython() ? describe : describe.skip

describeBridge('PythonProcessBridge (integration)', () => {
  it('dispatches commands, loads teletext pages, and reads grid state', async () => {
    const proc = new PythonProcessBridge()
    const dispatch = await proc.start()

    const setResult = await dispatch('GRID SET 2 2 #')
    expect(setResult.output).toContain("Set (2,2)")

    const getResult = await dispatch('GRID GET 2 2')
    expect(getResult.output).toContain("(2,2) = '#'")

    const teleResult = await dispatch('TELETEXT.PAGE 200')
    expect(teleResult.teletextPage).toBe(200)

    const vaultResult = await dispatch('VAULT.LIST')
    expect(Array.isArray(vaultResult.output)).toBe(true)

    const capsuleResult = await dispatch('CAPSULE.LIST')
    expect(Array.isArray(capsuleResult.output)).toBe(true)

    const capRunResult = await dispatch('CAPSULE.RUN nethack')
    expect(capRunResult.output).toContain("Launching capsule 'nethack'...")

    const page = await proc.teletextPage(100)
    expect(page?.page).toBe(100)
    expect(page?.title).toContain('Main Index')

    const grid = await proc.gridState()
    expect(grid.width).toBeGreaterThan(0)
    expect(grid.height).toBeGreaterThan(0)

    proc.stop()
  }, 15000)

  // Sprint 1 acceptance through the public RuntimeBridge surface (not just
  // PythonProcessBridge directly): createProcessBridge must report process
  // mode, loadTeletextPage must reach the Python teletext_page RPC, and
  // session state (GRID SET/GET, resetSession, getGridState) must round-trip
  // over the single shared SessionState in the subprocess.
  it('RuntimeBridge via createProcessBridge: real dispatch + teletext RPC + session', async () => {
    const bridge = await createProcessBridge()
    try {
      expect(bridge.getMode()).toBe('process')
      expect(bridge.usesLocalDemoDispatcher()).toBe(false)
      expect(bridge.fallbackReason).toBe('')

      const outputs: unknown[] = []
      const navs: unknown[] = []
      bridge.on('command-output', (o) => { outputs.push(o) })
      bridge.on('teletext-navigate', (p) => { navs.push(p) })

      await bridge.sendCommand('HELP')
      expect(String(outputs.at(-1))).toContain('CEEFax'.toUpperCase())
      expect(String(outputs.at(-1))).not.toContain('local demo')

      await bridge.sendCommand('GRID SET 3 3 #')
      expect(String(outputs.at(-1))).toContain("Set (3,3) to '#'")
      await bridge.sendCommand('GRID GET 3 3')
      expect(String(outputs.at(-1))).toContain("(3,3) = '#'")

      await bridge.sendCommand('CEEFAX 400')
      expect(navs.at(-1)).toBe(400)

      const page400 = await bridge.loadTeletextPage(400)
      expect(page400?.page).toBe(400)
      expect(page400?.title).toContain('Vault')

      const page100 = await bridge.loadTeletextPage(100)
      expect(page100?.page).toBe(100)
      expect(page100?.title).toContain('Main Index')

      // Unknown route: RPC yields null (no loader injected here).
      expect(await bridge.loadTeletextPage(999)).toBeNull()

      const grid = await bridge.getGridState()
      expect(grid?.width).toBeGreaterThan(0)
      expect(grid?.height).toBeGreaterThan(0)
      expect(grid?.cells[3]?.[3]?.char).toBe('#')

      expect(await bridge.resetSession()).toContain('reset')
      await bridge.sendCommand('GRID GET 3 3')
      expect(String(outputs.at(-1))).toContain("(3,3) = ' '")
    } finally {
      bridge.stopProcessBridge()
    }
    expect(bridge.getMode()).toBe('in-process')
  }, 20000)
})
