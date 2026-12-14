import { describe, expect, it, vi } from 'vitest'
import {
  LOCAL_DEMO_LABEL,
  LOCAL_DEMO_VERBS,
  PROCESS_BRIDGE_FALLBACK_LABEL,
  RuntimeBridge,
  createProcessBridge,
} from '../src/bridge/runtime-bridge'
import type { TeletextPage } from '../src/teletext/teletext-surface'

const PAGE: TeletextPage = {
  page: 100,
  title: 'Test Page',
  header: 'uCode 100  Test',
  content: ['Line 1'],
  fasttext: [],
}

describe('RuntimeBridge', () => {
  it('dispatches commands through the injected dispatcher', async () => {
    const seen: string[] = []
    const bridge = new RuntimeBridge({
      dispatcher: (cmd) => {
        seen.push(cmd)
        return { output: 'ok:' + cmd }
      },
    })
    let emitted: unknown = null
    bridge.on('command-output', (o) => { emitted = o })

    await bridge.sendCommand('HELP')
    expect(seen).toEqual(['HELP'])
    expect(emitted).toBe('ok:HELP')
  })

  it('emits teletext-navigate when the dispatcher returns a page', async () => {
    const bridge = new RuntimeBridge({
      dispatcher: () => ({ output: 'Loading...', teletextPage: 400 }),
    })
    let nav: unknown = null
    bridge.on('teletext-navigate', (p) => { nav = p })

    await bridge.sendCommand('CEEFAX 400')
    expect(nav).toBe(400)
  })

  it('loads teletext pages via the injected loader', async () => {
    const bridge = new RuntimeBridge({
      teletextLoader: (n) => (n === 100 ? PAGE : null),
    })
    expect(await bridge.loadTeletextPage(100)).toBe(PAGE)
    expect(await bridge.loadTeletextPage(999)).toBeNull()
  })

  it('returns null when no loader and no process bridge', async () => {
    const bridge = new RuntimeBridge()
    expect(await bridge.loadTeletextPage(100)).toBeNull()
  })

  it('returns null grid state without a process bridge', async () => {
    const bridge = new RuntimeBridge()
    expect(await bridge.getGridState()).toBeNull()
  })

  it('reports in-process mode by default', () => {
    expect(new RuntimeBridge().getMode()).toBe('in-process')
  })

  // Sprint 1 — Runtime bridge: real dispatch. Mode must describe the
  // backend that actually owns dispatch: process only with a live
  // subprocess, websocket only while connected, in-process otherwise.
  // The legacy 'mock' alias and bare transport requests without a
  // backing transport normalise to in-process.
  describe('Sprint 1: unified mode + clean fallback', () => {
    it('normalises legacy/mock modes to in-process', () => {
      expect(new RuntimeBridge({ mode: 'mock' }).getMode()).toBe('in-process')
      expect(new RuntimeBridge({ mode: 'process' }).getMode()).toBe('in-process')
      expect(new RuntimeBridge({ mode: 'websocket' }).getMode()).toBe('in-process')
      expect(new RuntimeBridge({ mode: 'in-process' }).getMode()).toBe('in-process')
    })

    it('honours an injected process dispatcher as process mode', () => {
      const bridge = new RuntimeBridge({
        mode: 'process',
        dispatcher: () => ({ output: 'real' }),
      })
      expect(bridge.getMode()).toBe('process')
      expect(bridge.usesLocalDemoDispatcher()).toBe(false)
    })

    it('attachProcessBridge switches mode to process and clears fallback', () => {
      const bridge = new RuntimeBridge()
      bridge.fallbackReason = 'stale'
      const proc = {
        isReady: () => true,
        getDispatcher: () => () => ({ output: 'from python' }),
        teletextPage: async () => PAGE,
        resetSession: async () => 'Session reset.',
        gridState: async () => ({ width: 1, height: 1, cells: [] }),
        stop: () => {},
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      bridge.attachProcessBridge(proc as any)
      expect(bridge.getMode()).toBe('process')
      expect(bridge.fallbackReason).toBe('')
      expect(bridge.usesLocalDemoDispatcher()).toBe(false)
    })

    it('stopProcessBridge returns to in-process local demo', () => {
      const bridge = new RuntimeBridge()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      bridge.attachProcessBridge({
        isReady: () => true,
        getDispatcher: () => () => ({ output: 'from python' }),
        stop: vi.fn(),
      } as any)
      bridge.stopProcessBridge()
      expect(bridge.getMode()).toBe('in-process')
      expect(bridge.usesLocalDemoDispatcher()).toBe(true)
      expect(bridge.getProcessBridge()).toBeNull()
    })

    it('loadTeletextPage prefers the process RPC and falls through to the loader', async () => {
      const calls: number[] = []
      const bridge = new RuntimeBridge({ teletextLoader: (n) => { calls.push(n); return PAGE } })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      bridge.attachProcessBridge({
        isReady: () => true,
        getDispatcher: () => () => ({ output: 'x' }),
        // Unknown route: RPC yields no page -> loader must serve it.
        teletextPage: async () => null,
        stop: () => {},
      } as any)
      expect(await bridge.loadTeletextPage(999)).toBe(PAGE)
      expect(calls).toEqual([999])
    })

    it('createProcessBridge falls back cleanly when the interpreter is missing', async () => {
      const bridge = await createProcessBridge({ python: 'definitely-not-a-python-ucode-xyz' })
      expect(bridge.getMode()).toBe('in-process')
      expect(bridge.usesLocalDemoDispatcher()).toBe(true)
      expect(bridge.fallbackReason).toContain('local demo')
      expect(PROCESS_BRIDGE_FALLBACK_LABEL).toContain('local demo')
      // Fallback dispatch is the labelled demo, never a dead RPC.
      let output: unknown = null
      bridge.on('command-output', (o) => { output = o })
      await bridge.sendCommand('HELP')
      expect(String(output)).toContain('local demo')
      expect(await bridge.loadTeletextPage(100)).toBeNull()
      expect(await bridge.getGridState()).toBeNull()
      expect(await bridge.resetSession()).toContain('No live session')
    }, 15000)
  })

  // Sprint 2 T1 inventory: the default in-process dispatcher is a canned
  // LOCAL DEMO (keep-and-label, operator Q3 recommended option). Every
  // HELP verb must answer with a non-"Unknown command" result, and HELP
  // itself must carry the local-demo label so canned output is never
  // mistaken for real runtime output. Real dispatch lives in the remote
  // PTY (ucode_runtime/terminal_runtime.py) and the process bridge
  // (gridcore_adapter.py dispatch_command); a mocked-out verb here is a
  // test failure, not a silent gap.
  describe('Sprint 2 T1: local-demo dispatcher inventory', () => {
    // One representative invocation per LOCAL_DEMO_VERBS entry. Verbs with
    // required arguments get the minimal valid form so the reply is the
    // verb's real (canned) behaviour, not a usage error.
    const INVOCATIONS: Record<string, string> = {
      HELP: 'HELP',
      BEEP: 'BEEP',
      RENUM: 'RENUM',
      GRID: 'GRID',
      LAYER: 'LAYER',
      MAP: 'MAP',
      WORLD: 'WORLD',
      VAULT: 'VAULT',
      'VAULT.OPEN': 'VAULT.OPEN notes/tasks.md',
      'VAULT.LIST': 'VAULT.LIST',
      CEEFAX: 'CEEFAX',
      'TELETEXT.PAGE': 'TELETEXT.PAGE 300',
      'CAPSULE.LIST': 'CAPSULE.LIST',
      'CAPSULE.GET': 'CAPSULE.GET hero_x',
      'CAPSULE.RUN': 'CAPSULE.RUN nethack',
      UVOX: 'UVOX',
      SKIN: 'SKIN',
      LENS: 'LENS',
      QUIT: 'QUIT',
    }

    it('exports the full verb inventory (HELP order)', () => {
      expect([...LOCAL_DEMO_VERBS]).toEqual([
        'HELP', 'BEEP', 'RENUM', 'GRID', 'LAYER', 'MAP', 'WORLD', 'VAULT',
        'VAULT.OPEN', 'VAULT.LIST', 'CEEFAX', 'TELETEXT.PAGE', 'CAPSULE.LIST',
        'CAPSULE.GET', 'CAPSULE.RUN', 'UVOX', 'SKIN', 'LENS', 'QUIT',
      ])
    })

    it('flags the default bridge as running the local-demo dispatcher', () => {
      expect(new RuntimeBridge().usesLocalDemoDispatcher()).toBe(true)
      const injected = new RuntimeBridge({ dispatcher: () => ({ output: 'real' }) })
      expect(injected.usesLocalDemoDispatcher()).toBe(false)
    })

    it('HELP labels local-demo mode honestly', async () => {
      const bridge = new RuntimeBridge()
      let output: unknown = null
      bridge.on('command-output', (o) => { output = o })
      await bridge.sendCommand('HELP')
      const text = Array.isArray(output) ? output.join('\n') : String(output)
      expect(text).toContain('local demo')
      expect(text).toContain(LOCAL_DEMO_LABEL)
      for (const verb of LOCAL_DEMO_VERBS) expect(text).toContain(verb)
    })

    it('every inventoried verb maps to a non-canned-failure reply', async () => {
      const bridge = new RuntimeBridge()
      const outputs = new Map<string, unknown>()
      bridge.on('command-output', (o) => { outputs.set('last', o) })
      for (const verb of LOCAL_DEMO_VERBS) {
        const invocation = INVOCATIONS[verb]
        expect(invocation, `missing invocation for ${verb}`).toBeDefined()
        await bridge.sendCommand(invocation)
        const out = outputs.get('last')
        const text = Array.isArray(out) ? out.join('\n') : String(out)
        expect(text, `${verb} (${invocation}) routed to Unknown command`).not.toContain('Unknown command')
        expect(text.length, `${verb} produced empty output`).toBeGreaterThan(0)
      }
    })
  })

  describe('defaultDispatcher BBC BASIC extended syntax', () => {
    it('handles TELETEXT.PAGE navigation', async () => {
      const bridge = new RuntimeBridge()
      let nav: unknown = null
      let output: unknown = null
      bridge.on('teletext-navigate', (p) => { nav = p })
      bridge.on('command-output', (o) => { output = o })

      await bridge.sendCommand('TELETEXT.PAGE 300')
      expect(nav).toBe(300)
      expect(output).toBe('Loading page 300...')

      await bridge.sendCommand('TELETEXT.PAGE')
      expect(output).toBe('Usage: TELETEXT.PAGE <page number>')
    })

    it('handles VAULT.OPEN and VAULT.LIST verbs', async () => {
      const bridge = new RuntimeBridge()
      let output: unknown = null
      bridge.on('command-output', (o) => { output = o })

      await bridge.sendCommand('VAULT.LIST')
      expect(Array.isArray(output)).toBe(true)
      expect(output).toContain('Vault Documents & Keys:')

      await bridge.sendCommand('VAULT.OPEN notes/tasks.md')
      expect(output).toBe('Opened vault document: notes/tasks.md')

      await bridge.sendCommand('VAULT.OPEN')
      expect(output).toBe('Usage: VAULT.OPEN <path>')
    })

    it('handles CAPSULE.LIST, CAPSULE.GET, and CAPSULE.RUN verbs', async () => {
      const bridge = new RuntimeBridge()
      let output: unknown = null
      bridge.on('command-output', (o) => { output = o })

      await bridge.sendCommand('CAPSULE.LIST')
      expect(Array.isArray(output)).toBe(true)
      expect((output as string[]).some((line) => line.includes('nethack'))).toBe(true)

      await bridge.sendCommand('CAPSULE.GET hero_x')
      expect(output).toBe('CAPSULE symbol hero_x = 0')

      await bridge.sendCommand('CAPSULE.GET nethack hero_hp')
      expect(output).toBe('CAPSULE [nethack] symbol hero_hp = 0')

      await bridge.sendCommand('CAPSULE.RUN nethack')
      expect(output).toBe("Launching capsule 'nethack'...")

      await bridge.sendCommand('CAPSULE.RUN')
      expect(output).toBe('Usage: CAPSULE.RUN <capsule_id>')
    })
  })
})
