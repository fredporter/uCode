import type { Cell, Grid } from '@udos/gridcore'
import {
  actionFromKey,
  liveStatusAttributes,
  segmentGraphemes,
  TerminalSurface,
  RuntimeBridge,
  TerminalTransport,
  type TerminalConnectionState,
  type OutputLine,
} from '@udos/gridcore'
import { DOMViewport } from '../dom/DOMViewport'
import { ViewportWidget, type CanvasViewportOptions } from '../core/ViewportWidget'

export interface TerminalWidgetOptions extends CanvasViewportOptions {
  surface?: TerminalSurface
  bridge?: RuntimeBridge
  onTeletextNavigate?: (page: number) => void
  /**
   * Remote PTY WebSocket URL (Sprint 2 T4). When set, the widget drives the
   * unified shell-first PTY in raw-stream mode and is the single dispatch
   * owner (no mock-bridge double-send). When absent, local mode is used.
   */
  terminalWsUrl?: string
  /** Host-supplied session id for reconnect (never invented storage). */
  terminalSessionId?: string
  /** Create the transport with a custom socket factory (tests). */
  transportFactory?: (url: string, sessionId: string | undefined, cols: number, rows: number) => TerminalTransport
}

function makeDefaultTransport(url: string, sessionId: string | undefined, cols: number, rows: number, handlers: ConstructorParameters<typeof TerminalTransport>[0]['handlers']): TerminalTransport {
  return new TerminalTransport({ url, sessionId, cols, rows, handlers })
}

/**
 * Normalise text entering the PTY (paste, IME commit, touch-keyboard input):
 * strip ANSI escape sequences and C0 controls except tab/CR/LF. Printable
 * text — including non-ASCII letters a soft keyboard or IME commits — is
 * forwarded whole; the earlier ASCII-only gate silently dropped IME text.
 */
export function normalizePaste(text: string): string {
  return text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
}

export class TerminalWidget extends ViewportWidget {
  private viewport: DOMViewport
  private surface: TerminalSurface
  private bridge: RuntimeBridge
  private inputElement: HTMLTextAreaElement | null = null
  private onTeletextNavigate?: (page: number) => void
  private transport: TerminalTransport | null = null
  private transportFactory: TerminalWidgetOptions['transportFactory']
  private terminalWsUrl: string | undefined
  private terminalSessionId: string | undefined
  private statusEl: HTMLSpanElement | null = null
  private buttons = new Map<string, HTMLButtonElement>()
  private controlsEl: HTMLDivElement | null = null
  private composing = false
  private resizeObserver: { disconnect(): void } | null = null
  private attachedContainer: HTMLElement | null = null

  constructor(options: TerminalWidgetOptions) {
    super(options)
    this.surface = options.surface ?? new TerminalSurface({
      cols: options.width ? Math.floor(options.width / 24) : 48,
      rows: options.height ? Math.floor(options.height / 24) : 27,
    })
    this.bridge = options.bridge ?? new RuntimeBridge()
    this.onTeletextNavigate = options.onTeletextNavigate
    this.terminalWsUrl = options.terminalWsUrl
    this.terminalSessionId = options.terminalSessionId
    this.transportFactory = options.transportFactory
    this.viewport = new DOMViewport(options)
    this.surface.onDisplayChange(() => { this.viewport.render(this.surface.getGrid()) })
    this.bridge.on('command-output', (output: unknown) => {
      if (this.isRemote()) return // remote mode: single dispatch owner
      if (typeof output === 'string') this.surface.writeLine(output, 'output')
      else if (Array.isArray(output)) {
        for (const line of output) {
          if (typeof line === 'string') this.surface.writeLine(line, 'output')
          else if (line && typeof line === 'object' && 'text' in (line as Record<string, unknown>)) {
            const ol = line as { text: string; role: OutputLine['role'] }
            this.surface.writeLine(ol.text, ol.role)
          }
        }
      }
    })
    this.bridge.on('teletext-navigate', (page: unknown) => {
      const pageNum = typeof page === 'number' ? page : parseInt(String(page), 10)
      if (!isNaN(pageNum)) this.onTeletextNavigate?.(pageNum)
    })
    if (this.terminalWsUrl) this.createTransport()
  }

  isRemote(): boolean { return !!this.terminalWsUrl }

