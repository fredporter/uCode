import { describe, expect, it } from 'vitest'
import { createBuffer, createBufferCell } from '../src/buffer/cell'
import { buildCharacterCatalogue } from '../src/characters/catalogue'
import { BASELINE_LAYER_NAMES, LayerComposer, serializeLayerProject } from '../src/layers/LayerComposer'
import { pixelBufferToGridBuffer } from '../src/pixel/to-grid'
import { PixelAnimation } from '../src/pixel/pixel-animation'
import { createPixelBuffer } from '../src/pixel/pixel-buffer'
import { deserializeProject, serializeProject, MAX_PROJECT_CELLS } from '../src/surface/project'
import { SurfaceStore } from '../src/surface/surface-store'

function buildStoreWithAllLossyFields() {
  const store = new SurfaceStore({ cols: 3, rows: 2 })
  store.gridEditor.mutate((draft) => {
    draft[0][0] = createBufferCell('#', 2, 1, true, true, true, 'top', 30)
    draft[1][2] = createBufferCell('👩‍💻', 6, 0)
  })
  store.pixelEditor.paint(0, 0, 5)
  store.pixelAnimation.add()
  store.pixelEditor.paint(1, 1, 9)
  store.pixelAnimation.select(0)
  const layer = store.layerComposer.createLayer({ name: 'terrain', buffer: createBuffer(3, 2) })
  store.layerComposer.setLayerBuffer(layer.id, (() => {
    const buffer = createBuffer(3, 2)
    buffer[0][1] = createBufferCell('X', 3, 4, true, false, false, 'bottom', 12)
    return buffer
  })())
  store.setSelectedLayerId(layer.id)
  store.setActiveTab('layer')
  return store
}

