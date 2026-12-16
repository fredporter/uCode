import { describe, expect, it, vi } from 'vitest'
import { bufferToGrid, createBuffer, patternToChar } from '@udos/gridcore'
import { CanvasViewport } from '../src/canvas/CanvasViewport'

function makeFakeContext() {
  return {
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    strokeRect: vi.fn(),
    strokeStyle: '',
    fillStyle: '',
    font: '',
    textBaseline: '',
    textAlign: '',
    lineWidth: 1,
  }
}

function makeFakeCanvas() {
  const canvas = {
    width: 0,
    height: 0,
    style: { filter: '', padding: '' },
    remove: vi.fn(),
    getContext: () => makeFakeContext(),
  }
  return canvas
}

;(globalThis as unknown as { document: unknown }).document = {
  createElement: (tag: string) => (tag === 'canvas' ? makeFakeCanvas() : {}),
}

function makeViewport(withGridlines = false) {
  const viewport = new CanvasViewport({
    width: 600,
    height: 400,
    zoom: 1,
    borderMode: 2,
    displayMode: 'teletext',
    palette: 'teletext',
    font: 'teletext50',
    showGridlines: withGridlines,
  })
  viewport.render(bufferToGrid(createBuffer(40, 25)))
  return viewport
}

describe('CanvasViewport pan/zoom/gridlines', () => {
  it('maps canvas points to cells through the current layout', () => {
    const viewport = makeViewport()
    const layout = viewport.getLayout()!
    expect(layout).toBeTruthy()
    const cell = viewport.pointToCell(layout.offsetX + 2 * 24 * layout.scale + 1, layout.offsetY + 1)
    expect(cell).toEqual({ x: 2, y: 0 })
    expect(viewport.pointToCell(-100, -100)).toBeNull()
  })

  it('keeps the anchored cell stationary on anchored zoom', () => {
    const viewport = makeViewport()
    const layout = viewport.getLayout()!
    const anchor = { x: layout.offsetX + 10 * 24 * layout.scale + 4, y: layout.offsetY + 5 * 24 * layout.scale + 4 }
    const before = viewport.pointToCell(anchor.x, anchor.y)
    expect(before).toEqual({ x: 10, y: 5 })
    viewport.setZoom(2, anchor)
    const after = viewport.pointToCell(anchor.x, anchor.y)
    expect(after).toEqual({ x: 10, y: 5 })
  })

  it('clamps pan so content cannot be panned away', () => {
    const viewport = makeViewport()
    viewport.setZoom(4)
    viewport.panBy(100_000, 100_000)
    const pan = viewport.getPan()
    expect(pan.x).toBeGreaterThanOrEqual(0)
    expect(pan.y).toBeGreaterThanOrEqual(0)
    viewport.panBy(-100_000, -100_000)
    const maxed = viewport.getPan()
    expect(maxed.x).toBeLessThan(100_000)
    expect(maxed.y).toBeLessThan(100_000)
    const layout = viewport.getLayout()!
    expect(layout.panX).toBe(maxed.x)
  })

  it('toggles gridlines without changing zoom or pan state', () => {
    const viewport = makeViewport(false)
    expect(viewport.getShowGridlines()).toBe(false)
    viewport.setShowGridlines(true)
    expect(viewport.getShowGridlines()).toBe(true)
    expect(viewport.getZoom()).toBe(1)
    viewport.setShowGridlines(false)
    expect(viewport.getShowGridlines()).toBe(false)
  })

  it('draws focus/pressed overlay rects in lattice dots without touching the buffer (F2 S3)', () => {
    const viewport = makeViewport()
    const fake = viewport as unknown as {
      context: { strokeRect: ReturnType<typeof vi.fn> }
    }
    viewport.setFocusRect({ x: 6, y: 50, width: 60, height: 5 })
    expect(viewport.getFocusRect()).toEqual({ x: 6, y: 50, width: 60, height: 5 })
    expect(fake.context.strokeRect).toHaveBeenCalledWith(48, 240, 480, 24)
    fake.context.strokeRect.mockClear()
    viewport.setPressedRect({ x: 6, y: 50, width: 60, height: 5 })
    expect(fake.context.strokeRect.mock.calls.length).toBeGreaterThanOrEqual(2)
    viewport.setFocusRect(null)
    viewport.setPressedRect(null)
    expect(viewport.getFocusRect()).toBeNull()
    expect(viewport.getPressedRect()).toBeNull()
  })

  it('honours flash on mosaic cells ([11d1a] S1): off phase skips the mosaic ink', () => {
    vi.useFakeTimers()
    try {
      const buf = createBuffer(4, 2)
      // Pattern 63 (all six dots lit) at (0,0) with flash set.
      buf[0][0] = { char: patternToChar(63), fg: 7, bg: 0, mosaic: true, blink: true }
      const viewport = new CanvasViewport({
        width: 240, height: 120, zoom: 1, borderMode: 2,
        displayMode: 'teletext', palette: 'teletext', font: 'teletext50',
        motionPreference: 'no-preference',
      })
      viewport.render(bufferToGrid(buf))
      const ctx = (viewport as unknown as {
        context: { fillRect: ReturnType<typeof vi.fn> }
      }).context
      // On phase: pattern 63 fills all six sub-blocks (each 13x9 incl. the
      // 1px overlap) at the cell origin — count them among the bg fills.
      const ink = () => ctx.fillRect.mock.calls.filter((c) => c[2] === 13 && c[3] === 9).length
      expect(ink()).toBe(6)
      // Off phase at 500 ms: the flashing mosaic cell is skipped entirely.
      vi.advanceTimersByTime(500)
      expect(ink()).toBe(6)
      // On phase again at 1000 ms: six more sub-block fills.
      vi.advanceTimersByTime(500)
      expect(ink()).toBe(12)
      viewport.destroy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('draws a double-height glyph once over two rows, bottom cell bg-only ([11d1a] S2)', () => {
    const buf = createBuffer(4, 3)
    buf[0][0] = { char: 'A', fg: 7, bg: 0, dh: 'top' }
    buf[1][0] = { char: 'A', fg: 7, bg: 0, dh: 'bottom' }
    const viewport = new CanvasViewport({
      width: 240, height: 120, zoom: 1, borderMode: 2,
      displayMode: 'teletext', palette: 'teletext', font: 'teletext50',
      motionPreference: 'no-preference',
    })
    viewport.render(bufferToGrid(buf))
    const ctx = (viewport as unknown as {
      context: { fillText: ReturnType<typeof vi.fn>; scale: ReturnType<typeof vi.fn> }
    }).context
    // Exactly one glyph draw for the dh pair, stretched 2x vertically.
    const aDraws = ctx.fillText.mock.calls.filter((c) => c[0] === 'A')
    expect(aDraws.length).toBe(1)
    expect(ctx.scale.mock.calls.some((c) => c[0] === 1 && c[1] === 2)).toBe(true)
    viewport.destroy()
  })

  it('draws a double-width glyph once over two cells, right cell bg-only (CP2)', () => {
    const buf = createBuffer(4, 2)
    buf[0][0] = { char: 'W', fg: 7, bg: 0, dw: 'left' }
    buf[0][1] = { char: ' ', fg: 7, bg: 0, dw: 'right' }
    const viewport = new CanvasViewport({
      width: 240, height: 120, zoom: 1, borderMode: 2,
      displayMode: 'teletext', palette: 'teletext', font: 'teletext50',
      motionPreference: 'no-preference',
    })
    viewport.render(bufferToGrid(buf))
    const ctx = (viewport as unknown as {
      context: { fillText: ReturnType<typeof vi.fn>; scale: ReturnType<typeof vi.fn> }
    }).context
    const wDraws = ctx.fillText.mock.calls.filter((c) => c[0] === 'W')
    expect(wDraws.length).toBe(1)
    expect(ctx.scale.mock.calls.some((c) => c[0] === 2 && c[1] === 1)).toBe(true)
    viewport.destroy()
  })

  it('hides concealed ink as background; revealed ink uses fg (CP3)', () => {
    const buf = createBuffer(2, 1)
    buf[0][0] = { char: 'S', fg: 7, bg: 0, concealed: true }
    buf[0][1] = { char: 'V', fg: 7, bg: 0, concealed: false }
    const viewport = new CanvasViewport({
      width: 240, height: 120, zoom: 1, borderMode: 2,
      displayMode: 'teletext', palette: 'teletext', font: 'teletext50',
      motionPreference: 'no-preference',
    })
    const ctx = (viewport as unknown as {
      context: { fillText: ReturnType<typeof vi.fn>; fillStyle: string }
    }).context
    // Record the ink colour at draw time: concealed must equal the cell's
    // background colour, revealed must equal its foreground colour.
    const drawn: Array<{ ch: string; style: string }> = []
    ctx.fillText.mockImplementation((ch: string) => {
      drawn.push({ ch, style: ctx.fillStyle })
    })
    viewport.render(bufferToGrid(buf))
    const s = drawn.find((d) => d.ch === 'S')
    const v = drawn.find((d) => d.ch === 'V')
    expect(s).toBeTruthy()
    expect(v).toBeTruthy()
    expect(s!.style).not.toBe(v!.style)
    // palette index 0 (bg) both cells share; the concealed S is drawn in
    // that same colour while V is drawn in the fg colour (index 7).
    // Teletext palette: index 7 is near-white, index 0 is black.
    expect(s!.style.toLowerCase()).toContain('000')
    expect(v!.style.toLowerCase()).not.toContain('000')
    viewport.destroy()
  })

  it('clamps zoom to the GridCore range', () => {
    const viewport = makeViewport()
    viewport.setZoom(1000)
    expect(viewport.getZoom()).toBe(16)
    viewport.setZoom(0)
    expect(viewport.getZoom()).toBe(1)
  })
})
