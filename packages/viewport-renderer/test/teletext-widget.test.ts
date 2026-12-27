import { describe, expect, it, vi } from 'vitest'
import { readingCellRect } from '@udos/gridcore'
import { TeletextWidget } from '../src/widgets/TeletextWidget'

// The attachStatus tests need a minimal DOM (node env has no document);
// mirror the FakeElement pattern from accessibility-widgets.test.ts.
class FakeSpan {
  textContent = ''
  attrs: Record<string, string> = {}
  children: unknown[] = []
  setAttribute(n: string, v: string) { this.attrs[n] = v }
  appendChild(c: unknown) { this.children.push(c); return c }
}
;(globalThis as unknown as { document: unknown }).document = {
  createElement: (t: string) => (t === 'canvas' ? { style: {} } : new FakeSpan()),
}

vi.mock('../src/canvas/CanvasViewport', () => ({
  CanvasViewport: class {
    private element: HTMLCanvasElement | null = null
    focusRect: unknown = null
    pressedRect: unknown = null
    lastRenderedGrid: unknown = null
    setFocusRect(rect: unknown): void { this.focusRect = rect }
    setPressedRect(rect: unknown): void { this.pressedRect = rect }
    getFocusRect(): unknown { return this.focusRect }
    getPressedRect(): unknown { return this.pressedRect }
    render(grid?: unknown): void { this.lastRenderedGrid = grid ?? null }
    update(): void {}
    updateCell(): void {}
    destroy(): void {}
    getElement(): HTMLCanvasElement {
      this.element ??= document.createElement('canvas')
      return this.element
    }
    pointToCell(px: number, py: number): { x: number; y: number } | null {
      // The fake surface is 74×25; the widget's pointer mapping converts back.
      const x = Math.floor(px / 12)
      const y = Math.floor(py / 20)
      return x >= 0 && x < 74 && y >= 0 && y < 25 ? { x, y } : null
    }
  },
}))

const BASE = {
  width: 888,
  height: 500,
  zoom: 'auto' as const,
  borderMode: 1 as const,
  displayMode: 'teletext' as const,
  palette: 'teletext' as const,
  font: 'teletext50' as const,
}

describe('TeletextWidget profiles', () => {
  it('defaults to the 74×25 reading register', () => {
    const widget = new TeletextWidget(BASE)
    expect(widget.getSurface().profile).toBe('reading')
    expect(widget.getSurface().cols).toBe(74)
    expect(widget.getSurface().rows).toBe(25)
  })

  it('keeps authentic MODE 7 as the classic compatibility view', () => {
    const widget = new TeletextWidget({ ...BASE, profile: 'classic' })
    expect(widget.getSurface().profile).toBe('classic')
    expect(widget.getSurface().cols).toBe(40)
  })

  const edition = (columns: number, rows = 25) => ({
    version: 1,
    task: 'test',
    runner: 'test',
    page: 700,
    columns,
    rows,
    mosaic: { columns, rows },
    layers: [],
  })

  it('sizes the surface from a classic 40-column edition, not wide/80', () => {
    const widget = new TeletextWidget({ ...BASE, afterHours: [edition(40)] })
    expect(widget.getSurface().profile).toBe('classic')
    expect(widget.getSurface().cols).toBe(40)
    expect(widget.getSurface().rows).toBe(25)
  })

  it('keeps a wide 80-column edition on the wide register', () => {
    const widget = new TeletextWidget({ ...BASE, afterHours: [edition(80)] })
    expect(widget.getSurface().profile).toBe('wide')
    expect(widget.getSurface().cols).toBe(80)
  })

  it('lets edition geometry win over a conflicting profile option', () => {
    const widget = new TeletextWidget({
      ...BASE,
      profile: 'reading',
      afterHours: [edition(40)],
    })
    expect(widget.getSurface().profile).toBe('classic')
    expect(widget.getSurface().cols).toBe(40)
  })
})

/**
 * Sprint F1 exit criterion, in-repo: ONE fixture page (a page-link row plus a
 * FASTEXT stripe) is navigable and activatable four ways — spatial keyboard
 * (arrows + Enter), pointer, coarse touch in the expanded margin, and a
 * synthetic controller (move + primary) — all landing on the same
 * `navigateToPage`.
 */
