import { describe, expect, it } from 'vitest'
import { buildCharacterCatalogue } from '../src/characters/catalogue'
import { SurfaceStore, TABS } from '../src/surface/surface-store'

describe('SurfaceStore', () => {
  it('manages the active tab', () => {
    const s = new SurfaceStore()
    expect(s.getActiveTab()).toBe('terminal')
    s.setActiveTab('grid')
    expect(s.getActiveTab()).toBe('grid')
  })

  it('navigates to teletext with a pending page', () => {
    const s = new SurfaceStore()
    s.navigateToTeletext(400)
    expect(s.getActiveTab()).toBe('teletext')
    expect(s.consumeTeletextPage()).toBe(400)
    expect(s.consumeTeletextPage()).toBeNull()
  })

  it('notifies subscribers on tab change', () => {
    const s = new SurfaceStore()
    let count = 0
    const unsub = s.subscribe(() => count++)
    s.setActiveTab('layer')
    expect(count).toBe(1)
    unsub()
    s.setActiveTab('pixel')
    expect(count).toBe(1)
  })

  it('holds editors sized to the store', () => {
    const s = new SurfaceStore({ cols: 40, rows: 25 })
    expect(s.gridEditor.cols).toBe(40)
    expect(s.gridEditor.rows).toBe(25)
    expect(s.pixelEditor.size).toBe(24)
    expect(s.layerComposer.list()).toEqual([])
  })

  it('exposes the five tab ids', () => {
    expect(TABS).toEqual(['terminal', 'teletext', 'pixel', 'grid', 'layer'])
  })

  it('emits on grid, pixel and layer edits so hosts can re-render', () => {
    const s = new SurfaceStore({ cols: 4, rows: 2 })
    let count = 0
    const unsub = s.subscribe(() => count++)
    s.gridEditor.placeCharacter(0, 0, 'A')
    expect(count).toBeGreaterThan(0)
    const afterGrid = count
    s.pixelEditor.paint(0, 0, 3)
    expect(count).toBeGreaterThan(afterGrid)
    const afterPixel = count
    const layer = s.layerComposer.createLayer({ name: 'terrain' })
    expect(count).toBeGreaterThan(afterPixel)
    s.setSelectedLayerId(layer.id)
    expect(s.getSelectedLayerId()).toBe(layer.id)
    unsub()
  })

  it('tracks unified dirty state and undo-to-save-point restores clean', () => {
    const s = new SurfaceStore({ cols: 4, rows: 2 })
    expect(s.dirty).toBe(false)
    s.gridEditor.placeCharacter(0, 0, 'A')
    expect(s.dirty).toBe(true)
    s.markAllSaved()
    expect(s.dirty).toBe(false)
    s.gridEditor.placeCharacter(1, 0, 'B')
    expect(s.dirty).toBe(true)
    s.gridEditor.undo()
    expect(s.dirty).toBe(false)
  })

  it('syncs pixel edits into the active animation frame without a feedback loop', () => {
    const s = new SurfaceStore()
    s.pixelEditor.paint(3, 4, 6)
    expect(s.pixelAnimation.current().pixels[4 * 24 + 3]).toBe(6)
    const frame = s.pixelAnimation.add()
    expect(frame.pixels.every(p => p === 0)).toBe(true)
    s.pixelEditor.paint(0, 0, 2)
    expect(s.pixelAnimation.current().pixels[0]).toBe(2)
    s.setActivePixelFrame(0)
    expect(s.pixelEditor.buffer[4 * 24 + 3]).toBe(6)
    expect(s.pixelEditor.buffer[0]).toBe(0)
  })

  it('sends deterministic catalogue bitmaps to Pixel, refuses platform fallbacks, stamps Grid grapheme-safely', () => {
    const catalogue = buildCharacterCatalogue()
    const sprite = catalogue.find(entry => entry.kind === 'sprite')!
    const s = new SurfaceStore()
    expect(s.sendCharacterToPixel(sprite)).toBe(true)
    expect(s.pixelAnimation.current().pixels.some(p => p !== 0)).toBe(true)

    const emoji = catalogue.find(entry => entry.kind === 'emoji' && entry.preview === '🟥')!
    expect(s.sendCharacterToPixel(emoji)).toBe(true)

    const fallback = catalogue.find(entry => entry.rendering === 'platform-fallback')!
    expect(fallback.preview).toBeTruthy()
    expect(s.sendCharacterToPixel(fallback)).toBe(false)

    const zwj = catalogue.find(entry => entry.preview === '👩‍💻')!
    expect(s.stampCharacterToGrid(zwj, 0, 0)).toBe(true)
    expect(s.gridEditor.buffer[0][0].char).toBe('👩‍💻')

    const layerId = s.createLayerFromCharacter(zwj, 'dev')
    expect(layerId).toBeTruthy()
    expect(s.layerComposer.getLayer(layerId!)?.buffer[0][0].char).toBe('👩‍💻')
    expect(s.getSelectedLayerId()).toBe(layerId)
  })

  it('resizes grid and every layer buffer together, preserving overlap', () => {
    const s = new SurfaceStore({ cols: 4, rows: 2, seedBaselineLayers: true })
    s.gridEditor.placeCharacter(0, 0, 'A')
    s.gridEditor.placeCharacter(3, 1, 'B')
    const terrain = s.layerComposer.list().find(l => l.name === 'terrain')!
    s.layerComposer.setLayerCell(terrain.id, 2, 1, { char: 'T' })
    s.resize(2, 1)
    expect(s.cols).toBe(2)
    expect(s.rows).toBe(1)
    expect(s.gridEditor.cols).toBe(2)
    expect(s.gridEditor.rows).toBe(1)
    expect(s.gridEditor.buffer[0][0].char).toBe('A')
    for (const layer of s.layerComposer.list()) {
      expect(layer.buffer.length).toBe(1)
      expect(layer.buffer[0].length).toBe(2)
    }
    // Untouched layers survive at the new size; save/reload still works.
    const restored = new SurfaceStore()
    restored.loadProject(JSON.parse(JSON.stringify(s.serializeProject())))
    expect(restored.cols).toBe(2)
    expect(restored.gridEditor.buffer[0][0].char).toBe('A')
    s.resize(6, 3)
    expect(s.gridEditor.cols).toBe(6)
    expect(s.gridEditor.buffer[0][0].char).toBe('A')
    expect(s.layerComposer.getLayer(terrain.id)?.buffer.length).toBe(3)
    expect(() => s.resize(0, 1)).toThrow('positive integers')
  })

  it('falls back to the first layer when the selected layer is deleted', () => {
    const s = new SurfaceStore()
    const a = s.layerComposer.createLayer({ name: 'a' })
    const b = s.layerComposer.createLayer({ name: 'b' })
    s.setSelectedLayerId(b.id)
    s.layerComposer.deleteLayer(b.id)
    expect(s.getSelectedLayerId()).toBe(a.id)
  })
})

