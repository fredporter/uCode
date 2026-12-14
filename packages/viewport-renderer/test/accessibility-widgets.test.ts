import { describe, expect, it, vi } from 'vitest'
import { SurfaceStore, bufferToGrid, createBuffer, renderReaderTeletextPage, teletextContent } from '@udos/gridcore'
import { PixelWidget } from '../src/widgets/PixelWidget'
import { GridWidget } from '../src/widgets/GridWidget'
import { LayerWidget } from '../src/widgets/LayerWidget'
import { GlyphPanelWidget } from '../src/widgets/GlyphPanelWidget'
import { CanvasViewport } from '../src/canvas/CanvasViewport'

class FakeElement {
  style: Record<string, string> = {}
  children: FakeElement[] = []
  textContent = ''
  title = ''
  placeholder = ''
  value = ''
  type = ''
  min = ''; max = ''; step = ''
  selected = false
  listeners: Record<string, Function[]> = {}
  width = 600; height = 400
  attrs: Record<string, string> = {}
  constructor(public tagName: string) {}
  appendChild(c: FakeElement) { this.children.push(c); return c }
  remove() {}
  addEventListener(t: string, fn: Function) { (this.listeners[t] ??= []).push(fn) }
  removeEventListener(t: string, fn: Function) { const l = this.listeners[t]; if (l) this.listeners[t] = l.filter(h => h !== fn) }
  setAttribute(n: string, v: string) { this.attrs[n] = v }
  getAttribute(n: string) { return this.attrs[n] ?? null }
  tabIndex = -1
  set innerHTML(_v: string) { this.children = [] }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height } }
  setPointerCapture(_id: number) {}
  click() { (this.listeners.click ?? []).forEach(fn => fn({})) }
  dispatch(t: string, e: Record<string, unknown> = {}) {
    (this.listeners[t] ?? []).forEach(fn => fn({ clientX: 0, clientY: 0, pointerId: 1, deltaY: -100, preventDefault: () => {}, stopPropagation: () => {}, ...e }))
  }
  findAll(p: (el: FakeElement) => boolean): FakeElement[] {
    const o: FakeElement[] = []; const w = (el: FakeElement) => { if (p(el)) o.push(el); el.children.forEach(w) }; w(this); return o
  }
}
function fakeCtx() {
  return { clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), strokeRect: vi.fn(), strokeStyle: '', fillStyle: '', font: '', textBaseline: '', textAlign: '', lineWidth: 1 }
}
class FakeCanvas extends FakeElement {
  constructor() { super('canvas') }
  getContext() { return fakeCtx() }
  toDataURL() { return '' }
  toBlob(_cb: unknown) {}
}
;(globalThis as unknown as { document: unknown }).document = { createElement: (t: string) => (t === 'canvas' ? new FakeCanvas() : new FakeElement(t)) }
function asFake(el: unknown): FakeElement { return el as unknown as FakeElement }
function liveSpans(r: FakeElement) { return r.findAll(el => el.attrs['aria-live'] === 'polite' && el.attrs.role === 'status') }