describe('TeletextWidget F1: one fixture, four input channels', () => {
  const FASTEXT = [
    { color: 'red' as const, label: 'Index', page: 100 },
    { color: 'green' as const, label: 'Docs', page: 200 },
  ]

  function fixtureWidget(onBack?: () => void) {
    const widget = new TeletextWidget({ ...BASE, onNavigateBack: onBack })
    widget.getSurface().loadPageObject({
      page: 100,
      title: 'Index',
      header: 'P100 uCode',
      content: ['P100 uCode', 'NEWS ............... 101', 'GUIDE .............. 300'],
      fasttext: FASTEXT,
    })
    return widget
  }

  const key = (k: string) => ({ key: k, preventDefault: () => {} })

  it('keyboard: arrows move spatial focus, Enter activates the focused link', async () => {
    const widget = fixtureWidget()
    const navigated = vi.spyOn(widget, 'navigateToPage')
    expect(widget.handleKeyEvent(key('ArrowDown'))).toBe(true)
    expect(widget.getFocusedRegionId()).toBe('teletext-page-101-1')
    // Right from the NEWS link crosses to the Docs FASTEXT stripe (the only
    // centre to its right), then Enter activates it.
    expect(widget.handleKeyEvent(key('ArrowRight'))).toBe(true)
    expect(widget.getFocusedRegionId()).toBe('teletext-fasttext-1')
    expect(widget.handleKeyEvent(key('Enter'))).toBe(true)
    expect(navigated).toHaveBeenCalledWith(200)
    widget.destroy()
  })

  it('pointer: a click on the page-link row navigates to that page', async () => {
    const widget = fixtureWidget()
    const navigated = vi.spyOn(widget, 'navigateToPage')
    const regions = widget.getReaderRegions()
    const link = regions.find((r) => r.id === 'teletext-page-300-2')!
    expect(widget.handlePoint(link.bounds.x + 1, link.bounds.y + 1, 'pointer')).toBe(true)
    expect(navigated).toHaveBeenCalledWith(300)
    expect(widget.getFocusedRegionId()).toBe('teletext-page-300-2')
    widget.destroy()
  })

  it('touch: a tap in the coarse-expanded margin above the row still hits', async () => {
    const widget = fixtureWidget()
    const navigated = vi.spyOn(widget, 'navigateToPage')
    const regions = widget.getReaderRegions()
    const link = regions.find((r) => r.id === 'teletext-page-101-1')!
    // 1 lattice unit above the row: outside for pointer, inside for touch.
    expect(widget.handlePoint(link.bounds.x + 1, link.bounds.y - 1, 'pointer')).toBe(false)
    expect(widget.handlePoint(link.bounds.x + 1, link.bounds.y - 1, 'touch')).toBe(true)
    expect(navigated).toHaveBeenCalledWith(101)
    widget.destroy()
  })

  it('controller: move right + primary activates the FASTEXT target', async () => {
    const widget = fixtureWidget()
    const navigated = vi.spyOn(widget, 'navigateToPage')
    // Spatial focus sequence (canonical mover): down -> first link,
    // right -> Docs FASTEXT stripe, primary activates it.
    expect(widget.handleControllerButton('down')).toBe(true)
    expect(widget.handleControllerButton('right')).toBe(true)
    expect(widget.getFocusedRegionId()).toBe('teletext-fasttext-1')
    expect(widget.handleControllerButton('primary')).toBe(true)
    expect(navigated).toHaveBeenCalledWith(200)
    widget.destroy()
  })

  it('swipe: a horizontal swipe turns the page through the dispatcher', async () => {
    const widget = fixtureWidget()
    const navigated = vi.spyOn(widget, 'navigateToPage')
    expect(widget.handleSwipe(-4, 0)).toBe(true)
    expect(navigated).toHaveBeenCalledWith(101)
    widget.destroy()
  })

  it('digits still enter pages (keypad path) and Escape steps back', async () => {
    const onBack = vi.fn()
    const widget = fixtureWidget(onBack)
    const navigated = vi.spyOn(widget, 'navigateToPage')
    for (const d of ['2', '0', '0']) expect(widget.handleKeyEvent(key(d))).toBe(true)
    expect(navigated).toHaveBeenCalledWith(200)
    // Escape steps back through history (200 -> 100), not to the host yet.
    expect(widget.handleKeyEvent(key('Escape'))).toBe(true)
    expect(onBack).not.toHaveBeenCalled()
    // A second Escape with no history left hands back to the host.
    expect(widget.handleKeyEvent(key('Escape'))).toBe(true)
    expect(onBack).toHaveBeenCalled()
    widget.destroy()
  })

  it('attachPageNavigation wires DOM events and destroy removes them', () => {
    const widget = fixtureWidget()
    type Listener = (e: unknown) => void
    const listeners = new Map<string, Listener[]>()
    const removed: string[] = []
    const container = {
      getAttribute: () => null,
      setAttribute: () => {},
      addEventListener: (type: string, fn: Listener) => {
        listeners.set(type, [...(listeners.get(type) ?? []), fn])
      },
      removeEventListener: (type: string, fn: Listener) => {
        removed.push(type)
        listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn))
      },
    } as unknown as HTMLElement
    widget.attachPageNavigation(container)
    expect(listeners.get('keydown')?.length).toBe(1)
    expect(listeners.get('pointerdown')?.length).toBe(1)
    expect(listeners.get('pointerup')?.length).toBe(1)
    widget.destroy()
    expect(removed).toEqual(expect.arrayContaining(['keydown', 'pointerdown', 'pointerup']))
    expect(listeners.get('keydown')).toEqual([])
  })

  it('F2 S1: partial entry shows P2·· live and completes into one history step', async () => {
    vi.useFakeTimers()
    try {
      const widget = fixtureWidget()
      const container = document.createElement('div')
      widget.attachStatus(container)
      const navigated = vi.spyOn(widget, 'navigateToPage')
      const key = (k: string) => ({ key: k, preventDefault: () => {} })
      expect(widget.handleKeyEvent(key('2'))).toBe(true)
      expect(widget.getStatusText()).toContain('P2··')
      expect(widget.getReaderState().entry).toBe('2')
      expect(widget.handleKeyEvent(key('0'))).toBe(true)
      expect(widget.getStatusText()).toContain('P20·')
      expect(widget.handleKeyEvent(key('0'))).toBe(true)
      await vi.runAllTimersAsync()
      expect(navigated).toHaveBeenCalledWith(200)
      // No double push: reader history holds exactly the previous page.
      expect(widget.getReaderState().history).toEqual([100])
      expect(widget.getReaderState().entry).toBe('')
      widget.destroy()
    } finally { vi.useRealTimers() }
  })

  it('F2 S1: back is single-step across digit and link navigation', async () => {
    vi.useFakeTimers()
    try {
      const widget = fixtureWidget()
      const key = (k: string) => ({ key: k, preventDefault: () => {} })
      for (const d of ['3', '0', '0']) widget.handleKeyEvent(key(d))
      await vi.runAllTimersAsync()
      expect(widget.getReaderState().page).toBe(300)
      // Link activation from P300 (FASTEXT Main -> 100) pushes exactly once.
      const regions = widget.getReaderRegions()
      const main = regions.find((r) => r.id === 'teletext-fasttext-0')!
      expect(widget.handlePoint(main.bounds.x + 1, main.bounds.y + 1, 'pointer')).toBe(true)
      await vi.runAllTimersAsync()
      expect(widget.getReaderState().page).toBe(100)
      expect(widget.getReaderState().history).toEqual([100, 300])
      // Escape steps back exactly one entry (100 -> 300), no surface-stack drift.
      expect(widget.handleKeyEvent(key('Escape'))).toBe(true)
      await vi.runAllTimersAsync()
      expect(widget.getReaderState().page).toBe(300)
      expect(widget.getReaderState().history).toEqual([100])
      widget.destroy()
    } finally { vi.useRealTimers() }
  })

  it('F2 S1: failing loader drives error status and R retries', async () => {
    const widget = fixtureWidget()
    const container = document.createElement('div')
    widget.attachStatus(container)
    let fail = true
    widget.getSurface().setPageLoader((page) => {
      if (fail) throw new Error('vault down')
      return { page, title: 'OK', header: 'OK', content: ['ok'], fasttext: [] }
    })
    await widget.navigateToPage(200)
    expect(widget.getReaderState().status).toBe('error')
    expect(widget.getStatusText()).toContain('Press R to retry')
    fail = false
    expect(widget.handleKeyEvent({ key: 'R', preventDefault: () => {} })).toBe(true)
    await Promise.resolve(); await Promise.resolve()
    // retryCurrentPage is fire-and-forget from the key handler; flush microtasks.
    for (let i = 0; i < 5; i++) await Promise.resolve()
    expect(widget.getReaderState().status).toBe('ready')
    widget.destroy()
  })

  it('F2 S1: offline probe drives offline guidance without calling the loader', async () => {
    let online = false
    const widget = new TeletextWidget({ ...BASE, isOnline: () => online })
    const container = document.createElement('div')
    widget.attachStatus(container)
    const loaded = vi.spyOn(widget.getSurface(), 'loadPage')
    await widget.navigateToPage(200)
    expect(loaded).not.toHaveBeenCalled()
    expect(widget.getReaderState().status).toBe('offline')
    expect(widget.getStatusText()).toContain('offline')
    online = true
    expect(await widget.retryCurrentPage()).toBe(true)
    expect(widget.getReaderState().status).toBe('ready')
    widget.destroy()
  })

  it('F2 S2: canonical reader mode renders fixture vault via BuilderContext', async () => {
    const doc = { path: 'docs/hello.md', filename: 'hello-world.md', binder: null, tags: ['docs'], preview: 'Preview fallback', extension: 'md' }
    const library = { id: 'documentation', label: 'Documentation', source: 'public', tag: 'docs', page: 200, colour: 2, docs: [doc] }
    let ctx = { vaultLibraries: [library], vaultLoaded: false, vaultError: null as string | null }
    const widget = new TeletextWidget({ ...BASE, builderContext: () => ctx })
    // Loading index first (host vault not yet loaded).
    await widget.navigateToPage(100)
    let buffer = widget.getReaderBuffer()!
    // Body lines: lines[0]='' renders row 6, lines[1] is the loading text.
    expect(buffer[7].map((c) => c.char).join('')).toContain('Loading published content')
    expect(widget.getReaderState().status).toBe('ready')
    // Loaded shelves.
    ctx = { vaultLibraries: [library], vaultLoaded: true, vaultError: null }
    widget.refreshReaderPage()
    buffer = widget.getReaderBuffer()!
    const text = buffer.map((r) => r.map((c) => c.char).join('')).join('\n')
    expect(text).toContain('DOCUMENTATION')
    // Page-link region lands on the rendered row (linkStartRow 6). mainIndex
    // lines: 0 title, 1 subtitle, 2 blank, 3 shelf, 4 blank, 5 NEWS 101,
    // 6 HELP 888 -> rendered row 6+6=12.
    const regions = widget.getReaderRegions()
    const link = regions.find((r) => r.id.startsWith('teletext-page-888'))!
    expect(link).toBeTruthy()
    expect(link.bounds).toEqual(readingCellRect(0, 12, 74))
    const navigated = vi.spyOn(widget, 'navigateToPage')
    expect(widget.handlePoint(link.bounds.x + 1, link.bounds.y + 1, 'pointer')).toBe(true)
    expect(navigated).toHaveBeenCalledWith(888)
    // Doc list -> article.
    await widget.navigateToPage(200)
    buffer = widget.getReaderBuffer()!
    expect(buffer.map((r) => r.map((c) => c.char).join('')).join('\n')).toContain('250')
    await widget.navigateToPage(250)
    buffer = widget.getReaderBuffer()!
    expect(buffer.map((r) => r.map((c) => c.char).join('')).join('\n')).toContain('Preview fallback')
    // Surface path untouched: surface never loaded the canonical pages.
    expect(widget.getSurface().getCurrentPage()).toBeNull()
    widget.destroy()
  })

  it('F2 S2: attachPageNavigation is idempotent per container', () => {
    const widget = fixtureWidget()
    const listeners: string[] = []
    const container = {
      getAttribute: () => null, setAttribute: () => {},
      addEventListener: (t: string) => { listeners.push(t) },
      removeEventListener: () => {},
    } as unknown as HTMLElement
    widget.attachPageNavigation(container)
    widget.attachPageNavigation(container)
    expect(listeners.filter((t) => t === 'keydown')).toHaveLength(1)
    widget.destroy()
  })

  it('F2 S3: focus move pushes the region rect to the viewport; activation flashes pressed', async () => {
    vi.useFakeTimers()
    try {
      const widget = fixtureWidget()
      const key = (k: string) => ({ key: k, preventDefault: () => {} })
      const viewport = (widget as unknown as { viewport: { getFocusRect(): unknown; getPressedRect(): unknown } }).viewport
      expect(widget.handleKeyEvent(key('ArrowDown'))).toBe(true)
      const regions = widget.getReaderRegions()
      const focused = regions.find((r) => r.id === widget.getFocusedRegionId())!
      expect(viewport.getFocusRect()).toEqual(focused.bounds)
      expect(widget.handleKeyEvent(key('Enter'))).toBe(true)
      await vi.runAllTimersAsync()
      expect(viewport.getPressedRect()).toBeTypeOf('object')
      widget.destroy()
    } finally { vi.useRealTimers() }
  })

  it('F2 S3: subpage step wraps and re-renders reader text', async () => {
    const body = Array.from({ length: 20 }, (_, i) => `Line ${i + 1} of the article`).join('\n')
    const doc = { path: 'docs/long.md', filename: 'long-article.md', binder: null, tags: [], preview: 'fallback', extension: 'md' }
    const library = { id: 'documentation', label: 'Documentation', source: 'public', tag: 'docs', page: 200, colour: 2, docs: [doc] }
    const widget = new TeletextWidget({
      ...BASE,
      builderContext: { vaultLibraries: [library], vaultLoaded: true, vaultError: null, vaultDocCache: new Map([[doc.path, body]]) },
    })
    const container = document.createElement('div')
    widget.attachStatus(container)
    await widget.navigateToPage(250)
    const first = widget.getReaderBuffer()!.map((r) => r.map((c) => c.char).join('')).join('\n')
    expect(first).toContain('Line 1 of the article')
    const key = (k: string) => ({ key: k, preventDefault: () => {} })
    // PageDown is the canonical subpage-advance channel (page delta resolved
    // by the dispatcher only when the step changes the page; subpage steps
    // ride the subpage action via applyGridAction).
    expect(widget.applyGridAction({ action: { type: 'subpage', delta: 1 }, source: 'keyboard', timestamp: 0 })).toBe(true)
    const second = widget.getReaderBuffer()!.map((r) => r.map((c) => c.char).join('')).join('\n')
    expect(second).toContain('Line 14 of the article')
    expect(widget.getReaderState().subpage).toBe(1)
    expect(widget.getStatusText()).toContain('Subpage 2/')
    // Wrap back to the first screen.
    expect(widget.applyGridAction({ action: { type: 'subpage', delta: 1 }, source: 'keyboard', timestamp: 0 })).toBe(true)
    expect(widget.getReaderState().subpage).toBe(0)
    expect(widget.getReaderBuffer()!.map((r) => r.map((c) => c.char).join('')).join('\n')).toContain('Line 1 of the article')
    widget.destroy()
  })

  it('F2 S3: pending digit entry is visible in the status-row overlay', async () => {
    const widget = fixtureWidget()
    const key = (k: string) => ({ key: k, preventDefault: () => {} })
    expect(widget.handleKeyEvent(key('2'))).toBe(true)
    const viewport = (widget as unknown as { viewport: { lastRenderedGrid: { cells: Map<string, { char: string }> } | null } }).viewport
    const grid = viewport.lastRenderedGrid
    expect(grid).toBeTruthy()
    const row24 = Array.from({ length: 74 }, (_, x) => grid!.cells.get(`${x}:24:0`)?.char ?? ' ').join('')
    expect(row24).toContain('P2··')
    widget.destroy()
  })

  it('F2 S4: graphics stroke coalesces to one undo step; preview commits on release', async () => {
    const widget = fixtureWidget()
    widget.enterGraphicsMode()
    expect(widget.getMode()).toBe('graphics')
    const before = widget.getGraphicsBuffer()!
    // Paint down->move->up must be ONE transaction.
    expect(widget.graphicsPointer({ x: 4, y: 6 }, 'down')).toBe(true)
    expect(widget.graphicsPointer({ x: 10, y: 6 }, 'move')).toBe(true)
    // Preview only: committed buffer unchanged until release.
    expect(widget.getGraphicsBuffer()).toEqual(before)
    expect(widget.graphicsPointer({ x: 14, y: 6 }, 'up')).toBe(true)
    expect(widget.canUndoGraphics()).toBe(true)
    const after = widget.getGraphicsBuffer()!
    expect(after).not.toEqual(before)
    expect(widget.undoGraphics()).toBe(true)
    expect(widget.getGraphicsBuffer()).toEqual(before)
    expect(widget.canUndoGraphics()).toBe(false)
    expect(widget.redoGraphics()).toBe(true)
    expect(widget.getGraphicsBuffer()).toEqual(after)
    widget.destroy()
  })

  it('F2 S4: select/copy/cut/paste-as-stamp + keyboard shortcuts', async () => {
    const widget = fixtureWidget()
    widget.enterGraphicsMode()
    widget.setGraphicsTool('paint')
    widget.graphicsStroke({ x: 2, y: 3 }, { x: 6, y: 3 })
    const painted = widget.getGraphicsBuffer()!
    widget.setGraphicsTool('select')
    expect(widget.graphicsStroke({ x: 2, y: 3 }, { x: 6, y: 5 })).toBe(true)
    expect(widget.getSelectionRect()).toEqual({ x: 2, y: 3, width: 5, height: 3 })
    expect(widget.copyGraphics()).toBe(true)
    // Erase the source, then paste at a new origin via Ctrl+V.
    widget.setGraphicsTool('erase')
    expect(widget.graphicsStroke({ x: 2, y: 3 }, { x: 6, y: 3 })).toBe(true)
    expect(widget.handleKeyEvent({ key: 'v', ctrlKey: true, preventDefault: () => {} })).toBe(true)
    // Source row is inked again at the paste origin (last stroke start).
    const pasted = widget.getGraphicsBuffer()!
    expect(pasted[1][1].mosaic).toBe(true) // cell (1,1) covers dots x2-3,y3-5
    expect(painted).toBeTruthy()
    // Paste-as-stamp tool paints the clipboard stamp.
    widget.setGraphicsTool('stamp')
    expect(widget.graphicsStroke({ x: 20, y: 9 }, { x: 20, y: 9 })).toBe(true)
    widget.destroy()
  })

  it('F2 S4: named stamp applies; 4x4 RGBA downsamples to expected pixels', async () => {
    const widget = fixtureWidget()
    widget.enterGraphicsMode()
    widget.setGraphicsTool('stamp')
    widget.setGraphicsStamp('arrow-right')
    expect(widget.graphicsStroke({ x: 8, y: 9 }, { x: 8, y: 9 })).toBe(true)
    const buffer = widget.getGraphicsBuffer()!
    expect(buffer.some((row) => row.some((cell) => cell.mosaic))).toBe(true)
    // 4x4 RGBA: white top-left quadrant, black elsewhere -> stamp lit only there.
    const data = new Uint8ClampedArray(4 * 4 * 4)
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const o = (y * 4 + x) * 4
      const lit = x < 2 && y < 2
      data[o] = lit ? 255 : 0; data[o + 1] = lit ? 255 : 0; data[o + 2] = lit ? 255 : 0; data[o + 3] = 255
    }
    expect(widget.setImageStamp({ width: 4, height: 4, data })).toBe(true)
    const stamped = widget.getGraphicsBuffer()!
    // Top-left cell (dots 0..1,0..2) is fully lit mosaic ink.
    expect(stamped[0][0].mosaic).toBe(true)
    expect(widget.undoGraphics()).toBe(true)
    widget.destroy()
  })

  it('F2 S4: line/rectangle drag previews commit only on pointer-up', async () => {
    const widget = fixtureWidget()
    widget.enterGraphicsMode()
    const before = widget.getGraphicsBuffer()!
    widget.setGraphicsTool('line')
    widget.graphicsPointer({ x: 4, y: 9 }, 'down')
    widget.graphicsPointer({ x: 16, y: 15 }, 'move')
    expect(widget.getGraphicsBuffer()).toEqual(before)
    widget.graphicsPointer({ x: 16, y: 15 }, 'up')
    expect(widget.getGraphicsBuffer()).not.toEqual(before)
    widget.setGraphicsTool('rectangle')
    widget.graphicsStroke({ x: 20, y: 12 }, { x: 30, y: 20 })
    const rect = widget.getGraphicsBuffer()!
    expect(rect[4][10].mosaic).toBe(true)
    widget.destroy()
  })

  it('regions cover the rows the surface renders (linkStartRow alignment)', () => {
    const widget = fixtureWidget()
    const regions = widget.getReaderRegions()
    expect(regions.find((r) => r.id === 'teletext-page-101-1')!.bounds).toEqual(
      readingCellRect(0, 3, 74),
    )
    expect(regions.find((r) => r.id === 'teletext-fasttext-1')!.bounds).toEqual(
      readingCellRect(37, 23, 37),
    )
    widget.destroy()
  })
})

