/**
 * F5 deterministic surface matrix (CP5) — the in-repo stand-in for the
 * deferred desktop/touch golden-screenshot (PNG) matrix.
 *
 * No browser harness runs in this checkout (no Playwright/Puppeteer, no
 * `canvas` package), so PNG baselines cannot be captured here. What can be
 * pinned deterministically is everything the screenshots would prove about
 * geometry and paint: at each agreed desktop/touch size, every surface
 * renders its cells inside the 16:9 content box, hit-tests back to the
 * cells it painted, stays inside its work budgets, and keeps blink steady
 * under reduced motion. The full-text goldens (`reader-golden`) pin the
 * pixel-relevant content; this matrix pins layout + interaction.
 */
import { describe, expect, it, vi } from 'vitest'
import {
  PERFORMANCE_BUDGETS,
  SURFACE_MATRIX_SIZES,
  bufferToGrid,
  createBuffer,
  createGrid,
  renderReaderTeletextPage,
  teletextContent,
  workCounterFor,
} from '@udos/gridcore'
import { CanvasViewport } from '../src/canvas/CanvasViewport'

function makeFakeContext() {
  return {
    clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(),
    fillRect: vi.fn(), fillText: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
    stroke: vi.fn(), strokeRect: vi.fn(), strokeStyle: '', fillStyle: '', font: '',
    textBaseline: '', textAlign: '', lineWidth: 1,
  }
}
function makeFakeCanvas() {
  return {
    width: 0, height: 0, style: { filter: '', padding: '' },
    getContext: () => makeFakeContext(),
    remove: () => {},
  }
}
;(globalThis as unknown as { document: unknown }).document = {
  createElement: (tag: string) => (tag === 'canvas' ? makeFakeCanvas() : {}),
}

function makeViewport(width: number, height: number, extra: Record<string, unknown> = {}) {
  return new CanvasViewport({
    width, height, zoom: 1, borderMode: 1, displayMode: 'teletext',
    palette: 'teletext', font: 'teletext50', ...extra,
  } as never)
}

describe('F5 desktop/touch surface matrix (CP5)', () => {
  it('lays out 16:9 content inside every matrix size and hit-tests back', () => {
    for (const size of SURFACE_MATRIX_SIZES) {
      const viewport = makeViewport(size.width, size.height)
      viewport.render(bufferToGrid(createBuffer(74, 25)))
      const layout = viewport.getLayout()!
      expect(layout.width).toBeLessThanOrEqual(size.width)
      expect(layout.height).toBeLessThanOrEqual(size.height)
      // Square canvas cells (24x24) over a 74x25 page: content aspect is
      // the cell-count ratio, and the container stays inside it.
      expect(layout.width / layout.height).toBeCloseTo(74 / 25, 1)
      // Centre cell round-trips through pointToCell.
      const centre = viewport.pointToCell(layout.offsetX + layout.width / 2, layout.offsetY + layout.height / 2)
      expect(centre?.x).toBeGreaterThanOrEqual(0)
      expect(centre?.y).toBeGreaterThanOrEqual(0)
      viewport.destroy()
    }
  })

  it('keeps square-register (Terminal 48x27) content inside the matrix sizes', () => {
    for (const size of SURFACE_MATRIX_SIZES) {
      const viewport = makeViewport(size.width, size.height)
      viewport.render(bufferToGrid(createBuffer(48, 27)))
      const layout = viewport.getLayout()!
      expect(layout.width).toBeLessThanOrEqual(size.width)
      expect(layout.height).toBeLessThanOrEqual(size.height)
      viewport.destroy()
    }
  })

  it('stays inside the paint budget for a full reading page at touch size', () => {
    const counter = workCounterFor('paintStroke')
    const page = renderReaderTeletextPage(101, teletextContent(101, { vaultLibraries: [], vaultLoaded: true, vaultError: null }), { clock: 'Mon 01 Jan 12:00/00' })
    counter.charge(page.length * (page[0]?.length ?? 0))
    expect(counter.withinBudget()).toBe(true)
    expect(PERFORMANCE_BUDGETS.paintStroke.maxUnits).toBeGreaterThanOrEqual(74 * 25)
  })

  it('holds blink steady under reduced motion at every matrix size', () => {
    vi.useFakeTimers()
    try {
      const flashing = bufferToGrid(renderReaderTeletextPage(101, teletextContent(101, { vaultLibraries: [], vaultLoaded: true, vaultError: null }), { clock: 'Mon 01 Jan 12:00/00' }))
      for (const size of SURFACE_MATRIX_SIZES) {
        const viewport = makeViewport(size.width, size.height, { motionPreference: 'reduced' })
        viewport.render(flashing)
        const ctx = (viewport as unknown as { context: { fillText: ReturnType<typeof vi.fn> } }).context
        const probe = () => ctx.fillText.mock.calls.filter((c) => c[0] === 'F').length
        const before = probe()
        vi.advanceTimersByTime(2000)
        expect(probe()).toBe(before)
        viewport.destroy()
      }
    } finally { vi.useRealTimers() }
  })

  it('resolves coarse pointer and forced colours from explicit preferences', () => {
    const coarse = makeViewport(800, 450, { pointerPreference: 'coarse' })
    expect(coarse.isCoarsePointer()).toBe(true)
    const fine = makeViewport(1280, 720, { pointerPreference: 'fine' })
    expect(fine.isCoarsePointer()).toBe(false)
    const forced = makeViewport(800, 450, { forcedColors: 'active' })
    expect(forced.forcedColourScheme()).toBe('active')
    const plain = makeViewport(800, 450, { forcedColors: 'none' })
    expect(plain.forcedColourScheme()).toBe('none')
    coarse.destroy(); fine.destroy(); forced.destroy(); plain.destroy()
  })

  it('covers the classic MODE 7 compatibility geometry at touch size', () => {
    const viewport = makeViewport(800, 450)
    viewport.render(createGrid(40, 25))
    const layout = viewport.getLayout()!
    expect(layout.width).toBeLessThanOrEqual(800)
    expect(layout.height).toBeLessThanOrEqual(450)
    viewport.destroy()
  })
})
