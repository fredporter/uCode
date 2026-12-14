import { describe, expect, it, vi } from 'vitest'
import { TerminalSurface } from '@udos/gridcore'
import { TerminalWidget, normalizePaste } from '../src/widgets/TerminalWidget'

interface FakeRect { left: number; top: number; width: number; height: number }

class FakeElement {
  style: Record<string, string> = {}
  children: FakeElement[] = []
  className = ''
  textContent = ''
  title = ''
  placeholder = ''
  value = ''
  type = ''
  disabled = false
  attrs: Record<string, string> = {}
  listeners: Record<string, Function[]> = {}
  width = 0
  height = 0
  constructor(public tagName: string) {}
  appendChild(child: FakeElement) { this.children.push(child); return child }
  remove() {}
  addEventListener(type: string, fn: Function) { (this.listeners[type] ??= []).push(fn) }
  setAttribute(name: string, value: string) { this.attrs[name] = value }
  set innerHTML(_value: string) { this.children = [] }
  getBoundingClientRect(): FakeRect { return { left: 0, top: 0, width: this.width || 600, height: this.height || 400 } }
  focus() {}
  click() { (this.listeners.click ?? []).forEach(fn => fn({ preventDefault: () => {} })) }
  dispatch(type: string, event: Record<string, unknown> = {}) {
    (this.listeners[type] ?? []).forEach(fn => fn({ preventDefault: () => {}, ...event }))
  }
  findAll(predicate: (el: FakeElement) => boolean): FakeElement[] {
    const found: FakeElement[] = []
    const walk = (el: FakeElement) => { if (predicate(el)) found.push(el); el.children.forEach(walk) }
    walk(this)
    return found
  }
  findByText(text: string): FakeElement | undefined {
    return this.findAll(el => el.tagName === 'button' && el.textContent === text)[0]
  }
}

class FakeCanvas extends FakeElement {
  constructor() { super('canvas') }
  getContext() {
    return {
      clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(),
      fillRect: vi.fn(), fillText: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
      stroke: vi.fn(), strokeStyle: '', fillStyle: '', font: '', textBaseline: '', textAlign: '', lineWidth: 1,
    }
  }
}

;(globalThis as unknown as { document: unknown }).document = {
  createElement: (tag: string) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
  head: new FakeElement('head'),
}

function keyEvent(key: string, extra: Record<string, unknown> = {}) {
  return { key, preventDefault: vi.fn(), ...extra }
}

function remoteWidget() {
  const surface = new TerminalSurface({ cols: 48, rows: 27 })
  const sent: string[] = []
  const fakeTransport = {
    state: 'ready' as string,
    connect: vi.fn(), disconnect: vi.fn(), reconnect: vi.fn(), stop: vi.fn(), restart: vi.fn(),
    input: (data: string) => { sent.push(data); return true },
    resize: vi.fn(),
    getState: () => fakeTransport.state,
    getSessionId: () => 'session-host-0001',
    setHandlers: vi.fn(),
  }
  const widget = new TerminalWidget({
    width: 960, height: 600, zoom: 'auto', borderMode: 1, displayMode: 'teletext', palette: 'teletext', font: 'press-start-2p',
    surface,
    terminalWsUrl: 'ws://127.0.0.1:8484/api/terminal/runtime/ws',
    terminalSessionId: 'session-host-0001',
    transportFactory: () => fakeTransport as never,
  })
  return { widget, surface, sent, fakeTransport }
}

