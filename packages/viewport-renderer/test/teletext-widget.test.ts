import { describe, expect, it, vi } from 'vitest'
import { readingCellRect } from '@udos/gridcore'
import { TeletextWidget } from '../src/widgets/TeletextWidget'

vi.mock('../src/canvas/CanvasViewport', () => ({
  CanvasViewport: class {
    private element: HTMLCanvasElement | null = null
    render(): void {}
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
