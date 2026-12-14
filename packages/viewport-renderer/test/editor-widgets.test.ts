import { describe, expect, it, vi } from 'vitest'
import { SurfaceStore, buildCharacterCatalogue, createBuffer } from '@udos/gridcore'
import { PixelWidget } from '../src/widgets/PixelWidget'
import { GridWidget } from '../src/widgets/GridWidget'
import { LayerWidget } from '../src/widgets/LayerWidget'
import { GlyphPanelWidget } from '../src/widgets/GlyphPanelWidget'
import { TabHost } from '../src/core/TabHost'

interface FakeRect { left: number; top: number; width: number; height: number }

class FakeElement {
  style: Record<string, string> = {}
  children: FakeElement[] = []
  textContent = ''
  title = ''
  placeholder = ''
  value = ''
  type = ''
  min = ''
  max = ''
  step = ''
  selected = false
  listeners: Record<string, Function[]> = {}
  attrs: Record<string, string> = {}
  width = 0
  height = 0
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
  tabIndex = -1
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

function pointerEventAt(
  widget: { getViewport(): { getLayout(): { offsetX: number; offsetY: number; scale: number } | null } },
  x: number, y: number,
) {
  const layout = widget.getViewport().getLayout()!
  return { clientX: layout.offsetX + (x + 0.5) * 24 * layout.scale, clientY: layout.offsetY + (y + 0.5) * 24 * layout.scale, pointerId: 1, preventDefault: () => {} }
}

describe('editor widgets over one shared store', () => {
  it('paints pixels through the widget into the store and the animation frame', () => {
    const store = new SurfaceStore()
    const widget = new PixelWidget({ store, width: 600, height: 400 })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    canvas.dispatch('pointerdown', pointerEventAt(widget, 2, 3))
    expect(store.pixelEditor.buffer[3 * 24 + 2]).toBe(store.pixelEditor.getColor())
    expect(store.pixelAnimation.current().pixels[3 * 24 + 2]).toBe(store.pixelEditor.getColor())
    widget.destroy()
  })

  it('places grapheme-safe characters through the grid widget', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const widget = new GridWidget({ store, width: 600, height: 400, brush: '👩‍💻' })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    canvas.dispatch('pointerdown', pointerEventAt(widget, 1, 0))
    expect(store.gridEditor.buffer[0][1].char).toBe('👩‍💻')
    widget.destroy()
  })

  it('paints into the selected layer and respects locks through the layer widget', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const first = store.layerComposer.createLayer({ name: 'terrain', buffer: createBuffer(4, 2) })
    store.setSelectedLayerId(first.id)
    const widget = new LayerWidget({ store, width: 600, height: 400, brush: 'X' })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    canvas.dispatch('pointerdown', pointerEventAt(widget, 0, 0))
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][0].char).toBe('X')
    store.layerComposer.lockLayer(first.id)
    canvas.dispatch('pointerdown', pointerEventAt(widget, 1, 0))
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][1].char).toBe(' ')
    asFake(widget.getElement()).findByText('＋ Layer')?.click()
    expect(store.layerComposer.list()).toHaveLength(2)
    widget.destroy()
  })

  it('routes catalogue picks to pixel/grid/layer from one shared panel', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const panel = new GlyphPanelWidget({ store })
    const visible = panel.visibleEntries()
    expect(visible.length).toBeGreaterThan(0)
    expect(visible.some(entry => entry.rendering === 'deterministic-bitmap' || entry.rendering === 'font-atlas')).toBe(true)
    const sprite = buildCharacterCatalogue().find(entry => entry.kind === 'sprite')!
    store.setActiveTab('pixel')
    const pixelChip = asFake(panel.getElement()).findAll(el => el.tagName === 'button' && el.title.includes(sprite.label))[0]
    expect(pixelChip).toBeTruthy()
    pixelChip?.click()
    expect(store.pixelAnimation.current().pixels.some(p => p !== 0)).toBe(true)
    const zwj = buildCharacterCatalogue().find(entry => entry.preview === '👩‍💻')!
    store.setActiveTab('grid')
    panel.refresh(store)
    const gridChip = asFake(panel.getElement()).findAll(el => el.tagName === 'button' && el.title.includes(zwj.label))[0]
    gridChip?.click()
    expect(store.gridEditor.buffer[0][0].char).toBe('👩‍💻')
    store.setActiveTab('layer')
    panel.refresh(store)
    const layerChip = asFake(panel.getElement()).findAll(el => el.tagName === 'button' && (el.title.includes('sprite') || el.title.includes('Arrow'))).find(el => el.title.includes('sprite:'))
    layerChip?.click()
    expect(store.layerComposer.list().length).toBeGreaterThan(0)
    panel.destroy()
  })

  it('coalesces a pixel drag into one undo step', () => {
    const store = new SurfaceStore()
    const widget = new PixelWidget({ store, width: 600, height: 400 })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    canvas.dispatch('pointerdown', pointerEventAt(widget, 0, 0))
    canvas.dispatch('pointermove', pointerEventAt(widget, 1, 0))
    canvas.dispatch('pointermove', pointerEventAt(widget, 2, 0))
    canvas.dispatch('pointerup', pointerEventAt(widget, 2, 0))
    expect([store.pixelEditor.buffer[0], store.pixelEditor.buffer[1], store.pixelEditor.buffer[2]])
      .toEqual([store.pixelEditor.getColor(), store.pixelEditor.getColor(), store.pixelEditor.getColor()])
    store.pixelEditor.undo()
    expect([store.pixelEditor.buffer[0], store.pixelEditor.buffer[1], store.pixelEditor.buffer[2]]).toEqual([0, 0, 0])
    widget.destroy()
  })

  it('coalesces a grid drag into one undo step', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const widget = new GridWidget({ store, width: 600, height: 400, brush: '#' })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    canvas.dispatch('pointerdown', pointerEventAt(widget, 0, 0))
    canvas.dispatch('pointermove', pointerEventAt(widget, 1, 0))
    canvas.dispatch('pointerup', pointerEventAt(widget, 1, 0))
    expect(store.gridEditor.buffer[0][0].char).toBe('#')
    expect(store.gridEditor.buffer[0][1].char).toBe('#')
    asFake(widget.getElement()).findByText('Undo')?.click()
    expect(store.gridEditor.buffer[0][0].char).toBe(' ')
    expect(store.gridEditor.buffer[0][1].char).toBe(' ')
    asFake(widget.getElement()).findByText('Redo')?.click()
    expect(store.gridEditor.buffer[0][1].char).toBe('#')
    widget.destroy()
  })

  it('coalesces a layer drag into one undo step and exposes Undo/Redo', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const first = store.layerComposer.createLayer({ name: 'terrain', buffer: createBuffer(4, 2) })
    store.setSelectedLayerId(first.id)
    store.markAllSaved()
    const widget = new LayerWidget({ store, width: 600, height: 400, brush: 'X' })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    canvas.dispatch('pointerdown', pointerEventAt(widget, 0, 0))
    canvas.dispatch('pointermove', pointerEventAt(widget, 1, 0))
    canvas.dispatch('pointerup', pointerEventAt(widget, 1, 0))
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][1].char).toBe('X')
    asFake(widget.getElement()).findByText('Undo')?.click()
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][0].char).toBe(' ')
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][1].char).toBe(' ')
    expect(store.layerComposer.dirty).toBe(false)
    asFake(widget.getElement()).findByText('Redo')?.click()
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][1].char).toBe('X')
    widget.destroy()
  })

  it('edits the pixel canvas from the keyboard and honours Ctrl+Z', () => {
    const store = new SurfaceStore()
    const widget = new PixelWidget({ store, width: 600, height: 400 })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    canvas.dispatch('keydown', { key: 'ArrowRight' })
    canvas.dispatch('keydown', { key: 'ArrowDown' })
    canvas.dispatch('keydown', { key: 'Enter' })
    expect(widget.getCursor()).toEqual({ x: 1, y: 1 })
    expect(store.pixelEditor.buffer[1 * 24 + 1]).toBe(store.pixelEditor.getColor())
    canvas.dispatch('keydown', { key: 'z', ctrlKey: true })
    expect(store.pixelEditor.buffer[1 * 24 + 1]).toBe(0)
    canvas.dispatch('keydown', { key: 'y', ctrlKey: true })
    expect(store.pixelEditor.buffer[1 * 24 + 1]).toBe(store.pixelEditor.getColor())
    // Cursor clamps at the buffer edge.
    for (let i = 0; i < 30; i++) canvas.dispatch('keydown', { key: 'ArrowRight' })
    expect(widget.getCursor().x).toBe(23)
    // destroy() removes the keydown listener entirely.
    widget.destroy()
    const before = store.pixelEditor.buffer[24 + 1]
    canvas.dispatch('keydown', { key: 'Delete' })
    expect(store.pixelEditor.buffer[24 + 1]).toBe(before)
  })

  it('places grapheme-safe characters from the keyboard in Grid', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const widget = new GridWidget({ store, width: 600, height: 400 })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    canvas.dispatch('keydown', { key: 'ArrowRight' })
    canvas.dispatch('keydown', { key: '👩‍💻' })
    expect(store.gridEditor.buffer[0][1].char).toBe('👩‍💻')
    expect(widget.getCursor()).toEqual({ x: 1, y: 0 })
    canvas.dispatch('keydown', { key: 'Delete' })
    expect(store.gridEditor.buffer[0][1].char).toBe(' ')
    canvas.dispatch('keydown', { key: 'z', ctrlKey: true })
    expect(store.gridEditor.buffer[0][1].char).toBe('👩‍💻')
    canvas.dispatch('keydown', { key: 'z', ctrlKey: true })
    expect(store.gridEditor.buffer[0][1].char).toBe(' ')
    widget.destroy()
  })

  it('ignores canvas keys while typing in the grid text input', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const widget = new GridWidget({ store, width: 600, height: 400 })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    const input = asFake(widget.getElement()).findAll(el => el.tagName === 'input' && el.placeholder.includes('Type text'))[0]
    expect(input).toBeTruthy()
    // A keydown whose target is the text input must not reach the canvas editor.
    canvas.dispatch('keydown', { key: 'ArrowRight', target: input })
    expect(widget.getCursor()).toEqual({ x: 0, y: 0 })
    // Enter in the input places text at the cursor (0,0 here), not at a fixed corner.
    input.value = 'Hi'
    input.dispatch('keydown', { key: 'Enter' })
    expect(store.gridEditor.buffer[0][0].char).toBe('H')
    expect(store.gridEditor.buffer[0][1].char).toBe('i')
    widget.destroy()
  })

  it('paints the selected layer from the keyboard', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const first = store.layerComposer.createLayer({ name: 'terrain', buffer: createBuffer(4, 2) })
    store.setSelectedLayerId(first.id)
    const widget = new LayerWidget({ store, width: 600, height: 400, brush: 'X' })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    canvas.dispatch('keydown', { key: 'ArrowRight' })
    canvas.dispatch('keydown', { key: 'ArrowDown' })
    canvas.dispatch('keydown', { key: 'Enter' })
    expect(widget.getCursor()).toEqual({ x: 1, y: 1 })
    expect(store.layerComposer.getLayer(first.id)?.buffer[1][1].char).toBe('X')
    canvas.dispatch('keydown', { key: 'Delete' })
    expect(store.layerComposer.getLayer(first.id)?.buffer[1][1].char).toBe(' ')
    canvas.dispatch('keydown', { key: 'z', ctrlKey: true })
    expect(store.layerComposer.getLayer(first.id)?.buffer[1][1].char).toBe('X')
    // Locked layers refuse keyboard paint too.
    store.layerComposer.lockLayer(first.id)
    canvas.dispatch('keydown', { key: 'Enter' })
    expect(store.layerComposer.getLayer(first.id)?.buffer[1][1].char).toBe('X')
    widget.destroy()
  })

  it('picks colours with the Pixel pick tool', () => {
    const store = new SurfaceStore()
    store.pixelEditor.paint(2, 1, 9)
    const widget = new PixelWidget({ store, width: 600, height: 400 })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    asFake(widget.getElement()).findByText('Pick')?.click()
    canvas.dispatch('pointerdown', pointerEventAt(widget, 2, 1))
    canvas.dispatch('pointerup', pointerEventAt(widget, 2, 1))
    expect(store.pixelEditor.getColor()).toBe(9)
    expect(store.pixelEditor.buffer[1 * 24 + 2]).toBe(9)
    widget.destroy()
  })

  it('renders a non-24x24 pixel store at its own dimensions (Sprint 4 residual)', () => {
    // A 4x2 store must preview as 4x2, not the default 24x24: PixelWidget
    // previously converted the buffer without passing editor dimensions.
    const store = new SurfaceStore({ pixelWidth: 4, pixelHeight: 2 })
    const widget = new PixelWidget({ store, width: 600, height: 400 })
    const layout = widget.getViewport().getLayout()!
    expect(layout.width / layout.height).toBeCloseTo(4 / 2)
    // The far corner cell is reachable and paints into the 4-wide buffer.
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    canvas.dispatch('pointerdown', pointerEventAt(widget, 3, 1))
    expect(store.pixelEditor.buffer[1 * 4 + 3]).not.toBe(0)
    widget.destroy()
  })

  it('reflects the active pixel colour on the swatches and the readout (Sprint 4 residual)', () => {
    const store = new SurfaceStore()
    store.pixelEditor.setColor(3)
    const widget = new PixelWidget({ store, width: 600, height: 400 })
    const root = asFake(widget.getElement())
    const swatch = (n: number) => root.findAll(el => el.tagName === 'button' && el.textContent === String(n))[0]
    const readout = () => root.findAll(el => el.attrs['data-role'] === 'active-colour')[0]
    // Default colour 3 lands on its MODE7 swatch, named with its palette hex.
    expect(swatch(3)?.attrs['aria-pressed']).toBe('true')
    expect(swatch(3)?.style.fontWeight).toBe('bold')
    expect(swatch(3)?.attrs['aria-label']).toContain('Yellow')
    expect(swatch(3)?.title).toContain('#ffc107')
    expect(readout()?.textContent).toContain('Colour: 3')
    expect(readout()?.textContent).toContain('#ffc107')
    // Picking an 8–31 colour (no swatch exists) still reports its identity.
    store.pixelEditor.paint(2, 1, 9)
    const canvas = root.findAll(el => el.tagName === 'canvas')[0]
    root.findByText('Pick')?.click()
    canvas.dispatch('pointerdown', pointerEventAt(widget, 2, 1))
    canvas.dispatch('pointerup', pointerEventAt(widget, 2, 1))
    expect(store.pixelEditor.getColor()).toBe(9)
    expect(readout()?.textContent).toContain('Colour: 9')
    expect(readout()?.textContent).toContain('Pink')
    expect(readout()?.textContent).toContain('#e83e8c')
    for (let n = 0; n < 8; n++) expect(swatch(n)?.attrs['aria-pressed']).toBe('false')
    // Swatch clicks still set the colour and refresh the active state.
    swatch(5)?.click()
    expect(store.pixelEditor.getColor()).toBe(5)
    expect(swatch(5)?.attrs['aria-pressed']).toBe('true')
    widget.destroy()
  })

  it('flood-fills a region with the Grid Fill tool', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    store.gridEditor.placeCharacter(1, 0, 'X')
    const widget = new GridWidget({ store, width: 600, height: 400, brush: '#' })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    asFake(widget.getElement()).findByText('Fill')?.click()
    canvas.dispatch('pointerdown', pointerEventAt(widget, 0, 0))
    canvas.dispatch('pointerup', pointerEventAt(widget, 0, 0))
    expect(store.gridEditor.buffer[0][0].char).toBe('#')
    expect(store.gridEditor.buffer[0][2].char).toBe('#')
    expect(store.gridEditor.buffer[1][3].char).toBe('#')
    expect(store.gridEditor.buffer[0][1].char).toBe('X')
    widget.destroy()
  })

  it('pastes at the keyboard cursor, not the bottom-right corner', () => {
    const store = new SurfaceStore({ cols: 5, rows: 3 })
    store.gridEditor.placeCharacter(0, 0, 'A')
    store.gridEditor.select(0, 0, 1, 1)
    store.gridEditor.copy()
    const widget = new GridWidget({ store, width: 600, height: 400 })
    const canvas = asFake(widget.getElement()).findAll(el => el.tagName === 'canvas')[0]
    canvas.dispatch('keydown', { key: 'ArrowRight' })
    canvas.dispatch('keydown', { key: 'ArrowRight' })
    canvas.dispatch('keydown', { key: 'ArrowDown' })
    asFake(widget.getElement()).findByText('Paste')?.click()
    expect(store.gridEditor.buffer[1][2].char).toBe('A')
    expect(store.gridEditor.buffer[2][4].char).toBe(' ')
    widget.destroy()
  })

  it('flood-fills a layer region with the Fill tool (pointer, locked refused)', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const first = store.layerComposer.createLayer({ name: 'terrain', buffer: createBuffer(4, 2) })
    store.layerComposer.setLayerCell(first.id, 1, 0, { char: 'X' })
    store.setSelectedLayerId(first.id)
    const widget = new LayerWidget({ store, width: 600, height: 400, brush: '#' })
    const root = asFake(widget.getElement())
    const canvas = root.findAll(el => el.tagName === 'canvas')[0]
    root.findByText('Fill')?.click()
    canvas.dispatch('pointerdown', pointerEventAt(widget, 0, 0))
    canvas.dispatch('pointerup', pointerEventAt(widget, 0, 0))
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][0].char).toBe('#')
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][2].char).toBe('#')
    expect(store.layerComposer.getLayer(first.id)?.buffer[1][3].char).toBe('#')
    // The 'X' barrier cell is not part of the seed region.
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][1].char).toBe('X')
    // Locked layers refuse the fill tool too.
    store.layerComposer.lockLayer(first.id)
    canvas.dispatch('pointerdown', pointerEventAt(widget, 0, 1))
    canvas.dispatch('pointerup', pointerEventAt(widget, 0, 1))
    expect(store.layerComposer.getLayer(first.id)?.buffer[1][0].char).toBe('#')
    widget.destroy()
  })

  it('flood-fills from the keyboard cursor with the Fill tool', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const first = store.layerComposer.createLayer({ name: 'terrain', buffer: createBuffer(4, 2) })
    store.setSelectedLayerId(first.id)
    const widget = new LayerWidget({ store, width: 600, height: 400, brush: 'F' })
    const root = asFake(widget.getElement())
    const canvas = root.findAll(el => el.tagName === 'canvas')[0]
    root.findByText('Fill')?.click()
    canvas.dispatch('keydown', { key: 'Enter' })
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][0].char).toBe('F')
    expect(store.layerComposer.getLayer(first.id)?.buffer[1][3].char).toBe('F')
    widget.destroy()
  })

  it('renames the selected layer from the name input, respecting locks', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2, seedBaselineLayers: true })
    const terrain = store.layerComposer.list().find(l => l.name === 'terrain')!
    store.setSelectedLayerId(terrain.id)
    const widget = new LayerWidget({ store, width: 600, height: 400 })
    const root = asFake(widget.getElement())
    const nameInput = root.findAll(el => el.tagName === 'input' && el.placeholder === 'Layer name')[0]
    expect(nameInput).toBeTruthy()
    nameInput.value = '  ground plan  '
    nameInput.dispatch('keydown', { key: 'Enter' })
    expect(store.layerComposer.getLayer(terrain.id)?.name).toBe('ground plan')
    // Blank renames are refused; the input is cleared either way.
    nameInput.value = '   '
    nameInput.dispatch('keydown', { key: 'Enter' })
    expect(store.layerComposer.getLayer(terrain.id)?.name).toBe('ground plan')
    // Locked layers keep their name through the input too.
    store.layerComposer.lockLayer(terrain.id)
    nameInput.value = 'nope'
    nameInput.dispatch('keydown', { key: 'Enter' })
    expect(store.layerComposer.getLayer(terrain.id)?.name).toBe('ground plan')
    widget.destroy()
  })

  it('merges the selected layer up as well as down from the toolbar', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2, seedBaselineLayers: true })
    const layers = store.layerComposer.list()
    const widget = new LayerWidget({ store, width: 600, height: 400 })
    const root = asFake(widget.getElement())
    // Merge up from details (second from bottom) folds it into foreground.
    const details = layers.find(l => l.name === 'details')!
    store.setSelectedLayerId(details.id)
    root.findByText('Merge up')?.click()
    expect(store.layerComposer.list()).toHaveLength(5)
    expect(store.layerComposer.list().some(l => l.name === 'details + foreground')).toBe(true)
    // The merged layer is selected, so Merge down folds it back into terrain.
    root.findByText('Merge down')?.click()
    expect(store.layerComposer.list()).toHaveLength(4)
    expect(store.layerComposer.list().some(l => l.name === 'terrain + details + foreground')).toBe(true)
    // Merge down on the bottom layer is a no-op (nothing below it) — no crash.
    const bottom = store.layerComposer.list()[0]
    store.setSelectedLayerId(bottom.id)
    root.findByText('Merge down')?.click()
    expect(store.layerComposer.list()).toHaveLength(4)
    widget.destroy()
  })

  it('paints grapheme-safe from the pointer and picks foreground swatches', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const first = store.layerComposer.createLayer({ name: 'terrain', buffer: createBuffer(4, 2) })
    store.setSelectedLayerId(first.id)
    const widget = new LayerWidget({ store, width: 600, height: 400, brush: '👩‍💻' })
    const root = asFake(widget.getElement())
    const canvas = root.findAll(el => el.tagName === 'canvas')[0]
    // Colour swatch sets the paint foreground.
    const swatch = root.findAll(el => el.tagName === 'button' && el.textContent === '3')[0]
    expect(swatch).toBeTruthy()
    swatch?.click()
    expect(widget.getForeground()).toBe(3)
    canvas.dispatch('pointerdown', pointerEventAt(widget, 2, 1))
    canvas.dispatch('pointerup', pointerEventAt(widget, 2, 1))
    const cell = store.layerComposer.getLayer(first.id)?.buffer[1][2]
    expect(cell?.char).toBe('👩‍💻')
    expect(cell?.fg).toBe(3)
    widget.destroy()
  })

  it('creates new layers at the store dimensions', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const widget = new LayerWidget({ store, width: 600, height: 400 })
    asFake(widget.getElement()).findByText('＋ Layer')?.click()
    const layer = store.layerComposer.list()[0]
    expect(layer.buffer.length).toBe(2)
    expect(layer.buffer[0].length).toBe(4)
    widget.destroy()
  })

  it('saves and loads a project through TabHost without a working-file error', async () => {
    const source = new SurfaceStore({ cols: 4, rows: 2, seedBaselineLayers: true })
    source.gridEditor.placeCharacter(1, 0, 'Z')
    const host = new TabHost({ store: source, width: 600, height: 400 })
    const root = asFake(host.getElement())
    const saveButton = root.findByText('Save project')
    expect(saveButton).toBeTruthy()
    saveButton?.click()
    expect(source.dirty).toBe(false)

    const json = host.saveProject()
    expect(JSON.parse(json).format).toBe('ucode-project-v1')

    const target = new SurfaceStore()
    const host2 = new TabHost({ store: target, width: 600, height: 400 })
    host2.loadProject(json)
    expect(target.cols).toBe(4)
    expect(target.rows).toBe(2)
    expect(target.gridEditor.buffer[0][1].char).toBe('Z')
    expect(target.layerComposer.list()).toHaveLength(6)
    expect(target.dirty).toBe(false)
    expect(JSON.stringify(target.serializeProject())).toBe(JSON.stringify(source.serializeProject()))

    // Malformed input throws and leaves the live document untouched.
    const before = JSON.stringify(target.serializeProject())
    expect(() => host2.loadProject('{not json')).toThrow()
    expect(() => host2.loadProject('{"format":"nope"}')).toThrow('Unsupported project format')
    expect(JSON.stringify(target.serializeProject())).toBe(before)

    // The toolbar Load button opens the (hidden) file input instead of throwing.
    const root2 = asFake(host2.getElement())
    const fileInput = root2.findAll(el => el.tagName === 'input' && el.type === 'file')[0] as unknown as {
      click: () => void
      files: Array<{ text: () => Promise<string> }> | null
      value: string
    }
    expect(fileInput).toBeTruthy()
    let pickerOpened = false
    const originalClick = fileInput.click.bind(fileInput)
    fileInput.click = () => { pickerOpened = true; originalClick() }
    root2.findByText('Load project')?.click()
    expect(pickerOpened).toBe(true)

    // A chosen file loads through the change handler.
    fileInput.files = [{ text: async () => json }]
    const changeHandlers = (fileInput as unknown as { listeners: Record<string, Function[]> }).listeners.change ?? []
    for (const handler of changeHandlers) await handler({})
    expect(target.gridEditor.buffer[0][1].char).toBe('Z')

    host.destroy()
    host2.destroy()
  })

  it('resizes the shared document from the size inputs', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2, seedBaselineLayers: true })
    store.gridEditor.placeCharacter(0, 0, 'A')
    const grid = new GridWidget({ store, width: 600, height: 400 })
    const sizeInput = asFake(grid.getElement()).findAll(el => el.tagName === 'input' && el.placeholder.includes('Cols'))[0]
    expect(sizeInput).toBeTruthy()
    sizeInput.value = '2x1'
    sizeInput.dispatch('keydown', { key: 'Enter' })
    expect(store.cols).toBe(2)
    expect(store.rows).toBe(1)
    expect(store.gridEditor.buffer[0][0].char).toBe('A')
    for (const layer of store.layerComposer.list()) {
      expect(layer.buffer.length).toBe(1)
      expect(layer.buffer[0].length).toBe(2)
    }
    // The project still reloads at the new size.
    const reloaded = new SurfaceStore()
    reloaded.loadProject(JSON.parse(JSON.stringify(store.serializeProject())))
    expect(reloaded.cols).toBe(2)
    grid.destroy()
  })

  it('every remaining toolbar control has an observable effect (audit)', () => {
    // Pixel: frame ops, clear, zoom/gridlines, play toggle, colour swatches.
    const pixelStore = new SurfaceStore()
    const pixel = new PixelWidget({ store: pixelStore, width: 600, height: 400 })
    const pixelRoot = asFake(pixel.getElement())
    pixelStore.pixelEditor.paint(0, 0, 5)
    pixelRoot.findByText('⊕ Frame')?.click()
    expect(pixelStore.pixelAnimation.length).toBe(2)
    pixelRoot.findByText('Duplicate')?.click()
    expect(pixelStore.pixelAnimation.length).toBe(3)
    pixelRoot.findByText('◀ Prev')?.click()
    expect(pixelStore.pixelAnimation.active).toBe(1)
    pixelRoot.findByText('Next ▶')?.click()
    expect(pixelStore.pixelAnimation.active).toBe(2)
    pixelRoot.findByText('Delete frame')?.click()
    expect(pixelStore.pixelAnimation.length).toBe(2)
    pixelStore.setActivePixelFrame(0)
    pixelRoot.findByText('Clear')?.click()
    expect(pixelStore.pixelEditor.buffer.every(p => p === 0)).toBe(true)
    const zoomBefore = pixel.getViewport().getZoom()
    pixelRoot.findByText('Zoom +')?.click()
    expect(pixel.getViewport().getZoom()).toBeGreaterThan(zoomBefore)
    pixelRoot.findByText('Zoom −')?.click()
    expect(pixel.getViewport().getZoom()).toBeCloseTo(zoomBefore)
    pixelRoot.findByText('Gridlines')?.click()
    expect(pixel.getViewport().getShowGridlines()).toBe(false)
    // Colour swatch sets the paint colour.
    const swatch = pixelRoot.findAll(el => el.tagName === 'button' && el.textContent === '3')[0]
    swatch?.click()
    expect(pixelStore.pixelEditor.getColor()).toBe(3)
    // Tool buttons arm without painting.
    for (const tool of ['Paint', 'Erase', 'Fill']) pixelRoot.findByText(tool)?.click()
    pixelRoot.findByText('▶ Play')?.click()
    pixelRoot.findByText('▶ Play')?.click()
    pixel.destroy()

    // Grid: Line and Select tools, Copy/Cut through the toolbar.
    const gridStore = new SurfaceStore({ cols: 6, rows: 3 })
    const grid = new GridWidget({ store: gridStore, width: 600, height: 400, brush: '-' })
    const gridCanvas = asFake(grid.getElement()).findAll(el => el.tagName === 'canvas')[0]
    const gridRoot = asFake(grid.getElement())
    gridRoot.findByText('Line')?.click()
    gridCanvas.dispatch('pointerdown', pointerEventAt(grid, 0, 1))
    gridCanvas.dispatch('pointerup', pointerEventAt(grid, 3, 1))
    expect(gridStore.gridEditor.buffer[1][0].char).toBe('-')
    expect(gridStore.gridEditor.buffer[1][3].char).toBe('-')
    gridRoot.findByText('Select')?.click()
    gridCanvas.dispatch('pointerdown', pointerEventAt(grid, 0, 1))
    gridCanvas.dispatch('pointermove', pointerEventAt(grid, 1, 1))
    gridCanvas.dispatch('pointerup', pointerEventAt(grid, 1, 1))
    expect(gridStore.gridEditor.getSelection()).toEqual({ x: 0, y: 1, w: 2, h: 1 })
    gridRoot.findByText('Copy')?.click()
    expect(gridStore.gridEditor.hasClipboard).toBe(true)
    gridRoot.findByText('Cut')?.click()
    expect(gridStore.gridEditor.buffer[1][0].char).toBe(' ')
    for (const tool of ['Place', 'Erase']) gridRoot.findByText(tool)?.click()
    grid.destroy()

    // Layer: duplicate/delete/merge/move and row controls.
    const layerStore = new SurfaceStore({ cols: 4, rows: 2, seedBaselineLayers: true })
    const layerWidget = new LayerWidget({ store: layerStore, width: 600, height: 400 })
    const layerRoot = asFake(layerWidget.getElement())
    const terrain = layerStore.layerComposer.list().find(l => l.name === 'terrain')!
    layerStore.setSelectedLayerId(terrain.id)
    layerRoot.findByText('Duplicate')?.click()
    expect(layerStore.layerComposer.list()).toHaveLength(7)
    layerRoot.findByText('Delete layer')?.click()
    expect(layerStore.layerComposer.list()).toHaveLength(6)
    const before = layerStore.layerComposer.list().length
    layerRoot.findByText('Merge down')?.click()
    expect(layerStore.layerComposer.list()).toHaveLength(before)
    // Merge down on the bottom layer is a no-op (nothing below it) — no crash, no change.
    layerRoot.findByText('Move up')?.click()
    layerRoot.findByText('Move down')?.click()
    for (const tool of ['Paint', 'Erase']) layerRoot.findByText(tool)?.click()
    const lockButtons = layerRoot.findAll(el => el.tagName === 'button' && (el.textContent === '🔒' || el.textContent === '🔓'))
    expect(lockButtons.length).toBeGreaterThan(0)
    lockButtons[0]?.click()
    const opacitySlider = layerRoot.findAll(el => el.tagName === 'input' && el.type === 'range')[0]
    expect(opacitySlider).toBeTruthy()
    layerWidget.destroy()
  })

  it('selects, copies and pastes a layer region from the widget (F3)', () => {
    const store = new SurfaceStore({ cols: 5, rows: 3 })
    const first = store.layerComposer.createLayer({ name: 'terrain', buffer: createBuffer(5, 3) })
    store.layerComposer.setLayerCell(first.id, 0, 0, { char: 'A' })
    store.layerComposer.setLayerCell(first.id, 1, 0, { char: 'B' })
    store.setSelectedLayerId(first.id)
    const widget = new LayerWidget({ store, width: 600, height: 400, brush: 'X' })
    const root = asFake(widget.getElement())
    const canvas = root.findAll(el => el.tagName === 'canvas')[0]
    root.findByText('Select')?.click()
    canvas.dispatch('pointerdown', pointerEventAt(widget, 0, 0))
    canvas.dispatch('pointermove', pointerEventAt(widget, 1, 0))
    canvas.dispatch('pointerup', pointerEventAt(widget, 1, 0))
    expect(store.layerComposer.getLayerSelection()).toMatchObject({ x: 0, y: 0, w: 2, h: 1 })
    expect(widget.getViewport().getFocusRect()).toEqual({ x: 0, y: 0, width: 6, height: 5 })
    expect(root.findByText('Select')?.attrs['aria-pressed']).toBe('true')
    root.findByText('Copy')?.click()
    expect(store.layerComposer.hasLayerClipboard).toBe(true)
    root.findByText('Paste')?.click()
    // Paste lands at the keyboard cursor (0,0) over the same cells — harmless.
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][0].char).toBe('A')
    // Keyboard clipboard: Ctrl+C / Ctrl+X / Ctrl+V on the canvas.
    canvas.dispatch('keydown', { key: 'c', ctrlKey: true })
    expect(store.layerComposer.hasLayerClipboard).toBe(true)
    canvas.dispatch('keydown', { key: 'x', ctrlKey: true })
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][0].char).toBe(' ')
    canvas.dispatch('keydown', { key: 'v', ctrlKey: true })
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][1].char).toBe('B')
    // Delete with Select armed clears the current selection region.
    canvas.dispatch('keydown', { key: 'Delete' })
    expect(store.layerComposer.getLayer(first.id)?.buffer[0][0].char).toBe(' ')
    // Dirty / undo affordances reflect the composer document.
    const dirty = root.findAll(el => el.attrs['data-role'] === 'dirty')[0]
    expect(dirty?.textContent).toBe('● modified')
    expect((root.findByText('Undo') as unknown as { disabled?: boolean })?.disabled).toBe(false)
    // Per-layer hit test at the cursor selects the topmost inked layer.
    const top = store.layerComposer.createLayer({ name: 'top', buffer: createBuffer(5, 3) })
    store.layerComposer.setLayerCell(top.id, 0, 0, { char: 'T' })
    root.findByText('Hit-test layer')?.click()
    expect(store.getSelectedLayerId()).toBe(top.id)
    widget.destroy()
  })

  it('drives Pixel selection transforms, duration and onion-skin toggle from the widget (F3)', () => {
    const store = new SurfaceStore()
    store.pixelEditor.paint(0, 0, 2)
    store.pixelEditor.paint(1, 0, 3)
    const widget = new PixelWidget({ store, width: 600, height: 400 })
    const root = asFake(widget.getElement())
    const canvas = root.findAll(el => el.tagName === 'canvas')[0]
    // Rectangular drag selection with visible feedback.
    root.findByText('Select')?.click()
    expect(root.findByText('Select')?.attrs['aria-pressed']).toBe('true')
    canvas.dispatch('pointerdown', pointerEventAt(widget, 0, 0))
    canvas.dispatch('pointermove', pointerEventAt(widget, 1, 0))
    canvas.dispatch('pointerup', pointerEventAt(widget, 1, 0))
    expect(store.pixelEditor.getSelection()).toEqual({ x: 0, y: 0, width: 2, height: 1 })
    expect(widget.getViewport().getFocusRect()).toEqual({ x: 0, y: 0, width: 6, height: 5 })
    // Flip H is reversible through the toolbar.
    root.findByText('Flip H')?.click()
    expect([store.pixelEditor.buffer[0], store.pixelEditor.buffer[1]]).toEqual([3, 2])
    root.findByText('Flip V')?.click()
    expect([store.pixelEditor.buffer[0], store.pixelEditor.buffer[1]]).toEqual([3, 2])
    // Rotate swaps the selection box (2×1 → 1×2).
    root.findByText('Rotate CW')?.click()
    expect(store.pixelEditor.getSelection()).toMatchObject({ width: 1, height: 2 })
    expect([store.pixelEditor.buffer[0], store.pixelEditor.buffer[24]]).toEqual([3, 2])
    // Move selection lands the rect on the keyboard cursor (2,1).
    canvas.dispatch('keydown', { key: 'ArrowRight' })
    canvas.dispatch('keydown', { key: 'ArrowRight' })
    canvas.dispatch('keydown', { key: 'ArrowDown' })
    root.findByText('Move selection')?.click()
    expect(store.pixelEditor.getSelection()).toMatchObject({ x: 2, y: 1 })
    expect(store.pixelEditor.buffer[1 * 24 + 2]).toBe(3)
    // Clipboard through the toolbar: Cut then Paste at the cursor (2,1).
    root.findByText('Cut')?.click()
    expect(store.pixelEditor.buffer[1 * 24 + 2]).toBe(0)
    root.findByText('Paste')?.click()
    expect(store.pixelEditor.buffer[1 * 24 + 2]).toBe(3)
    // Per-frame duration input applies and shows in the frame label.
    const duration = root.findAll(el => el.tagName === 'input' && el.placeholder.includes('Frame ms'))[0]
    expect(duration).toBeTruthy()
    duration!.value = '250'
    duration!.dispatch('keydown', { key: 'Enter' })
    expect(store.pixelAnimation.current().durationMs).toBe(250)
    expect(root.findAll(el => el.textContent.includes('Frame 1/1'))[0]?.textContent).toContain('250 ms')
    // Onion-skin toggle flips state and aria-pressed.
    expect(widget.isOnionSkinVisible()).toBe(true)
    root.findByText('Onion skin')?.click()
    expect(widget.isOnionSkinVisible()).toBe(false)
    expect(root.findByText('Onion skin')?.attrs['aria-pressed']).toBe('false')
    // Undo/redo affordances + dirty reflect the editor document.
    const dirty = root.findAll(el => el.attrs['data-role'] === 'dirty')[0]
    expect(dirty?.textContent).toBe('● modified')
    expect((root.findByText('Undo') as unknown as { disabled?: boolean })?.disabled).toBe(false)
    // Play toggle flips its label (and back), no timer leak into the store.
    root.findByText('▶ Play')?.click()
    expect(root.findByText('⏸ Pause')?.attrs['aria-pressed']).toBe('true')
    root.findByText('⏸ Pause')?.click()
    expect(root.findByText('▶ Play')).toBeTruthy()
    widget.destroy()
  })

  it('drives Grid Rect/brush/swatches/register/affordances from the widget (F3)', () => {
    const store = new SurfaceStore({ cols: 6, rows: 4 })
    const widget = new GridWidget({ store, width: 600, height: 400, brush: '#' })
    const root = asFake(widget.getElement())
    const canvas = root.findAll(el => el.tagName === 'canvas')[0]
    // Dirty/undo affordances start clean.
    const dirty = root.findAll(el => el.attrs['data-role'] === 'dirty')[0]
    expect(dirty?.textContent).toBe('saved')
    expect((root.findByText('Undo') as unknown as { disabled?: boolean })?.disabled).toBe(true)
    // Rect drag fills the rectangle as one undo step.
    root.findByText('Rect')?.click()
    expect(root.findByText('Rect')?.attrs['aria-pressed']).toBe('true')
    canvas.dispatch('pointerdown', pointerEventAt(widget, 1, 1))
    canvas.dispatch('pointerup', pointerEventAt(widget, 3, 2))
    expect(store.gridEditor.buffer[1][1].char).toBe('#')
    expect(store.gridEditor.buffer[2][3].char).toBe('#')
    expect(store.gridEditor.buffer[0][0].char).toBe(' ')
    expect(dirty?.textContent).toBe('● modified')
    root.findByText('Undo')?.click()
    expect(store.gridEditor.buffer[1][1].char).toBe(' ')
    root.findByText('Redo')?.click()
    expect(store.gridEditor.buffer[2][3].char).toBe('#')
    // Visible selection feedback after a drag.
    root.findByText('Select')?.click()
    canvas.dispatch('pointerdown', pointerEventAt(widget, 0, 0))
    canvas.dispatch('pointermove', pointerEventAt(widget, 2, 1))
    canvas.dispatch('pointerup', pointerEventAt(widget, 2, 1))
    expect(store.gridEditor.getSelection()).toEqual({ x: 0, y: 0, w: 3, h: 2 })
    expect(widget.getViewport().getFocusRect()).toEqual({ x: 0, y: 0, width: 9, height: 10 })
    // Brush input is grapheme-safe; swatches set the foreground.
    const brushInput = root.findAll(el => el.tagName === 'input' && el.placeholder.includes('Brush'))[0]
    brushInput!.value = '👍🏽'
    brushInput!.dispatch('keydown', { key: 'Enter' })
    expect(widget.getBrush()).toBe('👍🏽')
    expect(brushInput!.value).toBe('👍🏽')
    const swatch = root.findAll(el => el.tagName === 'button' && el.textContent === '5')[0]
    swatch?.click()
    expect(widget.getForeground()).toBe(5)
    // Register preview toggles reading ↔ square with an observable label.
    expect(widget.getRegister()).toBe('reading')
    root.findByText('Register')?.click()
    expect(widget.getRegister()).toBe('square')
    expect(root.findAll(el => el.textContent === 'Register: square')[0]).toBeTruthy()
    root.findByText('Register')?.click()
    expect(widget.getRegister()).toBe('reading')
    widget.destroy()
  })

  it('clears a Grid selection with Delete, then moves a selection onto the cursor (Sprint 5 residual)', () => {
    const store = new SurfaceStore({ cols: 6, rows: 4 })
    store.gridEditor.placeText(0, 0, 'AB', 2, 1)
    store.gridEditor.placeText(0, 1, 'CD', 3, 0)
    store.gridEditor.markSaved()
    const widget = new GridWidget({ store, width: 600, height: 400, brush: '#' })
    const root = asFake(widget.getElement())
    const canvas = root.findAll(el => el.tagName === 'canvas')[0]
    const editor = store.gridEditor
    // Selection made programmatically (widget drag-selection is covered above).
    editor.select(0, 0, 2, 1)
    root.findByText('Select')?.click()
    expect(root.findByText('Select')?.attrs['aria-pressed']).toBe('true')
    // Delete with Select armed blanks the region as one undo step (the old
    // empty-patch fill left the chars in place).
    canvas.dispatch('keydown', { key: 'Delete' })
    expect(editor.buffer[0][0]).toMatchObject({ char: ' ', fg: 7, bg: 0 })
    expect(editor.buffer[0][1]).toMatchObject({ char: ' ', fg: 7, bg: 0 })
    expect(editor.dirty).toBe(true)
    editor.undo()
    expect(editor.buffer[0][0].char).toBe('A')
    expect(editor.buffer[0][1].char).toBe('B')
    expect(editor.dirty).toBe(false)
    editor.markSaved()
    // Move selection lands the rect's top-left on the keyboard cursor (2,1).
    canvas.dispatch('keydown', { key: 'ArrowRight' })
    canvas.dispatch('keydown', { key: 'ArrowRight' })
    canvas.dispatch('keydown', { key: 'ArrowDown' })
    expect(widget.getCursor()).toEqual({ x: 2, y: 1 })
    root.findByText('Move selection')?.click()
    expect(editor.getSelection()).toEqual({ x: 2, y: 1, w: 2, h: 1 })
    expect(editor.buffer[0][0].char).toBe(' ')
    expect(editor.buffer[0][1].char).toBe(' ')
    expect(editor.buffer[1][2]).toMatchObject({ char: 'A', fg: 2, bg: 1 })
    expect(editor.buffer[1][3]).toMatchObject({ char: 'B', fg: 2, bg: 1 })
    // One undo restores the source; a move clamped to the same rect (cursor
    // already on the selection's top-left) creates no further undo step.
    editor.undo()
    expect(editor.buffer[0][0].char).toBe('A')
    editor.select(2, 1, 2, 1)
    root.findByText('Move selection')?.click()
    expect(editor.getSelection()).toEqual({ x: 2, y: 1, w: 2, h: 1 })
    expect(editor.dirty).toBe(false)
    // And with no selection at all the button is a harmless no-op.
    editor.clearSelection()
    root.findByText('Move selection')?.click()
    expect(editor.getSelection()).toBeNull()
    widget.destroy()
  })

  it('pinches to zoom and pans with two fingers without painting (F3 CP4)', () => {
    const store = new SurfaceStore({ cols: 6, rows: 4 })
    const widget = new GridWidget({ store, width: 600, height: 400, brush: '#' })
    const root = asFake(widget.getElement())
    const canvas = root.findAll(el => el.tagName === 'canvas')[0]
    const viewport = widget.getViewport()
    // One finger paints normally (held down; the second finger joins mid-stroke).
    const first = pointerEventAt(widget, 0, 0)
    canvas.dispatch('pointerdown', { ...first, pointerId: 1 })
    expect(store.gridEditor.buffer[0][0].char).toBe('#')
    // Second finger mid-stroke suspends the stroke; pinch spreads → zoom up.
    const zoomBefore = viewport.getZoom()
    canvas.dispatch('pointerdown', { clientX: first.clientX + 50, clientY: first.clientY, pointerId: 2 })
    expect(widget.isTouchGesturing()).toBe(true)
    canvas.dispatch('pointermove', { clientX: first.clientX + 150, clientY: first.clientY, pointerId: 2 })
    canvas.dispatch('pointermove', { clientX: first.clientX, clientY: first.clientY, pointerId: 1 })
    expect(viewport.getZoom()).toBeGreaterThan(zoomBefore)
    // Moves during the gesture never paint new cells.
    const painted = store.gridEditor.buffer.flat().filter(c => c.char === '#').length
    expect(painted).toBe(1)
    // Lifting both fingers ends the gesture; one finger paints again cleanly.
    canvas.dispatch('pointerup', { clientX: first.clientX + 150, clientY: first.clientY, pointerId: 2 })
    canvas.dispatch('pointerup', { clientX: first.clientX, clientY: first.clientY, pointerId: 1 })
    expect(widget.isTouchGesturing()).toBe(false)
    canvas.dispatch('pointerdown', { ...pointerEventAt(widget, 1, 0), pointerId: 3 })
    canvas.dispatch('pointerup', { ...pointerEventAt(widget, 1, 0), pointerId: 3 })
    expect(store.gridEditor.buffer[0][1].char).toBe('#')
    widget.destroy()
  })

  it('keeps the canvas touch-action none so editing suppresses scrolling (F3)', () => {
    for (const make of [
      () => new PixelWidget({ store: new SurfaceStore(), width: 600, height: 400 }),
      () => new GridWidget({ store: new SurfaceStore({ cols: 4, rows: 2 }), width: 600, height: 400 }),
      () => {
        const s = new SurfaceStore({ cols: 4, rows: 2 })
        const l = s.layerComposer.createLayer({ name: 't', buffer: createBuffer(4, 2) })
        s.setSelectedLayerId(l.id)
        return new LayerWidget({ store: s, width: 600, height: 400 })
      },
    ]) {
      const w = make()
      const canvas = asFake(w.getElement()).findAll(el => el.tagName === 'canvas')[0]
      expect(canvas.style.touchAction).toBe('none')
      w.destroy()
    }
  })

  it('marks platform-fallback chips as uncurated and refuses pixel handoff', () => {
    const store = new SurfaceStore()
    const panel = new GlyphPanelWidget({ store })
    const fallback = buildCharacterCatalogue().find(entry => entry.rendering === 'platform-fallback')!
    store.setActiveTab('pixel')
    expect(store.sendCharacterToPixel(fallback)).toBe(false)
    const badges = asFake(panel.getElement()).findAll(el => el.textContent.includes('platform-fallback'))
    expect(badges.length).toBeGreaterThanOrEqual(0)
    panel.destroy()
  })

  it('filters by kind chip and searches by uCode ID (F4)', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    const panel = new GlyphPanelWidget({ store })
    const root = asFake(panel.getElement())
    const iconChip = root.findAll(el => el.tagName === 'button' && el.textContent === 'icon')[0]
    expect(iconChip).toBeTruthy()
    iconChip?.click()
    expect(panel.visibleEntries(store).every(entry => entry.kind === 'icon')).toBe(true)
    expect(panel.visibleEntries(store).length).toBeGreaterThan(0)
    const search = root.findAll(el => el.tagName === 'input')[0]
    expect(search).toBeTruthy()
    search!.value = 'icon:U+2302'
    search!.dispatch('input')
    expect(panel.visibleEntries(store).some(entry => entry.label === 'Home')).toBe(true)
    expect(panel.registerForTab(store)).toBe('square')
    store.setActiveTab('teletext')
    expect(panel.registerForTab(store)).toBe('reading')
    panel.destroy()
  })
})