describe('F5 widget accessibility', () => {
  it('Pixel/Grid/Layer announce cursor moves in a polite live region', () => {
    const ps = new SurfaceStore(); const px = new PixelWidget({ store: ps, width: 600, height: 400 })
    const pr = asFake(px.getElement()); expect(liveSpans(pr).length).toBeGreaterThanOrEqual(1)
    const pc = pr.findAll(el => el.tagName === 'canvas')[0]; pc.dispatch('keydown', { key: 'ArrowRight' })
    expect(px.getStatusText()).toContain('Cursor at 1,0'); expect(pc.attrs['aria-label']).toContain('Cursor at 1,0'); px.destroy()
    const gs = new SurfaceStore({ cols: 4, rows: 2 }); const gr = new GridWidget({ store: gs, width: 600, height: 400 })
    const grr = asFake(gr.getElement()); expect(liveSpans(grr).length).toBeGreaterThanOrEqual(1)
    const gc = grr.findAll(el => el.tagName === 'canvas')[0]; gc.dispatch('keydown', { key: 'ArrowDown' })
    expect(gr.getStatusText()).toContain('Cursor at 0,1'); gr.destroy()
    const ls = new SurfaceStore({ cols: 4, rows: 2 }); const lay = ls.layerComposer.createLayer({ name: 'terrain', buffer: createBuffer(4, 2) }); ls.setSelectedLayerId(lay.id); const la = new LayerWidget({ store: ls, width: 600, height: 400 })
    const lr = asFake(la.getElement()); expect(liveSpans(lr).length).toBeGreaterThanOrEqual(1)
    const lc = lr.findAll(el => el.tagName === 'canvas')[0]; lc.dispatch('keydown', { key: 'ArrowRight' })
    expect(la.getStatusText()).toContain('Cursor at 1,0'); la.destroy()
  })
  it('GlyphPanel status is a polite atomic live region', () => {
    const s = new SurfaceStore(); const p = new GlyphPanelWidget({ store: s })
    const spans = liveSpans(asFake(p.getElement())); expect(spans.length).toBe(1); expect(spans[0].attrs['aria-atomic']).toBe('true'); p.destroy()
  })
  it('reduced motion stills blink and blocks Pixel playback', () => {
    const vp = new CanvasViewport({ width: 240, height: 240, zoom: 1, borderMode: 2, displayMode: 'teletext', palette: 'teletext', font: 'teletext50', motionPreference: 'reduced' })
    expect(vp.isReducedMotion()).toBe(true); expect(vp.motionPolicy().allowBlinkTimer).toBe(false); vp.destroy()
    const s = new SurfaceStore(); const px = new PixelWidget({ store: s, width: 600, height: 400, motionPreference: 'reduced' })
    expect(px.isReducedMotion()).toBe(true)
    asFake(px.getElement()).findAll(el => el.tagName === 'button' && el.textContent.includes('Play'))[0]?.click()
    expect(px.getStatusText()).toContain('reduced motion'); px.destroy()
  })
  it('no-preference allows blink', () => {
    const vp = new CanvasViewport({ width: 240, height: 240, zoom: 1, borderMode: 2, displayMode: 'teletext', palette: 'teletext', font: 'teletext50', motionPreference: 'no-preference' })
    expect(vp.isReducedMotion()).toBe(false); expect(vp.motionPolicy().allowBlinkTimer).toBe(true); vp.destroy()
  })
  it('Sprint E: canvas blink toggles NEWFLASH at 500 ms and steadies under reduced motion', () => {
    vi.useFakeTimers()
    try {
      const flashing = bufferToGrid(renderReaderTeletextPage(101, teletextContent(101, { vaultLibraries: [], vaultLoaded: true, vaultError: null }), { clock: 'Mon 01 Jan 12:00/00' }))
      const opts = { width: 888, height: 500, zoom: 1, borderMode: 1 as const, displayMode: 'teletext' as const, palette: 'teletext' as const, font: 'teletext50' as const }
      const vp = new CanvasViewport({ ...opts, motionPreference: 'no-preference' })
      vp.render(flashing)
      const ctx = (vp as unknown as { context: { fillText: ReturnType<typeof vi.fn> } }).context
      // Probe 'F': on P101 it occurs only in the NEWFLASH banner (the
      // title/body contain other letters — e.g. 'N' — that are not blink
      // cells and draw every frame).
      const countF = () => ctx.fillText.mock.calls.filter((c) => c[0] === 'F').length
      expect(countF()).toBe(1)
      // Off phase at 500 ms: the blink banner is skipped, so no new 'F'.
      vi.advanceTimersByTime(500)
      expect(countF()).toBe(1)
      // On phase at 1000 ms: the banner returns and 'F' is drawn again.
      vi.advanceTimersByTime(500)
      expect(countF()).toBe(2)
      vp.destroy()
      const still = new CanvasViewport({ ...opts, motionPreference: 'reduced' })
      still.render(flashing)
      const stillCtx = (still as unknown as { context: { fillText: ReturnType<typeof vi.fn> } }).context
      const stillCount = () => stillCtx.fillText.mock.calls.filter((c) => c[0] === 'F').length
      expect(stillCount()).toBe(1)
      vi.advanceTimersByTime(2000)
      expect(stillCount()).toBe(1)
      still.destroy()
    } finally { vi.useRealTimers() }
  })
})
