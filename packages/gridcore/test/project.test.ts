import { describe, expect, it } from 'vitest'
import { createBuffer, createBufferCell } from '../src/buffer/cell'
import { LayerComposer, serializeLayerProject } from '../src/layers/LayerComposer'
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
})