describe('SurfaceStore F4 handoff (appended)', () => {
  it('centres deterministic glyphs on Pixel and stamps sprite bitmaps into Grid losslessly', () => {
    const catalogue = buildCharacterCatalogue()
    const s = new SurfaceStore({ cols: 12, rows: 12 })
    const a = catalogue.find(entry => entry.preview === 'A' && entry.kind === 'glyph')!
    expect(s.sendCharacterToPixel(a)).toBe(true)
    const buf = s.pixelEditor.buffer
    const ink = [...buf].map((v, i) => (v !== 0 ? i : -1)).filter(i => i >= 0)
    expect(ink.length).toBeGreaterThan(0)
    const xs = ink.map(i => i % 24), ys = ink.map(i => Math.floor(i / 24))
    expect(Math.min(...xs)).toBeGreaterThan(0)
    expect(Math.min(...ys)).toBeGreaterThan(0)
    const sprite = catalogue.find(entry => entry.kind === 'sprite')!
    const g = new SurfaceStore({ cols: 12, rows: 12 })
    expect(g.stampCharacterToGrid(sprite, 0, 0)).toBe(true)
    const filled = g.gridEditor.buffer.flat().filter(c => c.fg !== 0).length
    expect(filled).toBeGreaterThan(1)
    const bob = catalogue.find(entry => entry.kind === 'bob')!
    const layerId = g.createLayerFromCharacter(bob, 'bob-layer')
    expect(layerId).toBeTruthy()
    expect(g.pixelAnimation.length).toBeGreaterThanOrEqual(2)
    const frames = g.pixelAnimation.list()
    expect(frames[0].pixels.some(p => p !== 0)).toBe(true)
  })
})