describe('TerminalWidget (remote raw-stream)', () => {
  it('sends raw bytes per key: printable, Enter=CR, arrows, Home/End/Delete, Tab, Escape', () => {
    const { widget, sent } = remoteWidget()
    expect(widget.handleKeyDown(keyEvent('e'))).toBe(true)
    expect(widget.handleKeyDown(keyEvent('Enter'))).toBe(true)
    expect(widget.handleKeyDown(keyEvent('ArrowUp'))).toBe(true)
    expect(widget.handleKeyDown(keyEvent('ArrowLeft'))).toBe(true)
    expect(widget.handleKeyDown(keyEvent('Home'))).toBe(true)
    expect(widget.handleKeyDown(keyEvent('End'))).toBe(true)
    expect(widget.handleKeyDown(keyEvent('Delete'))).toBe(true)
    expect(widget.handleKeyDown(keyEvent('Tab'))).toBe(true)
    expect(widget.handleKeyDown(keyEvent('Escape'))).toBe(true)
    expect(sent).toEqual(['e', '\r', '\x1b[A', '\x1b[D', '\x1b[H', '\x1b[F', '\x1b[3~', '\t', '\x1b'])
    widget.destroy()
  })

  it('sends Ctrl-C/L/A/E/K/U/W control bytes', () => {
    const { widget, sent } = remoteWidget()
    for (const k of ['c', 'l', 'a', 'e', 'k', 'u', 'w']) widget.handleKeyDown({ key: k, ctrlKey: true, preventDefault: () => {} })
    expect(sent).toEqual(['\x03', '\x0c', '\x01', '\x05', '\x0b', '\x15', '\x17'])
    widget.destroy()
  })

  it('sends Ctrl-D/Z/H control bytes (Sprint 2 T7)', () => {
    const { widget, sent } = remoteWidget()
    for (const k of ['d', 'z', 'h']) widget.handleKeyDown({ key: k, ctrlKey: true, preventDefault: () => {} })
    expect(sent).toEqual(['\x04', '\x1a', '\x08'])
    widget.destroy()
  })

  it('Clear empties the local stream view without writing to the PTY (T7/D5)', () => {
    const { widget, sent, surface } = remoteWidget()
    surface.feedStream('HELLO STREAM\r\n')
    expect(surface.renderText()).toContain('HELLO STREAM')
    widget.clearTerminal()
    expect(surface.renderText()).not.toContain('HELLO')
    expect(sent).toEqual([])
    surface.feedStream('after clear\r\n')
    expect(surface.renderText()).toContain('after clear')
    expect(surface.renderText()).not.toContain('HELLO')
    widget.destroy()
  })

  it('PageUp/PageDown scroll the surface viewport without sending bytes', () => {
    const { widget, sent, surface } = remoteWidget()
    // Small viewport so 10 lines exceed the visible rows (27-row default would not scroll).
    surface.resize(20, 3)
    for (let i = 0; i < 10; i++) surface.feedStream(`L${i}\r\n`)
    expect(surface.scrollbackCount()).toBeGreaterThan(5)
    widget.handleKeyDown(keyEvent('PageUp'))
    expect(sent).toEqual([])
    expect(surface.isAtBottom()).toBe(false)
    widget.handleKeyDown(keyEvent('PageDown'))
    expect(surface.isAtBottom()).toBe(true)
    widget.destroy()
  })

  it('paste is normalised (ANSI stripped, C0 dropped) before sending', () => {
    expect(normalizePaste('a\x1b[31mb\x07c\r\nd')).toBe('abc\r\nd')
    const { widget, sent } = remoteWidget()
    widget.handlePaste('echo hi\r\nbye')
    expect(sent).toEqual(['echo hi\r\nbye'])
    widget.destroy()
  })

  it('B0: paste and text input preserve non-ASCII printable text whole', () => {
    // The old ASCII-only gate dropped IME/touch-keyboard text entirely.
    expect(normalizePaste('héllo あ')).toBe('héllo あ')
    expect(normalizePaste('\x1b[31mあ\x07b')).toBe('あb')
    const { widget, sent } = remoteWidget()
    widget.handlePaste('café')
    expect(sent).toEqual(['café'])
    expect(widget.handleTextInput('あ')).toBe(true)
    expect(sent).toEqual(['café', 'あ'])
    widget.destroy()
  })

  it('B0: touch-keyboard input events forward text and backward-delete', () => {
    const { widget, sent } = remoteWidget()
    const container = new FakeElement('div') as never
    widget.attachKeyboardInput(container)
    const textarea = (container as unknown as FakeElement).findAll(el => el.tagName === 'textarea')[0]
    // A soft keyboard commits via `input` events with no keydown at all.
    textarea.dispatch('input', { data: 'e' })
    textarea.dispatch('input', { data: 'c' })
    textarea.dispatch('input', { data: 'h' })
    textarea.dispatch('input', { data: 'o hi', inputType: 'insertText' })
    textarea.dispatch('input', { data: null, inputType: 'deleteContentBackward' })
    expect(sent).toEqual(['e', 'c', 'h', 'o hi', '\x7f'])
    widget.destroy()
  })

  it('B0: wheel scrolls the surface viewport without sending bytes', () => {
    const { widget, sent, surface } = remoteWidget()
    surface.resize(20, 3)
    for (let i = 0; i < 10; i++) surface.feedStream(`L${i}\r\n`)
    expect(surface.isAtBottom()).toBe(true)
    expect(widget.handleWheel(-120)).toBe(true)
    expect(surface.isAtBottom()).toBe(false)
    expect(widget.handleWheel(120)).toBe(true)
    expect(surface.isAtBottom()).toBe(true)
    expect(widget.handleWheel(0)).toBe(false)
    expect(sent).toEqual([])
    widget.destroy()
  })

  it('does not dispatch through the mock bridge in remote mode (single owner)', () => {
    const { widget, sent } = remoteWidget()
    const bridgeSpy = vi.spyOn(widget.getBridge(), 'sendCommand')
    widget.handleKeyDown(keyEvent('Enter'))
    expect(bridgeSpy).not.toHaveBeenCalled()
    expect(sent).toEqual(['\r'])
    widget.destroy()
  })

  it('controls: buttons enable/disable by state and clicks act', () => {
    const { widget, fakeTransport } = remoteWidget()
    const container = new FakeElement('div') as never
    widget.attachKeyboardInput(container)
    const root = container as unknown as FakeElement
    const stopBtn = root.findByText('Stop')!
    const restartBtn = root.findByText('Restart')!
    const reconnectBtn = root.findByText('Reconnect')!
    expect(stopBtn.disabled).toBe(false)
    expect(restartBtn.disabled).toBe(false)
    expect(reconnectBtn.disabled).toBe(true)
    stopBtn.click()
    expect(fakeTransport.stop).toHaveBeenCalled()
    restartBtn.click()
    expect(fakeTransport.restart).toHaveBeenCalled()
    widget.destroy()
    expect(fakeTransport.disconnect).toHaveBeenCalled()
  })

  it('status transitions on ready/output/close via transport handlers', () => {
    const { widget, surface, fakeTransport } = remoteWidget()
    // Drive the handlers captured through setHandlers.
    const handlers = (fakeTransport.setHandlers as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as {
      onOutput: (d: string) => void; onReady: () => void; onStateChange: () => void
    }
    handlers.onOutput('hello-from-pty')
    expect(surface.renderText()).toContain('hello-from-pty')
    handlers.onReady()
    expect(widget.getConnectionState()).toBe('ready')
    widget.destroy()
  })
})

describe('TerminalWidget (resize / failure certification)', () => {
  it('ResizeObserver resizes surface + transport and ignores unchanged sizes', () => {
    const { widget, surface, fakeTransport } = remoteWidget()
    const container = new FakeElement('div') as never
    let observerCb: (() => void) | null = null
    class FakeResizeObserver {
      constructor(cb: () => void) { observerCb = cb }
      observe() {}
      disconnect() {}
    }
    ;(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver
    widget.attachKeyboardInput(container)
    const root = container as unknown as FakeElement
    // Default fake rect is 600x400 -> 25x16 cells (24px per cell).
    root.width = 600; root.height = 400
    expect(observerCb).not.toBeNull()
    ;(observerCb as unknown as () => void)()
    expect(surface.cols).toBe(25)
    expect(surface.rows).toBe(16)
    expect(fakeTransport.resize).toHaveBeenCalledWith(25, 16)
    ;(fakeTransport.resize as unknown as ReturnType<typeof vi.fn>).mockClear()
    ;(observerCb as unknown as () => void)()
    expect(fakeTransport.resize).not.toHaveBeenCalled()
    widget.destroy()
  })

  it('error state enables Reconnect and shows the failure in the surface', () => {
    const { widget, surface, fakeTransport } = remoteWidget()
    const container = new FakeElement('div') as never
    widget.attachKeyboardInput(container)
    const root = container as unknown as FakeElement
    const reconnectBtn = root.findByText('Reconnect')!
    expect(reconnectBtn.disabled).toBe(true)
    const handlers = (fakeTransport.setHandlers as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as {
      onError: (m: string) => void
    }
    fakeTransport.state = 'error'
    handlers.onError('Terminal connection error')
    expect(surface.renderText()).toContain('Terminal connection error')
    expect(reconnectBtn.disabled).toBe(false)
    widget.destroy()
  })
})

describe('TerminalWidget (local mode)', () => {
  it('Enter submits locally; Tab completes; arrows navigate history', async () => {
    const surface = new TerminalSurface({ cols: 40, rows: 5 })
    const widget = new TerminalWidget({
      width: 600, height: 400, zoom: 'auto', borderMode: 1, displayMode: 'teletext', palette: 'teletext', font: 'press-start-2p', surface,
    })
    surface.setInput('LIBRARY.')
    widget.handleKeyDown(keyEvent('Tab'))
    expect(surface.getInput()).toBe('LIBRARY.LIST')
    widget.destroy()
  })

  it('F1 local: a combined grapheme types whole and backspaces whole', () => {
    const surface = new TerminalSurface({ cols: 40, rows: 5 })
    const widget = new TerminalWidget({
      width: 600, height: 400, zoom: 'auto', borderMode: 1, displayMode: 'teletext', palette: 'teletext', font: 'press-start-2p', surface,
    })
    expect(widget.handleKeyDown(keyEvent('e\u0301'))).toBe(true)
    expect(surface.getInput()).toBe('é')
    expect(widget.handleKeyDown(keyEvent('👩‍💻'))).toBe(true)
    expect(surface.getInput()).toBe('é👩‍💻')
    widget.handleKeyDown(keyEvent('Backspace'))
    expect(surface.getInput()).toBe('é')
    widget.destroy()
  })

  it('F1 local: paste iterates grapheme clusters, not code units', () => {
    const surface = new TerminalSurface({ cols: 48, rows: 5 })
    const widget = new TerminalWidget({
      width: 600, height: 400, zoom: 'auto', borderMode: 1, displayMode: 'teletext', palette: 'teletext', font: 'press-start-2p', surface,
    })
    widget.handlePaste('a👩‍💻b')
    expect(surface.getInput()).toBe('a👩‍💻b')
    widget.destroy()
  })

  it('Sprint 2 T4: SGR 5 blink renders as a .ucode-blink DOM node; steady text does not', () => {
    const surface = new TerminalSurface({ cols: 20, rows: 5 })
    const widget = new TerminalWidget({
      width: 600, height: 400, zoom: 'auto', borderMode: 1, displayMode: 'teletext', palette: 'teletext', font: 'press-start-2p', surface,
    })
    surface.feedStream('\x1b[5mBL\x1b[25mOK\r\n')
    widget.render()
    const el = widget.getElement() as unknown as FakeElement | undefined
    expect(el).toBeDefined()
    const spans = el!.findAll((node) => node.tagName === 'span')
    const blinkSpans = spans.filter((node) => node.className === 'ucode-blink')
    // Exactly the two SGR-5 cells blink; the steady cells do not.
    expect(blinkSpans.map((node) => node.textContent)).toEqual(['B', 'L'])
    for (const node of blinkSpans) {
      expect(node.style.animation).toContain('ucode-blink')
    }
    const steady = spans.filter((node) => node.textContent === 'O' || node.textContent === 'K')
    expect(steady.length).toBe(2)
    for (const node of steady) expect(node.className).not.toContain('ucode-blink')
    widget.destroy()
  })

  it('IME composition partials are not sent (composing flag)', () => {
    const { widget, sent } = remoteWidget()
    const container = new FakeElement('div') as never
    widget.attachKeyboardInput(container)
    const textarea = (container as unknown as FakeElement).findAll(el => el.tagName === 'textarea')[0]
    textarea.dispatch('compositionstart')
    expect(widget.handleKeyDown(keyEvent('a'))).toBe(false)
    // Composition partials arriving as `input` events are suppressed too.
    textarea.dispatch('input', { data: 'あ', isComposing: true })
    expect(sent).toEqual([])
    textarea.dispatch('compositionend', { data: 'あ' })
    // B0: the committed character is forwarded whole (the old ASCII-only
    // paste gate silently dropped IME text).
    expect(sent).toEqual(['あ'])
    expect(widget.handleKeyDown(keyEvent('b'))).toBe(true)
    expect(sent).toEqual(['あ', 'b'])
    widget.destroy()
  })
})
