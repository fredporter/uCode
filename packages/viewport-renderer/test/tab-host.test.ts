import { describe, expect, it, vi } from 'vitest'
import { SurfaceStore, TABS, createBuffer } from '@udos/gridcore'
import { TabHost } from '../src/core/TabHost'

/**
 * Tab-host proof suite (Sprint 7 CP3): proves the literal card acceptance —
 * "all 5 tabs switch + share state" — at host level, plus CP1 shortcuts and
 * CP2 opt-in persistence. Reuses the fake-DOM harness of
 * `editor-widgets.test.ts`.
 */

interface FakeRect { left: number; top: number; width: number; height: number }

class FakeElement {
  style: Record<string, string> = {}
  children: FakeElement[] = []
  textContent = ''
  title = ''
  placeholder = ''
  value = ''
  type = ''
  selected = false
  isContentEditable = false
  listeners: Record<string, Function[]> = {}
  attrs: Record<string, string> = {}
  width = 0
  height = 0
  tabIndex = -1
  constructor(public tagName: string) {}
  appendChild(child: FakeElement) { this.children.push(child); return child }
  remove() {}
  addEventListener(type: string, fn: Function) { (this.listeners[type] ??= []).push(fn) }
  removeEventListener(type: string, fn: Function) {
    const list = this.listeners[type]
    if (list) this.listeners[type] = list.filter(handler => handler !== fn)
  }
  setAttribute(name: string, value: string) { this.attrs[name] = value }
  getAttribute(name: string) { return this.attrs[name] ?? null }
  set innerHTML(_value: string) { this.children = [] }
  getBoundingClientRect(): FakeRect { return { left: 0, top: 0, width: this.width || 600, height: this.height || 400 } }
  setPointerCapture(_id: number) {}
  click() { (this.listeners.click ?? []).forEach(fn => fn({})) }
  dispatch(type: string, event: Record<string, unknown> = {}) {
    (this.listeners[type] ?? []).forEach(fn => fn({ clientX: 0, clientY: 0, pointerId: 1, deltaY: -100, preventDefault: () => {}, stopPropagation: () => {}, ...event }))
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

function makeFakeContext() {
  return {
    clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(),
    fillRect: vi.fn(), fillText: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
    stroke: vi.fn(), strokeRect: vi.fn(), strokeStyle: '', fillStyle: '', font: '', textBaseline: '', textAlign: '', lineWidth: 1,
  }
}

class FakeCanvas extends FakeElement {
  constructor() { super('canvas') }
  getContext() { return makeFakeContext() }
}

;(globalThis as unknown as { document: unknown }).document = {
  createElement: (tag: string) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
}

function asFake(el: unknown): FakeElement { return el as FakeElement }

function keydownOnRoot(host: TabHost, event: Record<string, unknown>) {
  asFake(host.getElement()).dispatch('keydown', event)
}

function tabButtons(host: TabHost): FakeElement[] {
  return TABS.map(tab => asFake(host.getElement()).findByText(tab)!).filter(Boolean)
}

class FakeStorage {
  data = new Map<string, string>()
  getItem(key: string): string | null { return this.data.get(key) ?? null }
  setItem(key: string, value: string) { this.data.set(key, value) }
  removeItem(key: string) { this.data.delete(key) }
  clear() { this.data.clear() }
}

describe('TabHost — Sprint 7', () => {
  it('switches all 5 tabs via the tab buttons and shares state across switches', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2, seedBaselineLayers: true })
    const host = new TabHost({ store, width: 600, height: 400 })
    const root = asFake(host.getElement())

    expect(root.findAll(el => el.attrs.role === 'tablist')[0]).toBeTruthy()
    for (const tab of TABS) {
      const btn = root.findByText(tab)!
      expect(btn.attrs.role).toBe('tab')
      expect(btn.attrs['aria-controls']).toBe('ucode-tab-content')
    }

    store.gridEditor.placeCharacter(1, 0, 'Z')
    store.pixelEditor.paint(1, 1, 4)
    const terrain = store.layerComposer.list().find(l => l.name === 'terrain')!
    store.setSelectedLayerId(terrain.id)
    store.layerComposer.setLayerCell(terrain.id, 2, 0, { char: 'Q' })

    for (const tab of TABS) {
      root.findByText(tab)?.click()
      expect(store.getActiveTab()).toBe(tab)
      const selected = tabButtons(host).filter(b => b.attrs['aria-selected'] === 'true')
      expect(selected).toHaveLength(1)
      expect(selected[0].textContent).toBe(tab)
    }

    expect(store.gridEditor.buffer[0][1].char).toBe('Z')
    expect(store.pixelEditor.buffer[1 * 24 + 1]).toBe(4)
    expect(store.layerComposer.getLayer(terrain.id)?.buffer[0][2].char).toBe('Q')

    for (const tab of ['pixel', 'grid', 'layer'] as const) {
      store.setActiveTab(tab)
      expect(asFake(host.getElement()).findAll(el => el.tagName === 'canvas').length).toBeGreaterThan(0)
    }
    host.destroy()
  })