  private createTransport(): void {
    if (!this.terminalWsUrl) return
    const handlers = {
      onOutput: (data: string) => this.surface.feedStream(data),
      onReady: () => this.updateControls(),
      onError: (message: string) => { this.surface.feedStream(`\r\n${message}\r\n`); this.updateControls() },
      onStateChange: () => this.updateControls(),
    }
    this.transport = this.transportFactory
      ? this.transportFactory(this.terminalWsUrl, this.terminalSessionId, this.surface.cols, this.surface.rows)
      : makeDefaultTransport(this.terminalWsUrl, this.terminalSessionId, this.surface.cols, this.surface.rows, handlers)
    // When a custom factory is used, wire handlers by reconnecting is complex;
    // the factory receives no handlers, so tests drive getTransport() directly.
    if (this.transportFactory) {
      // Rebuild with handlers bound via the public handler setters if present.
      const t = this.transport as unknown as { setHandlers?: (h: typeof handlers) => void }
      t.setHandlers?.(handlers)
    }
  }

  /** Connect (or reconnect) the remote transport. No-op in local mode. */
  connectTerminal(): void {
    if (!this.transport && this.terminalWsUrl) this.createTransport()
    this.transport?.connect()
    this.updateControls()
  }

  disconnectTerminal(): void {
    this.transport?.disconnect()
    this.updateControls()
  }

  reconnectTerminal(): void {
    if (!this.transport && this.terminalWsUrl) this.createTransport()
    this.transport?.reconnect()
    this.updateControls()
  }

  stopTerminal(): void { this.transport?.stop(); this.updateControls() }
  restartTerminal(): void { this.transport?.restart(); this.updateControls() }
  /** Clear is local-view only (decision D5); never writes to the PTY. */
  clearTerminal(): void { this.surface.clear() }

  getTransport(): TerminalTransport | null { return this.transport }
  getConnectionState(): TerminalConnectionState | 'local' {
    return this.transport ? this.transport.getState() : 'local'
  }

  private updateControls(): void {
    const state = this.getConnectionState()
    const remote = this.isRemote()
    if (this.statusEl) {
      this.statusEl.textContent = remote ? `Terminal: ${state}` : 'Terminal: local'
      const attrs = liveStatusAttributes(); this.statusEl.setAttribute('role', attrs.role); this.statusEl.setAttribute('aria-live', attrs['aria-live']); this.statusEl.setAttribute('aria-atomic', attrs['aria-atomic'])
    }
    const setDisabled = (name: string, disabled: boolean) => {
      const btn = this.buttons.get(name)
      if (btn) (btn as unknown as { disabled: boolean }).disabled = disabled
    }
    setDisabled('Reconnect', !(remote && (state === 'closed' || state === 'error')))
    setDisabled('Clear', false)
    setDisabled('Stop', !(remote && state === 'ready'))
    setDisabled('Restart', !(remote && state === 'ready'))
    setDisabled('Run', !(remote && (state === 'closed' || state === 'error' || state === 'stopped')))
  }

  /** Build the status + control bar (created by attachKeyboardInput). */
  private buildControls(container: HTMLElement): void {
    if (this.controlsEl) return
    const bar = document.createElement('div')
    this.statusEl = document.createElement('span')
    this.statusEl.textContent = 'Terminal: local'
    const attrs = liveStatusAttributes(); this.statusEl.setAttribute('role', attrs.role); this.statusEl.setAttribute('aria-live', attrs['aria-live']); this.statusEl.setAttribute('aria-atomic', attrs['aria-atomic'])
    bar.appendChild(this.statusEl)
    const mk = (label: string, action: () => void) => {
      const btn = document.createElement('button')
      btn.textContent = label
      btn.addEventListener('click', () => { action(); this.updateControls() })
      bar.appendChild(btn)
      this.buttons.set(label, btn as unknown as HTMLButtonElement)
      return btn
    }
    mk('Run', () => this.connectTerminal())
    mk('Reconnect', () => this.reconnectTerminal())
    mk('Clear', () => this.clearTerminal())
    mk('Stop', () => this.stopTerminal())
    mk('Restart', () => this.restartTerminal())
    container.appendChild(bar)
    this.controlsEl = bar as unknown as HTMLDivElement
    this.updateControls()
  }