/**
 * Sprint E close-out (S2): subpage auto-rotation + HOLD + PageDown routing.
 * Fixture: a three-screen article at P250 (27 lines = 2 full screens of 13
 * + 1), driven by fake timers. The mocked CanvasViewport has no
 * `isReducedMotion`, so the widget reads it as motion-allowed unless the
 * test overrides the seam on the instance.
 */
describe('TeletextWidget Sprint E: subpage rotation / hold / PageDown', () => {
  const body = Array.from({ length: 27 }, (_, i) => `Line ${i + 1} of the article`).join('\n')
  const doc = { path: 'docs/long.md', filename: 'long-article.md', binder: null, tags: [], preview: 'fallback', extension: 'md' }
  const library = { id: 'documentation', label: 'Documentation', source: 'public', tag: 'docs', page: 200, colour: 2, docs: [doc] }
  const ctx = {
    vaultLibraries: [library], vaultLoaded: true, vaultError: null,
    vaultDocCache: new Map([[doc.path, body]]),
  }
  const key = (k: string) => ({ key: k, preventDefault: () => {} })
  const textOf = (w: TeletextWidget) => w.getReaderBuffer()!.map((r) => r.map((c) => c.char).join('')).join('\n')

  function pagedWidget(extra: Record<string, unknown> = {}) {
    const widget = new TeletextWidget({ ...BASE, builderContext: ctx, subpageRotationMs: 1000, ...extra })
    const container = document.createElement('div')
    widget.attachStatus(container)
    return widget
  }

  it('auto-rotates a paged page and wraps at the interval', async () => {
    vi.useFakeTimers()
    try {
      const widget = pagedWidget()
      await widget.navigateToPage(250)
      expect(widget.getReaderState().subpage).toBe(0)
      expect(textOf(widget)).toContain('Line 1 of the article')
      await vi.advanceTimersByTimeAsync(1000)
      expect(widget.getReaderState().subpage).toBe(1)
      expect(textOf(widget)).toContain('Line 14 of the article')
      await vi.advanceTimersByTimeAsync(1000)
      expect(widget.getReaderState().subpage).toBe(2)
      expect(textOf(widget)).toContain('Line 27 of the article')
      await vi.advanceTimersByTimeAsync(1000)
      expect(widget.getReaderState().subpage).toBe(0)
      expect(textOf(widget)).toContain('Line 1 of the article')
      expect(widget.getStatusText()).toContain('Subpage 1/3')
      widget.destroy()
    } finally { vi.useRealTimers() }
  })

  it('H freezes rotation on the current screen; H resumes from it', async () => {
    vi.useFakeTimers()
    try {
      const widget = pagedWidget()
      await widget.navigateToPage(250)
      await vi.advanceTimersByTimeAsync(1000)
      expect(widget.getReaderState().subpage).toBe(1)
      expect(widget.handleKeyEvent(key('H'))).toBe(true)
      expect(widget.isSubpageHeld()).toBe(true)
      expect(widget.getStatusText()).toContain('Held.')
      await vi.advanceTimersByTimeAsync(5000)
      expect(widget.getReaderState().subpage).toBe(1)
      expect(textOf(widget)).toContain('Line 14 of the article')
      expect(widget.handleKeyEvent(key('h'))).toBe(true)
      expect(widget.isSubpageHeld()).toBe(false)
      expect(widget.getStatusText()).not.toContain('Held.')
      await vi.advanceTimersByTimeAsync(1000)
      expect(widget.getReaderState().subpage).toBe(2)
      widget.destroy()
    } finally { vi.useRealTimers() }
  })

  it('PageDown steps subpages on a paged page; on a single page it still pages', async () => {
    vi.useFakeTimers()
    try {
      const widget = pagedWidget()
      await widget.navigateToPage(100)
      const navigated = vi.spyOn(widget, 'navigateToPage')
      expect(widget.handleKeyEvent(key('PageDown'))).toBe(true)
      expect(navigated).toHaveBeenCalledWith(101)
      await vi.runAllTimersAsync()
      await widget.navigateToPage(250)
      navigated.mockClear()
      expect(widget.handleKeyEvent(key('PageDown'))).toBe(true)
      expect(widget.getReaderState().subpage).toBe(1)
      expect(widget.getReaderState().page).toBe(250)
      expect(navigated).not.toHaveBeenCalled()
      expect(widget.handleKeyEvent(key('PageUp'))).toBe(true)
      expect(widget.getReaderState().subpage).toBe(0)
      widget.destroy()
    } finally { vi.useRealTimers() }
  })

  it('reduced motion disables rotation; a manual step resets the timer', async () => {
    vi.useFakeTimers()
    try {
      const widget = pagedWidget()
      const vp = (widget as unknown as { viewport: { isReducedMotion?: () => boolean } }).viewport
      vp.isReducedMotion = () => true
      await widget.navigateToPage(250)
      await vi.advanceTimersByTimeAsync(5000)
      expect(widget.getReaderState().subpage).toBe(0)
      vp.isReducedMotion = () => false
      widget.refreshReaderPage()
      await vi.advanceTimersByTimeAsync(600)
      expect(widget.handleKeyEvent(key('PageDown'))).toBe(true)
      expect(widget.getReaderState().subpage).toBe(1)
      await vi.advanceTimersByTimeAsync(600)
      expect(widget.getReaderState().subpage).toBe(1)
      await vi.advanceTimersByTimeAsync(400)
      expect(widget.getReaderState().subpage).toBe(2)
      widget.destroy()
    } finally { vi.useRealTimers() }
  })

  it('navigating clears hold and cancels rotation; destroy clears the timer', async () => {
    vi.useFakeTimers()
    try {
      const widget = pagedWidget()
      await widget.navigateToPage(250)
      expect(widget.handleKeyEvent(key('H'))).toBe(true)
      expect(widget.isSubpageHeld()).toBe(true)
      await widget.navigateToPage(100)
      expect(widget.isSubpageHeld()).toBe(false)
      await widget.navigateToPage(250)
      widget.destroy()
      await vi.advanceTimersByTimeAsync(3000)
      expect(widget.getReaderState().subpage).toBe(0)
    } finally { vi.useRealTimers() }
  })

  it('graphics entry cancels rotation; leaving graphics re-arms it', async () => {
    vi.useFakeTimers()
    try {
      const widget = pagedWidget()
      await widget.navigateToPage(250)
      widget.enterGraphicsMode()
      await vi.advanceTimersByTimeAsync(3000)
      expect(widget.getReaderState().subpage).toBe(0)
      widget.exitGraphicsMode()
      await vi.advanceTimersByTimeAsync(1000)
      expect(widget.getReaderState().subpage).toBe(1)
      widget.destroy()
    } finally { vi.useRealTimers() }
  })

  it('subpageRotationMs 0 disables rotation entirely', async () => {
    vi.useFakeTimers()
    try {
      const widget = pagedWidget({ subpageRotationMs: 0 })
      await widget.navigateToPage(250)
      await vi.advanceTimersByTimeAsync(5000)
      expect(widget.getReaderState().subpage).toBe(0)
      widget.destroy()
    } finally { vi.useRealTimers() }
  })
})