  it('routes local CEEFAX navigation from the Terminal tab to Teletext', async () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const host = new TabHost({ store, width: 600, height: 400 })
    expect(store.getActiveTab()).toBe('terminal')
    const terminal = host.getTerminalWidget()
    // Type via the widget's real key path, then submit. (The space between
    // CEEFAX and the page is typed through the surface input adapter.)
    terminal.getSurface().setInput('CEEFAX 400')
    terminal.handleKeyDown({ key: 'Enter', preventDefault: () => {} } as KeyboardEvent)
    // The runtime bridge dispatches asynchronously before emitting
    // teletext-navigate; let that settle.
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(store.getActiveTab()).toBe('teletext')
    expect(terminal.isRemote()).toBe(false)
    host.destroy()
  })

  it('switches tabs with Ctrl/Cmd+1..5 and ignores guarded contexts', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const host = new TabHost({ store, width: 600, height: 400 })
    const expected: Array<[string, string]> = [
      ['1', 'terminal'], ['2', 'teletext'], ['3', 'pixel'], ['4', 'grid'], ['5', 'layer'],
    ]
    for (const [key, tab] of expected) {
      keydownOnRoot(host, { key, ctrlKey: true })
      expect(store.getActiveTab()).toBe(tab)
    }
    keydownOnRoot(host, { key: '3', metaKey: true })
    expect(store.getActiveTab()).toBe('pixel')
    keydownOnRoot(host, { key: 'z', ctrlKey: true })
    expect(store.getActiveTab()).toBe('pixel')
    keydownOnRoot(host, { key: '4' })
    expect(store.getActiveTab()).toBe('pixel')
    keydownOnRoot(host, { key: '5', ctrlKey: true, isComposing: true })
    expect(store.getActiveTab()).toBe('pixel')
    const input = new FakeElement('INPUT')
    keydownOnRoot(host, { key: '5', ctrlKey: true, target: input })
    expect(store.getActiveTab()).toBe('pixel')
    const editable = new FakeElement('DIV')
    editable.isContentEditable = true
    keydownOnRoot(host, { key: '2', ctrlKey: true, target: editable })
    expect(store.getActiveTab()).toBe('pixel')
    keydownOnRoot(host, { key: '2', ctrlKey: true, altKey: true })
    expect(store.getActiveTab()).toBe('pixel')
    host.destroy()
    keydownOnRoot(host, { key: '2', ctrlKey: true })
    expect(store.getActiveTab()).toBe('pixel')
  })

  it('autosaves and restores with opt-in persistKey (debounce 0)', () => {
    const storage = new FakeStorage()
    const first = new TabHost({ width: 600, height: 400, persistKey: 'ucode-test', persistStorage: storage, persistDebounceMs: 0 })
    const store1 = first.getStore()
    store1.gridEditor.placeCharacter(0, 0, 'R')
    store1.pixelEditor.paint(0, 0, 6)
    store1.setActiveTab('grid')
    const raw = storage.getItem('ucode-test')
    expect(raw).toBeTruthy()
    expect(JSON.parse(raw!).format).toBe('ucode-project-v1')
    first.destroy()

    const second = new TabHost({ width: 600, height: 400, persistKey: 'ucode-test', persistStorage: storage, persistDebounceMs: 0 })
    const store2 = second.getStore()
    expect(store2.getActiveTab()).toBe('grid')
    expect(store2.gridEditor.buffer[0][0].char).toBe('R')
    expect(store2.pixelEditor.buffer[0]).toBe(6)
    expect(store2.dirty).toBe(false)
    second.destroy()
  })

  it('ignores corrupt, wrong-format, and oversized stored values', () => {
    for (const bad of ['{not json', '{"format":"nope"}', 'x'.repeat(1024 * 1024 + 1)]) {
      const storage = new FakeStorage()
      storage.setItem('ucode-test', bad)
      const host = new TabHost({ width: 600, height: 400, persistKey: 'ucode-test', persistStorage: storage, persistDebounceMs: 0 })
      const store = host.getStore()
      expect(store.getActiveTab()).toBe('terminal')
      expect(store.gridEditor.buffer[0][0].char).toBe(' ')
      expect(store.dirty).toBe(false)
      host.destroy()
    }
  })

  it('performs zero storage access without persistKey and survives throwing storage', () => {
    const storage = new FakeStorage()
    const getSpy = vi.spyOn(storage, 'getItem')
    const setSpy = vi.spyOn(storage, 'setItem')
    const host = new TabHost({ width: 600, height: 400, persistStorage: storage, persistDebounceMs: 0 })
    host.getStore().gridEditor.placeCharacter(0, 0, 'N')
    expect(getSpy).not.toHaveBeenCalled()
    expect(setSpy).not.toHaveBeenCalled()
    host.destroy()

    const throwing = {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('quota') },
    }
    const host2 = new TabHost({ width: 600, height: 400, persistKey: 'ucode-test', persistStorage: throwing, persistDebounceMs: 0 })
    expect(() => host2.getStore().gridEditor.placeCharacter(0, 0, 'T')).not.toThrow()
    expect(host2.getStore().gridEditor.buffer[0][0].char).toBe('T')
    expect(() => host2.destroy()).not.toThrow()
  })

  it('keeps an explicit file save current in the autosave slot', () => {
    const storage = new FakeStorage()
    const host = new TabHost({ width: 600, height: 400, persistKey: 'ucode-test', persistStorage: storage, persistDebounceMs: 60000 })
    host.getStore().gridEditor.placeCharacter(0, 0, 'S')
    expect(storage.getItem('ucode-test')).toBeNull()
    const json = host.saveProject()
    expect(storage.getItem('ucode-test')).toBe(json)
    expect(host.getStore().dirty).toBe(false)
    host.destroy()
  })
})

