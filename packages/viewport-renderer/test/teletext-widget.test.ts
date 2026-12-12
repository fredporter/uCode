import { describe, expect, it, vi } from 'vitest'
import { TeletextWidget } from '../src/widgets/TeletextWidget'

vi.mock('../src/canvas/CanvasViewport', () => ({
  CanvasViewport: class {
    render(): void {}
    update(): void {}
    updateCell(): void {}
    destroy(): void {}
    getElement(): HTMLCanvasElement {
      return document.createElement('canvas')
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
