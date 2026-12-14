import type { TeletextPage } from '../teletext/teletext-surface'
import { PythonProcessBridge, type PythonBridgeOptions } from './python-process-bridge'
import type {
  BridgeMode,
  CommandDispatcher,
  CommandResult,
  GridState,
  RuntimeBridgeOptions,
} from './types'

// ── Types ─────────────────────────────────────────────────────────
//
// The contract types live in `./types` so the process bridge can describe the
// commands it dispatches without importing this module, which imports it.
// Re-exported here because `@udos/gridcore` publishes them from this entry.

export type {
  BridgeMessage,
  BridgeMode,
  CommandDispatcher,
  CommandResult,
  GridState,
  GridStateCell,
  RuntimeBridgeOptions,
} from './types'

// ── Default in-process dispatcher (LOCAL DEMO ONLY) ──────────────
//
// `defaultDispatcher` is the canned, in-process demo dispatcher used when
// no live backend is wired: `new TerminalSurface()` local mode, tests, and
// the websocket/process fallbacks below. Its replies are labelled
// "(local demo)" in HELP so they can never be mistaken for real runtime
// output. The real dispatch paths are:
//   - remote PTY: `ucode_runtime/terminal_runtime.py` (shell-first,
//     `basic`/`QUIT` cycle) via `TerminalTransport` — the Terminal
//     widget's single dispatch owner when a WS URL is set; and
//   - process bridge: `runtimes/basic/bridge/gridcore_adapter.py`
//     `dispatch_command` (SessionState-backed) via `createProcessBridge`.
// Retiring or rewiring this mock is Sprint 1 territory ([e35fe] narrow
// residual); this round only labels it honestly (Sprint 2 T1).
// Verb inventory is pinned by `test/bridge.test.ts` (`LOCAL_DEMO_VERBS`).

/** Verbs served by the local-demo dispatcher (HELP order). */
export const LOCAL_DEMO_VERBS = [
  'HELP', 'BEEP', 'RENUM', 'GRID', 'LAYER', 'MAP', 'WORLD', 'VAULT',
  'VAULT.OPEN', 'VAULT.LIST', 'CEEFAX', 'TELETEXT.PAGE', 'CAPSULE.LIST',
  'CAPSULE.GET', 'CAPSULE.RUN', 'UVOX', 'SKIN', 'LENS', 'QUIT',
] as const;

/** Status line identifying local-demo (canned) dispatch, shown in HELP. */
export const LOCAL_DEMO_LABEL = 'local demo dispatcher (canned replies; real output via the PTY or process bridge)';

const HELP_TEXT = `Commands (local demo): ${LOCAL_DEMO_VERBS.join(' ')}.\n(${LOCAL_DEMO_LABEL})`;