describe('project document (ucode-project-v1)', () => {
  it('round-trips grid, pixel animation and layers losslessly', () => {
    const store = buildStoreWithAllLossyFields()
    const document = store.serializeProject()
    expect(document.format).toBe('ucode-project-v1')
    expect(JSON.parse(JSON.stringify(document))).toEqual(document)

    const restored = deserializeProject(JSON.parse(JSON.stringify(document)))
    expect(restored.cols).toBe(3)
    expect(restored.rows).toBe(2)
    expect(restored.activeTab).toBe('layer')

    const cell = restored.restored.gridBuffer[0][0]
    expect(cell).toMatchObject({ char: '#', fg: 2, bg: 1, bold: true, blink: true, mosaic: true, dh: 'top', width: 30 })
    expect(restored.restored.gridBuffer[1][2].char).toBe('👩‍💻')

    const layerCell = restored.restored.composer.list()[0].buffer[0][1]
    expect(layerCell).toMatchObject({ char: 'X', fg: 3, bg: 4, bold: true, dh: 'bottom', width: 12 })
    expect(restored.restored.selectedLayerId).toBe(restored.restored.composer.list()[0].id)

    expect(restored.restored.animation.length).toBe(2)
    expect(restored.restored.animation.list()[0].pixels[0]).toBe(5)
    expect(restored.restored.animation.list()[1].pixels[24 + 1]).toBe(9)
  })

  it('loads into a SurfaceStore as clean state with working animation sync', () => {
    const source = buildStoreWithAllLossyFields()
    const document = JSON.parse(JSON.stringify(source.serializeProject()))
    const target = new SurfaceStore()
    target.loadProject(document)
    expect(target.cols).toBe(3)
    expect(target.rows).toBe(2)
    expect(target.getActiveTab()).toBe('layer')
    expect(target.dirty).toBe(false)
    expect(target.pixelAnimation.length).toBe(2)
    expect(target.layerComposer.list()[0].buffer[0][1].char).toBe('X')

    target.setActivePixelFrame(1)
    expect(target.pixelEditor.buffer[25]).toBe(9)
    target.pixelEditor.paint(2, 2, 4)
    expect(target.pixelAnimation.serialize().frames[1].pixels[2 * 24 + 2]).toBe(4)
  })

  it('rejects bad format, version, dims, truncated cells and size mismatches', () => {
    const good = buildStoreWithAllLossyFields().serializeProject() as unknown as Record<string, unknown>
    expect(() => deserializeProject({ ...good, format: 'nope' })).toThrow('Unsupported project format')
    expect(() => deserializeProject({ ...good, version: 2 })).toThrow('Unsupported project version')
    expect(() => deserializeProject({ ...good, cols: 0 })).toThrow('Invalid project dimensions')
    expect(() => deserializeProject({ ...good, cols: MAX_PROJECT_CELLS + 1, rows: 1 })).toThrow('cell limit')
    const truncated = JSON.parse(JSON.stringify(good))
    truncated.grid = truncated.grid.slice(0, 1)
    expect(() => deserializeProject(truncated)).toThrow('Invalid project grid')
    const mismatched = JSON.parse(JSON.stringify(good))
    mismatched.layers.cols = 99
    expect(() => deserializeProject(mismatched)).toThrow('dimensions do not match')
    expect(() => deserializeProject({ ...good, pixel: { width: 0, height: 24, animation: good.pixel } })).toThrow('pixel dimensions')
  })

  it('round-trips all six baseline buffers byte-identically (twice)', () => {
    const store = new SurfaceStore({ cols: 40, rows: 25, seedBaselineLayers: true })
    expect(store.layerComposer.list().map(l => l.name)).toEqual([...BASELINE_LAYER_NAMES])
    expect(store.layerComposer.list()).toHaveLength(6)
    // Distinct lossy cells, one per buffer kind, across the six buffers.
    const byName = (name: string) => store.layerComposer.list().find(l => l.name === name)!
    const patches: Array<[string, number, number, ReturnType<typeof createBufferCell>]> = [
      ['terrain', 0, 0, createBufferCell('#', 2, 1, true, true, true, 'top', 30)],
      ['details', 39, 24, createBufferCell('X', 3, 4, false, false, false, 'bottom', 12)],
      ['foreground', 5, 5, createBufferCell('👩‍💻', 6, 0)],
      ['lighting', 10, 10, createBufferCell('░', 7, 2, false, true)],
      ['collision', 20, 3, createBufferCell('@', 1, 0)],
      ['entities', 39, 0, createBufferCell('🐙', 5, 6, true)],
    ]
    for (const [name, x, y, cell] of patches) {
      store.layerComposer.setLayerCell(byName(name).id, x, y, { ...cell })
    }
    const first = JSON.stringify(store.serializeProject())
    const restored = new SurfaceStore()
    restored.loadProject(JSON.parse(first))
    expect(restored.dirty).toBe(false)
    expect(restored.layerComposer.list().map(l => l.name)).toEqual([...BASELINE_LAYER_NAMES])
    const terrain = restored.layerComposer.list().find(l => l.name === 'terrain')!
    expect(terrain.buffer[0][0]).toMatchObject({ char: '#', fg: 2, bg: 1, bold: true, blink: true, mosaic: true, dh: 'top', width: 30 })
    const entities = restored.layerComposer.list().find(l => l.name === 'entities')!
    expect(entities.buffer[0][39].char).toBe('🐙')
    const second = JSON.stringify(restored.serializeProject())
    expect(second).toBe(first)
    // A second full cycle stays byte-identical.
    const restored2 = new SurfaceStore()
    restored2.loadProject(JSON.parse(second))
    expect(JSON.stringify(restored2.serializeProject())).toBe(first)
  })

  it('adopts the document pixel dimensions on load', () => {
    const source = new SurfaceStore({ cols: 4, rows: 2, pixelWidth: 4, pixelHeight: 2, seedBaselineLayers: true })
    source.pixelEditor.paint(3, 1, 6)
    const document = JSON.parse(JSON.stringify(source.serializeProject()))
    const target = new SurfaceStore()
    expect(target.pixelEditor.width).toBe(24)
    target.loadProject(document)
    expect(target.pixelEditor.width).toBe(4)
    expect(target.pixelEditor.height).toBe(2)
    expect(target.pixelEditor.buffer[1 * 4 + 3]).toBe(6)
    // Paint after load lands with the document's stride, not the old default.
    target.pixelEditor.paint(0, 1, 2)
    expect(target.pixelEditor.buffer[1 * 4 + 0]).toBe(2)
  })

  it('carries one fixture catalogue → Pixel → Grid → Layer → save → reload → keyboard', () => {
    const store = new SurfaceStore({ cols: 40, rows: 25, seedBaselineLayers: true })
    const sprite = buildCharacterCatalogue().find(entry => entry.kind === 'sprite')!
    // 1. Catalogue sprite into Pixel (deterministic bitmap lands verbatim).
    expect(store.sendCharacterToPixel(sprite)).toBe(true)
    const hasInk = store.pixelAnimation.current().pixels.some(pixel => pixel !== 0)
    expect(hasInk).toBe(true)
    // 2. Pixel → Grid stamp.
    store.gridEditor.stamp(pixelBufferToGridBuffer(store.pixelEditor.buffer, store.pixelEditor.width, store.pixelEditor.height), 0, 0)
    const gridInk = store.gridEditor.buffer.flat().some(cell => cell.fg !== 0 || cell.bg !== 0)
    expect(gridInk).toBe(true)
    // 3. Grid region copied into the entities layer (same coords).
    const entities = store.layerComposer.list().find(l => l.name === 'entities')!
    const gridRegion = store.gridEditor.buffer.slice(0, 3).map(row => row.slice(0, 6))
    store.layerComposer.setLayerBuffer(entities.id, (() => {
      const buffer = createBuffer(40, 25)
      for (let y = 0; y < 3; y++) for (let x = 0; x < 6; x++) buffer[y][x] = { ...gridRegion[y][x] }
      return buffer
    })())
    expect(store.copyLayerRegionToLayer(entities.id, entities.id, 0, 0, 6, 3)).toBe(true)
    // 4. Save + reload: byte-identical re-save.
    const savedOnce = JSON.stringify(store.serializeProject())
    const reloaded = new SurfaceStore()
    reloaded.loadProject(JSON.parse(savedOnce))
    const savedTwice = JSON.stringify(reloaded.serializeProject())
    expect(savedTwice).toBe(savedOnce)
    // 5. Keyboard-path edit after reload (programmatic editor calls mirroring
    // the widget keydown handlers asserted in editor-widgets.test.ts).
    reloaded.gridEditor.placeCharacter(12, 12, 'K')
    reloaded.pixelEditor.paint(3, 3, 4)
    const entitiesBack = reloaded.layerComposer.list().find(l => l.name === 'entities')!
    reloaded.layerComposer.setLayerCell(entitiesBack.id, 20, 20, { char: 'E' })
    expect(reloaded.gridEditor.buffer[12][12].char).toBe('K')
    expect(reloaded.pixelEditor.buffer[3 * 24 + 3]).toBe(4)
    expect(reloaded.layerComposer.getLayer(entitiesBack.id)?.buffer[20][20].char).toBe('E')
    // 6. Re-save and reload again cleanly (entity cell survived both cycles).
    const savedThrice = JSON.stringify(reloaded.serializeProject())
    const again = new SurfaceStore()
    again.loadProject(JSON.parse(savedThrice))
    expect(again.layerComposer.list().find(l => l.name === 'entities')?.buffer[20][20].char).toBe('E')
    expect(again.gridEditor.buffer[12][12].char).toBe('K')
  })

  it('serializeProject helper encodes the shared state shape', () => {
    const composer = new LayerComposer()
    composer.createLayer({ name: 'only', buffer: createBuffer(2, 1) })
    const animation = new PixelAnimation(createPixelBuffer(0, 24, 24), 24, 24)
    const document = serializeProject({
      cols: 2,
      rows: 1,
      activeTab: 'grid',
      gridBuffer: createBuffer(2, 1),
      pixelEditor: { buffer: createPixelBuffer(0, 24, 24), width: 24, height: 24 },
      animation,
      layerComposer: composer,
    })
    expect(document.layers.format).toBe('ucode-layer-project-v2')
    expect(serializeLayerProject(composer).format).toBe('ucode-layer-project-v2')
  })

  it('round-trips a fresh store with an empty layer stack (Sprint 7 CP2)', () => {
    const store = new SurfaceStore({ cols: 4, rows: 2 })
    store.gridEditor.placeCharacter(0, 0, 'E')
    store.setActiveTab('grid')
    const saved = JSON.stringify(store.serializeProject())
    expect(JSON.parse(saved).layers.cols).toBe(4)
    expect(JSON.parse(saved).layers.rows).toBe(2)
    const restored = new SurfaceStore()
    restored.loadProject(JSON.parse(saved))
    expect(restored.getActiveTab()).toBe('grid')
    expect(restored.gridEditor.buffer[0][0].char).toBe('E')
    expect(restored.layerComposer.list()).toEqual([])
    expect(JSON.stringify(restored.serializeProject())).toBe(saved)
  })
})
