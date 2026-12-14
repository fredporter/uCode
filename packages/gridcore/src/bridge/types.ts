/**
 * Runtime bridge contract types — the leaf both bridge modules share.
 *
 * `runtime-bridge` builds on the Python process bridge (`python-process-bridge`)
 * and the process bridge has to describe the commands it dispatches and the
 * results it returns. Keeping that description here means the two modules never
 * import each other: the dependency only ever runs one way.
 *
 * Everything is type-only, so this module adds no runtime weight.
 */

import type { OutputLine } from '../terminal/terminal-surface'
import type { TeletextPage } from '../teletext/teletext-surface'

/**
 * Which backend owns dispatch for a `RuntimeBridge`:
 * - `'process'` — live Python `gridcore_adapter` subprocess (real dispatch);
 * - `'websocket'` — JSON-command WebSocket (`connectWebSocket`);
 * - `'in-process'` — injected dispatcher, or the labelled local-demo
 *   dispatcher when none is injected;
 * - `'mock'` — legacy alias kept for compatibility; never assigned by the
 *   bridge itself (an explicit `mode: 'mock'` option is normalised to
 *   `'in-process'` in the constructor).
 */
export type BridgeMode = 'in-process' | 'websocket' | 'process' | 'mock'

export interface BridgeMessage {
  type: 'command' | 'output' | 'teletext-load' | 'teletext-page' | 'error'
  payload: unknown
}

export interface CommandResult {
  output: string | string[] | OutputLine[]
  teletextPage?: number
}

export interface GridStateCell {
  char: string
  fg: string | number
  bg: string | number
}

export interface GridState {
  width: number
  height: number
  cells: GridStateCell[][]
}

export type CommandDispatcher = (command: string) => CommandResult | Promise<CommandResult>

export interface RuntimeBridgeOptions {
  mode?: BridgeMode
  dispatcher?: CommandDispatcher
  /** Optional teletext page loader for in-process/mock mode. */
  teletextLoader?: (page: number) => TeletextPage | Promise<TeletextPage | null> | null
}