function defaultDispatcher(command: string): CommandResult {
  const upper = command.toUpperCase().trim()

  if (upper === 'HELP') return { output: HELP_TEXT }
  if (upper === 'BEEP') return { output: '\x07' }
  if (upper === 'QUIT') return { output: 'Goodbye.' }
  if (upper === 'CEEFAX' || upper === 'TELETEXT') return { output: 'Loading Teletext Reader...', teletextPage: 100 }
  if (upper.startsWith('CEEFAX ')) {
    const page = parseInt(upper.slice(7).trim(), 10)
    if (!isNaN(page) && page >= 100) return { output: 'Loading page ' + page + '...', teletextPage: page }
    return { output: 'Usage: CEEFAX [page number]' }
  }
  if (upper === 'TELETEXT.PAGE') return { output: 'Usage: TELETEXT.PAGE <page number>' }
  if (upper.startsWith('TELETEXT.PAGE ')) {
    const page = parseInt(upper.slice(14).trim(), 10)
    if (!isNaN(page) && page >= 100) return { output: 'Loading page ' + page + '...', teletextPage: page }
    return { output: 'Usage: TELETEXT.PAGE <page number>' }
  }
  if (upper === 'VAULT.LIST') {
    return {
      output: [
        'Vault Documents & Keys:',
        '  notes/daily.md',
        '  notes/tasks.md',
        '  ollama_endpoint',
        '  hivemind_api_key',
        '  openrouter_api_key',
      ],
    }
  }
  if (upper === 'VAULT.OPEN') return { output: 'Usage: VAULT.OPEN <path>' }
  if (upper.startsWith('VAULT.OPEN ')) {
    const docPath = command.trim().slice(11).trim().replace(/^["']|["']$/g, '')
    if (docPath) return { output: `Opened vault document: ${docPath}` }
    return { output: 'Usage: VAULT.OPEN <path>' }
  }
  if (upper === 'CAPSULE.LIST' || upper === 'CAPSULE LIST') {
    return {
      output: [
        'Registered Capsules:',
        '  nethack     Amiga NetHack capsule (16x16 tiles, LENS bridge)',
        '  repton      Repton capsule (2D tile-based puzzle)',
        '  elite       Elite Wireframe capsule',
        '  eamon       Eamon Text & Tile Adventure capsule',
        '  uconstruct  uConstruct Spatial Construction capsule',
      ],
    }
  }
  if (upper === 'CAPSULE.GET') return { output: 'Usage: CAPSULE.GET <symbol> or CAPSULE.GET <capsule> <symbol>' }
  if (upper.startsWith('CAPSULE.GET ')) {
    const args = command.trim().slice(12).trim().split(/\s+/)
    if (args.length === 1 && args[0]) {
      return { output: `CAPSULE symbol ${args[0]} = 0` }
    } else if (args.length >= 2) {
      return { output: `CAPSULE [${args[0]}] symbol ${args[1]} = 0` }
    }
    return { output: 'Usage: CAPSULE.GET <symbol> or CAPSULE.GET <capsule> <symbol>' }
  }
  if (upper === 'CAPSULE.RUN') return { output: 'Usage: CAPSULE.RUN <capsule_id>' }
  if (upper.startsWith('CAPSULE.RUN ')) {
    const capsuleId = command.trim().slice(12).trim().toLowerCase()
    if (capsuleId) return { output: `Launching capsule '${capsuleId}'...` }
    return { output: 'Usage: CAPSULE.RUN <capsule_id>' }
  }
  if (upper === 'VAULT') return { output: 'Usage: VAULT <key>. Keys: ollama_endpoint, hivemind_api_key, openrouter_api_key' }
  if (upper.startsWith('VAULT ')) {
    const key = upper.slice(6).trim()
    if (key === 'ollama_endpoint') return { output: 'ollama_endpoint = http://localhost:11434' }
    if (key === 'hivemind_api_key') return { output: 'hivemind_api_key = [SET]' }
    if (key === 'openrouter_api_key') return { output: 'openrouter_api_key = [SET]' }
    return { output: 'Vault key \'' + key + '\' not found.' }
  }
  if (upper === 'WORLD LIST' || upper === 'WORLD') return { output: ['Worlds:', '  default (40x25, 2 layers)', '  test-world (80x24, 3 layers)'] }
  if (upper.startsWith('WORLD NEW ')) return { output: 'World \'' + upper.slice(10).trim() + '\' created with 2 layers.' }
  if (upper === 'GRID' || upper.startsWith('GRID ')) return { output: 'GRID GET <col> <row> | GRID SET <col> <row> <char>' }
  if (upper.startsWith('GRID SET ')) {
    const parts = upper.slice(9).trim().split(/\s+/)
    if (parts.length >= 3) return { output: 'Set (' + parts[0] + ',' + parts[1] + ') to \'' + parts[2] + '\'' }
    return { output: 'Usage: GRID SET <col> <row> <char>' }
  }
  if (upper.startsWith('GRID GET ')) {
    const parts = upper.slice(9).trim().split(/\s+/)
    if (parts.length >= 2) return { output: '  (' + parts[0] + ',' + parts[1] + ') = \' \'' }
    return { output: 'Usage: GRID GET <col> <row>' }
  }
  if (upper === 'LAYER' || upper === 'LAYER LIST') return { output: ['Layers:', '  main (40x25)', '  fx (40x25)'] }
  if (upper === 'MAP' || upper === 'MAP LIST') return { output: '  (no maps loaded)' }
  if (upper === 'RENUM') return { output: 'No program loaded.' }
  if (upper === 'UVOX') return { output: 'UVox spatial algebra engine is in development.' }
  if (upper.startsWith('UVOX ')) return { output: 'UVox spatial algebra engine is in development.' }
  if (upper === 'SKIN') return { output: ['Skins: bbc, teletext, inverse, classic, dark, retro'] }
  if (upper === 'LENS') return { output: 'LENS: viewport capture/restore. Usage: LENS CAPTURE | LENS RESTORE' }
  if (upper.startsWith('GRIDSMITH CREATE_WORLD ') || upper.startsWith('WORLD CREATE ')) {
    const name = upper.includes('CREATE_WORLD ') ? upper.split('CREATE_WORLD ')[1].trim() : upper.split('WORLD CREATE ')[1].trim()
    return { output: 'World \'' + name + '\' created via GridSmith. use GRIDSMITH WORLD LIST to verify' }
  }
  if (upper === 'GRIDSMITH CREATE_GRID' || upper.startsWith('GRIDSMITH CREATE_GRID ')) {
    return { output: 'Grid created. Use GRIDSMITH CELL EDIT <grid> <x> <y> <char> to populate.' }
  }
  if (upper.startsWith('GRIDSMITH CELL EDIT ')) return { output: 'Cell edited. Use GRID GET <x> <y> to verify.' }
  if (upper.startsWith('GRIDSMITH PATHFIND ') || upper.startsWith('GRIDSMITH PATH FIND ')) return { output: 'Pathfinding dispatched. Use GRIDSMITH PATH RESULT to check.' }
  if (upper === 'GRIDSMITH TOOLS LIST') {
    return { output: ['GridSmith Tools (10 available):', '  create_world, import_basic_program, import_amos_program,', '  create_grid, edit_cell, compose_layers, export_uvox,', '  pathfind, latlon_to_ucode, ucode_to_latlon'] }
  }
  if (upper === 'GRIDSMITH COMPOSE_LAYERS' || upper.startsWith('GRIDSMITH COMPOSE ')) return { output: 'Layers composed. Viewport updated.' }
  if (upper === 'GRIDSMITH EXPORT_UVOX' || upper.startsWith('GRIDSMITH EXPORT ')) return { output: 'UVox export initiated. Check workspaces/gridcore/grids/exports/ for .uvox files.' }
  if (upper === 'GRIDSMITH LATLON_TO_UCODE' || upper.startsWith('GRIDSMITH LATLON ')) return { output: 'Use: GRIDSMITH LATLON_TO_UCODE <lat> <lon>' }
  if (upper.startsWith('GRIDSMITH LATLON_TO_UCODE ')) return { output: 'Coordinate converted. Use GRIDSMITH UCODE_TO_LATLON to reverse.' }
  if (upper === 'GRIDSMITH' || upper === 'GRIDSMITH HELP') {
    return { output: ['GridSmith Agent — world builder tools:',
      '  GRIDSMITH TOOLS LIST             List all tools',
      '  GRIDSMITH CREATE_WORLD <name>    Create a new world',
      '  GRIDSMITH CREATE_GRID [cols rows] Create a named grid',
      '  GRIDSMITH CELL EDIT <g> <x> <y> <c>  Edit a cell',
      '  GRIDSMITH PATHFIND <g> <sx> <sy> <ex> <ey>  Find path',
      '  GRIDSMITH COMPOSE_LAYERS <g>     Compose layers',
      '  GRIDSMITH EXPORT_UVOX <g> <out>  Export UVox artifact',
      '  GRIDSMITH LATLON_TO_UCODE <lat> <lon>  Convert coords',
      'Type GRIDSMITH <command> for details.'] }
  }
  return { output: 'Unknown command: ' + command + '. Type HELP for available commands.' }
}

// ── RuntimeBridge ─────────────────────────────────────────────────

/**
 * Status line identifying a bridge that fell back to the local demo because
 * the live Python process could not be started (Sprint 1 — Runtime bridge:
 * real dispatch). Shown via `bridge.fallbackReason` / the options result so
 * a fallback is never mistaken for real runtime output.
 */
export const PROCESS_BRIDGE_FALLBACK_LABEL =
  'local demo dispatcher (Python process bridge unavailable; real output via the PTY or process bridge)';

/**
 * Create a RuntimeBridge wired to a live Python process.
 * Spawns `python gridcore_adapter.py` via PythonProcessBridge and
 * replaces the mock dispatcher with real JSON-RPC dispatch.
 *
 * Clean fallback (Sprint 1): if the subprocess cannot be spawned, never
 * answers a HELP probe, or exits immediately, this resolves to an
 * in-process bridge on the labelled local-demo dispatcher (never throws)
 * with `fallbackReason` set and mode `'in-process'`. A live bridge reports
 * mode `'process'`. Session state (`resetSession`/`getGridState`) is only
 * meaningful in process mode; `loadTeletextPage` falls through to the
 * injected loader whenever the process bridge yields no page.
 */
export async function createProcessBridge(options?: PythonBridgeOptions): Promise<RuntimeBridge> {
  const proc = new PythonProcessBridge(options)
  let dispatcher: CommandDispatcher | null = null
  try {
    dispatcher = await proc.start()
  } catch {
    dispatcher = null
  }
  if (!dispatcher || !(await proc.ping())) {
    const reason =
      'Python process bridge unavailable (failed to start or probe); fell back to the local demo dispatcher.';
    try { proc.stop() } catch { /* already dead */ }
    const fallback = new RuntimeBridge()
    fallback.fallbackReason = reason
    return fallback
  }
  const friendly: CommandDispatcher = async (command: string) => {
    if (!proc.isReady()) return { output: 'Python runtime not running.' }
    return dispatcher!(command)
  };
  const result = new RuntimeBridge({ dispatcher: friendly, mode: 'process' })
  result.attachProcessBridge(proc)
  return result
}

export class RuntimeBridge {
  private mode: BridgeMode
  private dispatcher: CommandDispatcher
  private teletextLoader: ((page: number) => TeletextPage | Promise<TeletextPage | null> | null) | null
  private processBridge: PythonProcessBridge | null = null
  private listeners: Map<string, Set<(...args: unknown[]) => void>> = new Map()
  /**
   * Set only when a process-bridge start fell back to the local demo
   * (see `createProcessBridge`). Empty string = no fallback occurred.
   */
  fallbackReason = ''

  constructor(options: RuntimeBridgeOptions = {}) {
    // Normalise the legacy 'mock' alias and a bare 'process'/'websocket'
    // request with no backing transport to the honest in-process mode;
    // `attachProcessBridge` / `connectWebSocket` set the real mode.
    const requested = options.mode ?? 'in-process'
    this.mode =
      requested === 'mock' || requested === 'process' || requested === 'websocket'
        ? 'in-process'
        : requested
    this.dispatcher = options.dispatcher ?? defaultDispatcher
    this.teletextLoader = options.teletextLoader ?? null
    // An explicitly injected dispatcher with mode 'process' is honoured so
    // `createProcessBridge`'s friendly wrapper reports truthfully.
    if (options.mode === 'process' && options.dispatcher) this.mode = 'process'
  }

  // ── Event system ──

  on(event: string, fn: (...args: unknown[]) => void): void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set())
    this.listeners.get(event)!.add(fn)
  }

  off(event: string, fn: (...args: unknown[]) => void): void {
    this.listeners.get(event)?.delete(fn)
  }

  private emit(event: string, ...args: unknown[]): void {
    this.listeners.get(event)?.forEach(fn => fn(...args))
  }

  // ── Command dispatch ──

  async sendCommand(command: string): Promise<void> {
    try {
      const result = await this.dispatcher(command)
      this.emit('command-output', result.output)
      if (result.teletextPage !== undefined) this.emit('teletext-navigate', result.teletextPage)
    } catch (err) {
      this.emit('error', String(err))
    }
  }

  /**
   * Load a teletext page. Priority: live Python `teletext_page` RPC
   * (process mode) → injected `teletextLoader` → null. A process bridge
   * that yields no page (unknown route, dead subprocess, RPC error) falls
   * through to the loader instead of masking it — clean fallback.
   */
  async loadTeletextPage(pageNumber: number): Promise<TeletextPage | null> {
    if (this.processBridge?.isReady()) {
      try {
        const page = await this.processBridge.teletextPage(pageNumber)
        if (page) return page
      } catch { /* fall through to the injected loader */ }
    }
    if (this.teletextLoader) {
      try { return await this.teletextLoader(pageNumber) } catch { return null }
    }
    return null
  }

  /** Reset the live session (only meaningful with a process bridge). */
  async resetSession(): Promise<string> {
    if (this.processBridge) {
      try { return await this.processBridge.resetSession() } catch { return 'Session reset failed.' }
    }
    return 'No live session (in-process mode).'
  }

  /** Read the current grid state (only meaningful with a process bridge). */
  async getGridState(): Promise<GridState | null> {
    if (this.processBridge) {
      try { return await this.processBridge.gridState() } catch { return null }
    }
    return null
  }

  /** Attach a live Python process bridge (used by createProcessBridge). */
  attachProcessBridge(proc: PythonProcessBridge): void {
    this.processBridge = proc
    this.mode = 'process'
    this.fallbackReason = ''
    const dispatcher = proc.getDispatcher()
    if (dispatcher) this.dispatcher = dispatcher
  }

  getProcessBridge(): PythonProcessBridge | null {
    return this.processBridge
  }

  getDispatcher(): CommandDispatcher { return this.dispatcher }
  setDispatcher(dispatcher: CommandDispatcher): void { this.dispatcher = dispatcher }
  getMode(): BridgeMode { return this.mode }

  /**
   * True while the bridge still runs the canned local-demo dispatcher
   * (Sprint 2 T1): no injected dispatcher, no process bridge, no live
   * websocket. Hosts use this to label the Terminal status honestly
   * ("local demo") instead of implying real runtime output.
   */
  usesLocalDemoDispatcher(): boolean {
    return this.dispatcher === defaultDispatcher && !this.processBridge
  }

  async connectWebSocket(url: string): Promise<void> {
    // A websocket dispatch owner replaces any process bridge: stop it so
    // `getMode()`/`usesLocalDemoDispatcher()` never describe two owners.
    if (this.processBridge) {
      try { this.processBridge.stop() } catch { /* already dead */ }
      this.processBridge = null
    }
    this.mode = 'websocket'
    try {
      const ws = new WebSocket(url)
      this._ws = ws
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg.type === 'command-output') this.emit('command-output', msg.payload)
          else if (msg.type === 'teletext-navigate') this.emit('teletext-navigate', msg.payload)
          else if (msg.type === 'error') this.emit('error', msg.payload)
        } catch { this.emit('command-output', event.data) }
      }
      this.dispatcher = async (command: string) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ command }))
        return { output: '' }
      }
      await new Promise<void>((resolve, reject) => {
        ws.onopen = () => resolve()
        ws.onerror = () => reject(new Error('WebSocket connection failed'))
        setTimeout(() => reject(new Error('WebSocket connection timeout')), 5000)
      })
    } catch (err) {
      // Clean fallback: mode returns to in-process on the labelled local
      // demo dispatcher and the half-open socket is cleared. Never leave
      // mode='websocket' dangling over a dead socket.
      this.mode = 'in-process'
      this.dispatcher = defaultDispatcher
      if (this._ws) { try { this._ws.close() } catch { /* ignore */ } this._ws = null }
      throw err
    }
  }

  disconnectWebSocket(): void {
    if (this._ws) { this._ws.close(); this._ws = null }
    this.mode = 'in-process'
    this.dispatcher = defaultDispatcher
  }

  stopProcessBridge(): void {
    if (this.processBridge) {
      this.processBridge.stop()
      this.processBridge = null
    }
    this.mode = 'in-process'
    this.dispatcher = defaultDispatcher
  }

  private _ws: WebSocket | null = null
}
