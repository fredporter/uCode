import { describe, expect, it } from 'vitest'
import {
  calculateViewportLayout,
  calculateViewportSize,
  clampPan,
  clampViewportZoom,
  viewportPointToCell,
  zoomPanAtAnchor,
  type Viewport,
} from '../src/viewport/calculator'

const viewport: Viewport = {
  cols: 40,
  rows: 25,
  zoom: 1,
  borderMode: 2,
  displayMode: 'teletext',
}

describe('viewport calculator (pan/zoom/gridlines)', () => {
  it('keeps calculateViewportSize scale/width/height compatible at zoom 1 without pan', () => {
    const size = calculateViewportSize(800, 500, viewport, 24, 24)
    const layout = calculateViewportLayout(800, 500, viewport, 24, 24)
    expect(size.scale).toBeCloseTo(layout.scale)
    expect(size.width).toBeCloseTo(layout.width)
    expect(size.height).toBeCloseTo(layout.height)
    expect(layout.panX).toBe(0)
    expect(layout.panY).toBe(0)
    expect(layout.offsetX).toBeGreaterThanOrEqual(0)
  })

  it('clamps zoom to a sane range and defaults invalid zoom to 1', () => {
    expect(clampViewportZoom(0)).toBe(1)
    expect(clampViewportZoom(Number.NaN)).toBe(1)
    expect(clampViewportZoom(1000)).toBe(16)
    expect(clampViewportZoom(0.01)).toBe(0.25)
  })

  it('collapses pan when content fits the viewport and clamps it when zoomed in', () => {
    const fit = calculateViewportLayout(800, 500, { ...viewport, panX: 500, panY: 500 }, 24, 24)
    expect(fit.panX).toBe(0)
    expect(fit.panY).toBe(0)

    const zoomed = calculateViewportLayout(400, 300, { ...viewport, zoom: 4, panX: 10_000, panY: -50 }, 24, 24)
    expect(zoomed.width).toBeGreaterThan(400)
    expect(zoomed.panX).toBeLessThan(10_000)
    expect(zoomed.panY).toBe(0)
    expect(clampPan(10_000, 10_000, 100, 100, 50, 50)).toEqual({ panX: 50, panY: 50 })
  })

  it('maps container points to cells and back consistently', () => {
    const layout = calculateViewportLayout(800, 500, viewport, 24, 24)
    const cell = viewportPointToCell(layout.offsetX + 24 * layout.scale + 1, layout.offsetY + 1, layout, 24, 24, 40, 25)
    expect(cell).toEqual({ x: 1, y: 0 })
    expect(viewportPointToCell(-1, -1, layout, 24, 24, 40, 25)).toBeNull()
    expect(viewportPointToCell(layout.offsetX + 40 * 24 * layout.scale + 5, layout.offsetY, layout, 24, 24, 40, 25)).toBeNull()
  })

  it('keeps the anchor cell stationary across an anchored zoom', () => {
    const before = calculateViewportLayout(600, 400, { ...viewport, zoom: 1 }, 24, 24)
    const anchor = { px: before.offsetX + 10 * 24 * before.scale + 4, py: before.offsetY + 5 * 24 * before.scale + 4 }
    const cellBefore = viewportPointToCell(anchor.px, anchor.py, before, 24, 24, 40, 25)
    expect(cellBefore).toEqual({ x: 10, y: 5 })

    const pan = zoomPanAtAnchor(before.panX, before.panY, before.scale, before.scale * 2, anchor.px, anchor.py, before.offsetX, before.offsetY)
    const after = calculateViewportLayout(600, 400, { ...viewport, zoom: 2, panX: pan.panX, panY: pan.panY }, 24, 24)
    const cellAfter = viewportPointToCell(anchor.px, anchor.py, after, 24, 24, 40, 25)
    expect(cellAfter).toEqual({ x: 10, y: 5 })
  })
})