  /** Forward one keyboard event; returns true when handled. */
  handleKeyDown(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; preventDefault?: () => void }): boolean {
    const pd = () => e.preventDefault?.()
    if (this.composing) return false
    if (this.isRemote()) {
      const transport = this.transport
      if (!transport || transport.getState() !== 'ready') return false
      const send = (data: string) => { pd(); transport.input(data); return true }
      if (e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase()
        // Sprint 2 T7: Ctrl-D (EOF), Ctrl-Z (suspend), Ctrl-H (backspace
        // alias) join the classic readline set.
        const ctrl: Record<string, string> = { c: '\x03', l: '\x0c', a: '\x01', e: '\x05', k: '\x0b', u: '\x15', w: '\x17', d: '\x04', z: '\x1a', h: '\x08' }
        if (ctrl[k]) return send(ctrl[k])
      }
      switch (e.key) {
        case 'Enter': return send('\r')
        case 'Backspace': return send('\x7f')
        case 'Tab': return send('\t')
        case 'ArrowUp': return send('\x1b[A')
        case 'ArrowDown': return send('\x1b[B')
        case 'ArrowRight': return send('\x1b[C')
        case 'ArrowLeft': return send('\x1b[D')
        case 'Home': return send('\x1b[H')
        case 'End': return send('\x1b[F')
        case 'Delete': return send('\x1b[3~')
        case 'PageUp': pd(); this.surface.scrollUp(10); return true
        case 'PageDown': pd(); this.surface.scrollDown(10); return true
        case 'Escape': return send('\x1b')
        default:
          // Grapheme-safe (F5 CP4): send one whole cluster, not one UTF-16
          // code unit — a ZWJ emoji or combined accent must not arrive split.
          if (!e.ctrlKey && !e.metaKey && !e.altKey && segmentGraphemes(e.key).length === 1) return send(e.key)
          return false
      }
    }
    // Local mode: line editor over the surface + mock dispatcher.
    if (e.key === 'Enter') {
      pd()
      const cmd = this.surface.getInput()
      void this.surface.submit()
      if (cmd) this.bridge.sendCommand(cmd).catch(() => {})
      return true
    }
    if (e.key === 'Backspace') { pd(); this.surface.typeBackspace(); return true }
    if (e.key === 'ArrowUp') { pd(); this.surface.navigateHistory(-1); return true }
    if (e.key === 'ArrowDown') { pd(); this.surface.navigateHistory(1); return true }
    if (e.key === 'Tab') { pd(); this.surface.completeInput(); return true }
    if (e.key === 'PageUp') { pd(); this.surface.scrollUp(10); return true }
    if (e.key === 'PageDown') { pd(); this.surface.scrollDown(10); return true }
    // Sprint F1: typed text goes through the canonical adapter, so a single
    // grapheme cluster (combined é, ZWJ emoji) is input and named keys or
    // chords are not — the old ASCII charCodeAt gate dropped both.
    const action = actionFromKey(e)
    if (action?.action.type === 'input') {
      pd()
      this.surface.typeChar(action.action.text)
      return true
    }
    return false
  }

  /**
   * Forward one `input`-event insertion to the PTY (remote) or type it into
   * the local line editor. Touch/virtual keyboards and some IMEs commit text
   * through `input` events without a usable keydown, so this is the dedicated
   * text-capture path alongside `handleKeyDown`. Returns true when handled.
   */
  handleTextInput(text: string): boolean {
    if (this.composing) return false
    const data = normalizePaste(text)
    if (!data) return false
    if (this.isRemote()) {
      if (!this.transport || this.transport.getState() !== 'ready') return false
      return this.transport.input(data)
    }
    for (const cluster of segmentGraphemes(data)) {
      if (cluster.text === '\r' || cluster.text === '\n') continue
      this.surface.typeChar(cluster.text)
    }
    return true
  }

  /** Wheel scrollback: wheel up/down scrolls the surface viewport locally. */
  handleWheel(deltaY: number): boolean {
    if (!deltaY) return false
    if (deltaY < 0) this.surface.scrollUp(3)
    else this.surface.scrollDown(3)
    return true
  }

  /** Paste handling: normalise and forward (remote) or type (local). */
  handlePaste(text: string): void {
    if (this.isRemote()) {
      const data = normalizePaste(text)
      if (data) this.transport?.input(data)
      return
    }
    // Local mode is not a PTY: strip ANSI sequences only, then iterate
    // grapheme clusters (F1), not UTF-16 code units, so a pasted ZWJ
    // sequence lands whole. typeChar rejects any remaining control chars.
    const data = text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
    for (const cluster of segmentGraphemes(data)) {
      if (cluster.text === '\r' || cluster.text === '\n') continue
      this.surface.typeChar(cluster.text)
    }
  }

  /** Create a hidden textarea for keyboard input capture. */
  attachKeyboardInput(container: HTMLElement): void {
    if (this.inputElement) return
    this.attachedContainer = container
    this.buildControls(container)
    const input = document.createElement('textarea')
    input.style.position = 'absolute'
    input.style.left = '-9999px'
    input.style.width = '1px'
    input.style.height = '1px'
    input.style.opacity = '0'
    input.setAttribute('aria-label', 'Terminal input')
    input.addEventListener('keydown', (e: unknown) => {
      const ev = e as { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; preventDefault?: () => void; isComposing?: boolean }
      if (ev.isComposing || this.composing) return
      this.handleKeyDown(ev)
      ;(input as unknown as { value: string }).value = ''
    })
    input.addEventListener('input', (e: unknown) => {
      // Touch/virtual keyboards (and some IME commits) deliver text only via
      // `input` events — keydown never fires with a usable key. Forward the
      // inserted text, then keep the capture buffer empty so the next event
      // is a fresh insertion. Composition partials are suppressed here and
      // committed once by `compositionend`.
      if (this.composing) return
      const ev = e as { data?: string | null; inputType?: string; isComposing?: boolean }
      if (ev.isComposing) return
      if (ev.inputType === 'deleteContentBackward') {
        if (this.isRemote()) this.transport?.input('\x7f')
        else this.surface.typeBackspace()
      } else if (ev.data) {
        this.handleTextInput(ev.data)
      }
      ;(input as unknown as { value: string }).value = ''
    })
    input.addEventListener('wheel', (e: unknown) => {
      const ev = e as { deltaY?: number; preventDefault?: () => void }
      if (typeof ev.deltaY === 'number' && this.handleWheel(ev.deltaY)) ev.preventDefault?.()
    })
    input.addEventListener('compositionstart', () => { this.composing = true })
    input.addEventListener('compositionend', (e: unknown) => {
      this.composing = false
      const data = (e as { data?: string }).data ?? ''
      if (data) this.handlePaste(data)
    })
    input.addEventListener('paste', (e: unknown) => {
      const ev = e as { clipboardData?: { getData?: (t: string) => string } | null; preventDefault?: () => void }
      const text = ev.clipboardData?.getData?.('text') ?? ''
      ev.preventDefault?.()
      this.handlePaste(text)
    })
    container.addEventListener('click', () => { (input as unknown as { focus?: () => void }).focus?.() })
    container.style.position = 'relative'
    container.appendChild(input)
    this.inputElement = input as unknown as HTMLTextAreaElement
    // ResizeObserver -> transport resize (when available).
    const RO = (globalThis as { ResizeObserver?: unknown }).ResizeObserver as (new (cb: () => void) => { disconnect(): void; observe(el: unknown): void }) | undefined
    if (RO) {
      try {
        const observer = new RO(() => {
          const rect = (container as unknown as { getBoundingClientRect?: () => { width: number; height: number } }).getBoundingClientRect?.()
          if (!rect) return
          const cols = Math.max(1, Math.floor(rect.width / 24))
          const rows = Math.max(2, Math.floor(rect.height / 24))
          if (cols !== this.surface.cols || rows !== this.surface.rows) {
            this.surface.resize(cols, rows)
            this.transport?.resize(cols, rows)
          }
        })
        observer.observe(container)
        this.resizeObserver = observer
      } catch { this.resizeObserver = null }
    }
    if (this.isRemote()) this.connectTerminal()
  }

  getSurface(): TerminalSurface { return this.surface }
  getBridge(): RuntimeBridge { return this.bridge }
  getElement() { return (this.viewport as DOMViewport).getElement?.() }
  render(grid?: Grid): void { this.viewport.render(grid ?? this.surface.getGrid()) }
  update(grid?: Grid): void { this.viewport.update(grid ?? this.surface.getGrid()) }
  updateCell(x: number, y: number, cell: Cell): void { this.viewport.updateCell(x, y, cell) }

  destroy(): void {
    // Transport close only — the server PTY session survives (T4).
    this.transport?.disconnect()
    this.resizeObserver?.disconnect()
    this.resizeObserver = null
    this.inputElement?.remove()
    this.inputElement = null
    this.controlsEl?.remove()
    this.controlsEl = null
    this.buttons.clear()
    this.viewport.destroy()
  }
}
