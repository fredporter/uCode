import { describe, expect, it } from 'vitest'
import { createBuffer, createBufferCell, type GridBuffer } from '../src/buffer/cell'
import { LayerComposer, createBaselineLayers, deserializeLayerProject, MAX_LAYER_PROJECT_CELLS, serializeLayerProject } from '../src/layers/LayerComposer'

function withChar(buf: GridBuffer, x: number, y: number, char: string): GridBuffer {
  buf[y][x] = createBufferCell(char)
  return buf
}

describe('createBaselineLayers', () => {
  it('creates 6 named layers', () => {
    const layers = createBaselineLayers(40, 25)
    expect(layers.length).toBe(6)
    expect(layers.map(l => l.name)).toEqual(['terrain', 'details', 'foreground', 'lighting', 'collision', 'entities'])
    expect(layers[0].zIndex).toBe(0)
    expect(layers[5].zIndex).toBe(5)
    expect(layers[0].buffer.length).toBe(25)
  })
})

describe('LayerComposer', () => {
  it('composes visible layers bottom-up', () => {
    const c = new LayerComposer()
    const base = c.createLayer({ name: 'base', zIndex: 0, buffer: createBuffer(4, 2) })
    const top = c.createLayer({ name: 'top', zIndex: 1, buffer: createBuffer(4, 2) })

    c.setLayerBuffer(base.id, withChar(createBuffer(4, 2), 0, 0, 'A'))
    c.setLayerBuffer(top.id, withChar(createBuffer(4, 2), 1, 0, 'B'))

    const composed = c.compose()
    expect(composed[0][0].char).toBe('A')
    expect(composed[0][1].char).toBe('B')
  })

  it('hides a layer from composition', () => {
    const c = new LayerComposer()
    const base = c.createLayer({ name: 'base', zIndex: 0, buffer: createBuffer(4, 2) })
    const top = c.createLayer({ name: 'top', zIndex: 1, buffer: createBuffer(4, 2) })
    c.setLayerBuffer(base.id, withChar(createBuffer(4, 2), 0, 0, 'A'))
    c.setLayerBuffer(top.id, withChar(createBuffer(4, 2), 0, 0, 'B'))

    c.setLayerVisibility(top.id, false)
    const composed = c.compose()
    expect(composed[0][0].char).toBe('A')
  })

  it('reorders layers', () => {
    const c = new LayerComposer()
    const a = c.createLayer({ name: 'a', zIndex: 0 })
    const b = c.createLayer({ name: 'b', zIndex: 1 })
    c.reorderLayer(b.id, 0)
    expect(c.list()[0].id).toBe(b.id)
    expect(c.list()[0].zIndex).toBe(0)
  })

  it('merges layers with buffers', () => {
    const c = new LayerComposer()
    const a = c.createLayer({ name: 'a', zIndex: 0, buffer: withChar(createBuffer(4, 2), 0, 0, 'A') })
    const b = c.createLayer({ name: 'b', zIndex: 1, buffer: withChar(createBuffer(4, 2), 1, 0, 'B') })
    const merged = c.mergeLayers(a.id, b.id)
    expect(merged).toBeTruthy()
    expect(merged!.buffer[0][0].char).toBe('A')
    expect(merged!.buffer[0][1].char).toBe('B')
    expect(c.list().length).toBe(1)
  })

  it('duplicates independent layer data and updates blend mode', () => {
    const c = new LayerComposer()
    const source = c.createLayer({ name: 'art', buffer: withChar(createBuffer(2, 1), 0, 0, 'A') })
    const copy = c.duplicateLayer(source.id)
    expect(copy?.name).toBe('art copy')
    c.setLayerBlendMode(copy!.id, 'screen')
    const listed = c.list()
    expect(listed.find(layer => layer.id === copy!.id)?.blendMode).toBe('screen')
    listed[0].buffer[0][0].char = 'X'
    expect(c.getLayer(source.id)?.buffer[0][0].char).toBe('A')
  })

  it('applies palette blend modes and deterministic opacity dithering', () => {
    const c = new LayerComposer()
    const base = c.createLayer({ name: 'base', buffer: withChar(createBuffer(2, 2), 0, 0, 'A') })
    const baseBuffer = createBuffer(2, 2)
    for (const row of baseBuffer) for (const cell of row) Object.assign(cell, { char: 'A', fg: 2 })
    c.setLayerBuffer(base.id, baseBuffer)
    const topBuffer = createBuffer(2, 2)
    for (const row of topBuffer) for (const cell of row) Object.assign(cell, { char: 'B', fg: 6 })
    const top = c.createLayer({ name: 'top', buffer: topBuffer, blendMode: 'multiply', opacity: 0.5 })
    const composed = c.compose()
    expect(composed.flat().filter(cell => cell.char === 'B')).toHaveLength(2)
    expect(composed.flat().filter(cell => cell.char === 'B').every(cell => cell.fg === 2)).toBe(true)
    c.setLayerOpacity(top.id, 1)
    c.setLayerBlendMode(top.id, 'screen')
    expect(c.compose()[0][0].fg).toBe(6)
  })

  it('round-trips every layer buffer and composition setting without flattening', () => {
    const source = new LayerComposer()
    const terrain = source.createLayer({ name: 'terrain', buffer: withChar(createBuffer(3, 2), 0, 0, '#') })
    const entities = source.createLayer({
      name: 'entities', buffer: withChar(createBuffer(3, 2), 2, 1, '@'),
      visible: false, opacity: 0.5, blendMode: 'screen', locked: true,
    })
    const document = serializeLayerProject(source, entities.id)
    const restored = deserializeLayerProject(JSON.parse(JSON.stringify(document)))
    const layers = restored.composer.list()
    expect(layers).toHaveLength(2)
    expect(layers[0].buffer[0][0].char).toBe('#')
    expect(layers[1]).toMatchObject({ name: 'entities', visible: false, opacity: 0.5, blendMode: 'screen', locked: true })
    expect(layers[1].buffer[1][2].char).toBe('@')
    expect(restored.selectedLayerId).toBe(layers[1].id)
    // Deterministic counter ids: distinct within a composer, reproducible across composers.
    expect(terrain.id).toBe('layer-1')
    expect(entities.id).toBe('layer-2')
    expect(layers[0].id).toBe('layer-1')
    expect(layers[1].id).toBe('layer-2')
  })

  it('round-trips cells with bold/blink/dh/dw/width/concealed losslessly in v2', () => {
    const source = new LayerComposer()
    const buffer = createBuffer(3, 1)
    buffer[0][0] = createBufferCell('#', 2, 1, true, true, true, 'top', 30, 'left', true)
    buffer[0][1] = createBufferCell('X', 3, 4, false, false, false, 'bottom', 12, 'right')
    buffer[0][2] = createBufferCell('Y', 5, 0, false, false, false, undefined, undefined, undefined, true)
    source.createLayer({ name: 'lossless', buffer })
    const document = serializeLayerProject(source)
    expect(document.format).toBe('ucode-layer-project-v2')
    const restored = deserializeLayerProject(JSON.parse(JSON.stringify(document)))
    const cells = restored.composer.list()[0].buffer[0]
    expect(cells[0]).toMatchObject({ char: '#', fg: 2, bg: 1, bold: true, blink: true, mosaic: true, dh: 'top', dw: 'left', width: 30, concealed: true })
    expect(cells[1]).toMatchObject({ char: 'X', fg: 3, bg: 4, dh: 'bottom', dw: 'right', width: 12 })
    expect(cells[2].concealed).toBe(true)
    expect(cells[2].dw).toBeUndefined()
    expect(restored.composer.dirty).toBe(false)
  })

  it('refuses malformed dw/concealed in layer projects', () => {
    const base = {
      format: 'ucode-layer-project-v2', version: 2, cols: 1, rows: 1,
      layers: [{ name: 'old', visible: true, opacity: 1, blendMode: 'normal', locked: false, cells: [[{ c: 'A', f: 7, b: 0, dw: 'wide' }]] }],
    }
    expect(() => deserializeLayerProject(base)).toThrow('Invalid layer cell 0,0')
    const badConcealed = JSON.parse(JSON.stringify(base))
    badConcealed.layers[0].cells[0][0] = { c: 'A', f: 7, b: 0, concealed: 'yes' }
    expect(() => deserializeLayerProject(badConcealed)).toThrow('Invalid layer cell 0,0')
  })

  it('still reads legacy v1 documents', () => {
    const restored = deserializeLayerProject({
      format: 'ucode-layer-project-v1', version: 1, cols: 1, rows: 1,
      layers: [{ name: 'old', visible: true, opacity: 1, blendMode: 'normal', locked: false, cells: [[{ c: 'A', f: 7, b: 0, mosaic: true }]] }],
    })
    expect(restored.composer.list()[0].buffer[0][0]).toMatchObject({ char: 'A', mosaic: true })
  })

  it('rejects content mutations on locked layers but allows visibility toggles', () => {
    const c = new LayerComposer()
    const layer = c.createLayer({ name: 'locked', buffer: withChar(createBuffer(2, 1), 0, 0, 'A') })
    c.lockLayer(layer.id)
    c.setLayerBuffer(layer.id, withChar(createBuffer(2, 1), 0, 0, 'B'))
    expect(c.getLayer(layer.id)?.buffer[0][0].char).toBe('A')
    c.setLayerOpacity(layer.id, 0.5)
    expect(c.getLayer(layer.id)?.opacity).toBe(1)
    c.setLayerBlendMode(layer.id, 'screen')
    expect(c.getLayer(layer.id)?.blendMode).toBe('normal')
    c.deleteLayer(layer.id)
    expect(c.list()).toHaveLength(1)
    c.setLayerVisibility(layer.id, false)
    expect(c.getLayer(layer.id)?.visible).toBe(false)
    c.unlockLayer(layer.id)
    c.setLayerBuffer(layer.id, withChar(createBuffer(2, 1), 0, 0, 'B'))
    expect(c.getLayer(layer.id)?.buffer[0][0].char).toBe('B')
  })

  it('rejects malformed layered projects', () => {
    expect(() => deserializeLayerProject({ format: 'ucode-layer-project-v1', version: 1, cols: 2, rows: 2, layers: 'nope' })).toThrow()
    expect(() => deserializeLayerProject({ format: 'ucode-layer-project-v1', version: 1, cols: 0, rows: 2, layers: [] })).toThrow()
  })

  it('accepts an empty layer stack and remembers its document dims (Sprint 7 CP2)', () => {
    const restored = deserializeLayerProject({ format: 'ucode-layer-project-v1', version: 1, cols: 2, rows: 2, layers: [] })
    expect(restored.composer.list()).toEqual([])
    expect(restored.selectedLayerId).toBeNull()
    expect(restored.composer.cols).toBe(2)
    expect(restored.composer.rows).toBe(2)
  })

  it('rejects unsupported document versions', () => {
    expect(() => deserializeLayerProject({
      format: 'ucode-layer-project-v1', version: 2, cols: 1, rows: 1, layers: [],
    })).toThrow('Unsupported layer project version')
  })

  it('rejects partial layer rows before restoring buffers', () => {
    expect(() => deserializeLayerProject({
      format: 'ucode-layer-project-v1', version: 1, cols: 2, rows: 1,
      layers: [{ name: 'partial', visible: true, opacity: 1, blendMode: 'normal', locked: false, cells: [[{ c: 'A', f: 7, b: 0 }]] }],
    })).toThrow('Invalid layer row 0')
  })

  it('rejects oversized dimensions without requiring a cell matrix', () => {
    expect(() => deserializeLayerProject({
      format: 'ucode-layer-project-v1', version: 1, cols: MAX_LAYER_PROJECT_CELLS + 1, rows: 1,
      layers: [{}],
    })).toThrow(`Layer project exceeds ${MAX_LAYER_PROJECT_CELLS} cell limit`)
  })

  it('undoes and redoes layer paint as one document transaction', () => {
    const c = new LayerComposer()
    const layer = c.createLayer({ name: 'terrain', buffer: withChar(createBuffer(3, 2), 0, 0, 'A') })
    c.markSaved()
    c.setLayerCell(layer.id, 1, 0, { char: 'B' })
    expect(c.getLayer(layer.id)?.buffer[0][1].char).toBe('B')
    expect(c.dirty).toBe(true)
    c.undo()
    expect(c.getLayer(layer.id)?.buffer[0][1].char).toBe(' ')
    expect(c.getLayer(layer.id)?.buffer[0][0].char).toBe('A')
    expect(c.dirty).toBe(false)
    expect(c.canRedo).toBe(true)
    c.redo()
    expect(c.getLayer(layer.id)?.buffer[0][1].char).toBe('B')
    expect(c.dirty).toBe(true)
  })

  it('undoes create/delete/duplicate/merge/reorder restoring ids and settings', () => {
    const c = new LayerComposer()
    const a = c.createLayer({ name: 'a', buffer: withChar(createBuffer(4, 2), 0, 0, 'A') })
    c.setLayerOpacity(a.id, 0.5)
    const b = c.createLayer({ name: 'b', buffer: withChar(createBuffer(4, 2), 1, 0, 'B') })
    const copy = c.duplicateLayer(a.id)!
    expect(c.list()).toHaveLength(3)
    c.undo()
    expect(c.list().map(l => l.id)).toEqual([a.id, b.id])
    c.redo()
    expect(c.list().map(l => l.id)).toContain(copy.id)
    c.undo()
    const merged = c.mergeLayers(a.id, b.id)!
    expect(c.list()).toHaveLength(1)
    expect(c.getLayer(merged.id)?.buffer[0][0].char).toBe('A')
    c.undo()
    expect(c.list().map(l => l.id).sort()).toEqual([a.id, b.id].sort())
    expect(c.getLayer(a.id)?.opacity).toBe(0.5)
    expect(c.getLayer(b.id)?.buffer[0][1].char).toBe('B')
    c.deleteLayer(b.id)
    expect(c.list().map(l => l.id)).toEqual([a.id])
    c.undo()
    expect(c.list().map(l => l.id)).toContain(b.id)
    c.reorderLayer(b.id, 0)
    expect(c.list()[0].id).toBe(b.id)
    c.undo()
    expect(c.list()[0].id).toBe(a.id)
  })

  it('coalesces a stroke drag into one undo step', () => {
    const c = new LayerComposer()
    const layer = c.createLayer({ name: 'terrain', buffer: createBuffer(4, 2) })
    c.markSaved()
    c.beginStroke()
    c.setLayerCell(layer.id, 0, 0, { char: 'X' })
    c.setLayerCell(layer.id, 1, 0, { char: 'Y' })
    c.setLayerCell(layer.id, 2, 0, { char: 'Z' })
    c.endStroke()
    expect(c.dirty).toBe(true)
    c.undo()
    expect(c.getLayer(layer.id)?.buffer[0][0].char).toBe(' ')
    expect(c.getLayer(layer.id)?.buffer[0][2].char).toBe(' ')
    expect(c.dirty).toBe(false)
    c.redo()
    expect(c.getLayer(layer.id)?.buffer[0][1].char).toBe('Y')
  })

  it('pushes no history for locked-layer mutations or missing layers', () => {
    const c = new LayerComposer()
    const layer = c.createLayer({ name: 'locked', buffer: createBuffer(2, 1) })
    c.lockLayer(layer.id)
    const canUndoBefore = c.canUndo
    const dirtyBefore = c.dirty
    expect(c.setLayerCell(layer.id, 0, 0, { char: 'X' })).toBe(false)
    c.setLayerBuffer(layer.id, withChar(createBuffer(2, 1), 0, 0, 'Y'))
    c.setLayerOpacity(layer.id, 0.25)
    c.mergeLayers(layer.id, layer.id)
    c.setLayerBuffer('missing', createBuffer(2, 1))
    c.deleteLayer('missing')
    expect(c.canUndo).toBe(canUndoBefore)
    expect(c.dirty).toBe(dirtyBefore)
    expect(c.getLayer(layer.id)?.buffer[0][0].char).toBe(' ')
  })

  it('renames layers with trimming, and refuses blank/locked/missing renames', () => {
    const c = new LayerComposer()
    const layer = c.createLayer({ name: 'terrain', buffer: createBuffer(2, 1) })
    c.markSaved()
    expect(c.renameLayer(layer.id, '  ground  ')).toBe(true)
    expect(c.getLayer(layer.id)?.name).toBe('ground')
    expect(c.dirty).toBe(true)
    // Unchanged and blank names are no-ops: no history, no revision bump.
    const canUndo = c.canUndo
    expect(c.renameLayer(layer.id, 'ground')).toBe(false)
    expect(c.renameLayer(layer.id, '   ')).toBe(false)
    expect(c.renameLayer('missing', 'x')).toBe(false)
    expect(c.canUndo).toBe(canUndo)
    c.undo()
    expect(c.getLayer(layer.id)?.name).toBe('terrain')
    // Locked layers keep their name (visibility stays toggleable, rename does not).
    c.lockLayer(layer.id)
    expect(c.renameLayer(layer.id, 'nope')).toBe(false)
    expect(c.getLayer(layer.id)?.name).toBe('terrain')
    c.unlockLayer(layer.id)
    expect(c.renameLayer(layer.id, 'ground')).toBe(true)
  })

  it('renamed layers round-trip through the project document', () => {
    const c = new LayerComposer()
    const layer = c.createLayer({ name: 'terrain', buffer: createBuffer(2, 1) })
    c.renameLayer(layer.id, 'ground plan')
    const restored = deserializeLayerProject(JSON.parse(JSON.stringify(serializeLayerProject(c))))
    expect(restored.composer.list()[0].name).toBe('ground plan')
  })

  it('merges a layer with its neighbour above and below, refusing stack ends', () => {
    const c = new LayerComposer()
    const a = c.createLayer({ name: 'a', buffer: withChar(createBuffer(3, 1), 0, 0, 'A') })
    const b = c.createLayer({ name: 'b', buffer: withChar(createBuffer(3, 1), 1, 0, 'B') })
    const top = c.createLayer({ name: 'top', buffer: withChar(createBuffer(3, 1), 2, 0, 'C') })
    // Bottom layer has nothing below; top layer nothing above.
    expect(c.mergeLayerWith(a.id, 'down')).toBeNull()
    expect(c.mergeLayerWith(top.id, 'up')).toBeNull()
    expect(c.mergeLayerWith('missing', 'up')).toBeNull()
    expect(c.list()).toHaveLength(3)
    // Merge up: b absorbs into the layer above, keeping the higher zIndex.
    const mergedUp = c.mergeLayerWith(b.id, 'up')!
    expect(mergedUp.name).toBe('b + top')
    expect(mergedUp.zIndex).toBe(2)
    expect(mergedUp.buffer[0][1].char).toBe('B')
    expect(mergedUp.buffer[0][2].char).toBe('C')
    expect(c.list().map(l => l.name)).toEqual(['a', 'b + top'])
    // Merge down from the merged layer folds it into 'a'.
    const mergedDown = c.mergeLayerWith(mergedUp.id, 'down')!
    expect(mergedDown.name).toBe('a + b + top')
    expect(mergedDown.buffer[0][0].char).toBe('A')
    expect(c.list()).toHaveLength(1)
    // Both merges undo as single document transactions.
    c.undo()
    expect(c.list().map(l => l.name)).toEqual(['a', 'b + top'])
    c.undo()
    expect(c.list().map(l => l.id)).toEqual([a.id, b.id, top.id])
  })

  it('refuses neighbour merges involving locked layers without history', () => {
    const c = new LayerComposer()
    const a = c.createLayer({ name: 'a', buffer: createBuffer(2, 1) })
    const b = c.createLayer({ name: 'b', buffer: createBuffer(2, 1) })
    c.lockLayer(b.id)
    const canUndo = c.canUndo
    const dirty = c.dirty
    expect(c.mergeLayerWith(a.id, 'up')).toBeNull()
    expect(c.mergeLayerWith(b.id, 'down')).toBeNull()
    expect(c.list()).toHaveLength(2)
    expect(c.canUndo).toBe(canUndo)
    expect(c.dirty).toBe(dirty)
  })

  it('flood-fills one layer region like GridEditor.floodFill, as one undo step', () => {
    const c = new LayerComposer()
    const buffer = createBuffer(4, 2)
    buffer[0][1] = createBufferCell('X')
    const layer = c.createLayer({ name: 'terrain', buffer })
    c.markSaved()
    expect(c.floodFillLayer(layer.id, 0, 0, { char: '#', fg: 2 })).toBe(true)
    const after = c.getLayer(layer.id)!.buffer
    expect(after[0][0]).toMatchObject({ char: '#', fg: 2 })
    expect(after[0][2].char).toBe('#')
    expect(after[1][3].char).toBe('#')
    // The 'X' barrier cell is not part of the seed region.
    expect(after[0][1].char).toBe('X')
    // A no-op fill (patch equals the seed) pushes no history.
    const canUndo = c.canUndo
    expect(c.floodFillLayer(layer.id, 0, 0, { char: '#', fg: 2 })).toBe(false)
    expect(c.canUndo).toBe(canUndo)
    c.undo()
    expect(c.getLayer(layer.id)?.buffer[0][0].char).toBe(' ')
    expect(c.getLayer(layer.id)?.buffer[0][1].char).toBe('X')
    c.redo()
    expect(c.getLayer(layer.id)?.buffer[0][0].char).toBe('#')
  })

  it('flood fill refuses locked, missing and out-of-bounds targets without history', () => {
    const c = new LayerComposer()
    const layer = c.createLayer({ name: 'locked', buffer: createBuffer(2, 1) })
    c.lockLayer(layer.id)
    const canUndo = c.canUndo
    expect(c.floodFillLayer(layer.id, 0, 0, { char: 'Z' })).toBe(false)
    expect(c.floodFillLayer('missing', 0, 0, { char: 'Z' })).toBe(false)
    expect(c.floodFillLayer(layer.id, 99, 0, { char: 'Z' })).toBe(false)
    expect(c.canUndo).toBe(canUndo)
    expect(c.getLayer(layer.id)?.buffer[0][0].char).toBe(' ')
  })

  it('hit-tests the topmost inked visible layer at a point (F3)', () => {
    const c = new LayerComposer()
    const base = c.createLayer({ name: 'base', buffer: withChar(createBuffer(3, 2), 1, 1, 'A') })
    const top = c.createLayer({ name: 'top', buffer: withChar(createBuffer(3, 2), 1, 1, 'B') })
    expect(c.hitTestLayer(1, 1)?.id).toBe(top.id)
    // Transparent top cell falls through to the layer below.
    expect(c.hitTestLayer(0, 0)).toBeNull()
    c.setLayerVisibility(top.id, false)
    expect(c.hitTestLayer(1, 1)?.id).toBe(base.id)
    c.setLayerVisibility(top.id, true)
    c.setLayerOpacity(top.id, 0)
    expect(c.hitTestLayer(1, 1)?.id).toBe(base.id)
    expect(c.hitTestLayer(99, 99)).toBeNull()
    expect(c.hitTestLayer(-1, 0)).toBeNull()
    void base
  })

  it('selects, copies, cuts and pastes a layer region (F3 clipboard parity)', () => {
    const c = new LayerComposer()
    const buffer = createBuffer(4, 2)
    buffer[0][0] = createBufferCell('A')
    buffer[0][1] = createBufferCell('B')
    const layer = c.createLayer({ name: 'terrain', buffer })
    c.markSaved()
    expect(c.selectLayerRegion(layer.id, { x: 0, y: 0, w: 2, h: 1 })).toBe(true)
    expect(c.getLayerSelection()).toEqual({ layerId: layer.id, x: 0, y: 0, w: 2, h: 1 })
    // Selection is clamped to the layer buffer.
    c.selectLayerRegion(layer.id, { x: 3, y: 1, w: 9, h: 9 })
    expect(c.getLayerSelection()).toMatchObject({ x: 3, y: 1, w: 1, h: 1 })
    c.selectLayerRegion(layer.id, { x: 0, y: 0, w: 2, h: 1 })
    const copied = c.copyLayerRegion()
    expect(copied![0][0].char).toBe('A')
    expect(c.hasLayerClipboard).toBe(true)
    // Paste is opaque-overlay: clipboard blanks never erase destinations.
    expect(c.pasteLayerRegion(layer.id, 2, 1)).toBe(true)
    expect(c.getLayer(layer.id)?.buffer[1][2].char).toBe('A')
    expect(c.getLayer(layer.id)?.buffer[1][3].char).toBe('B')
    c.undo()
    expect(c.getLayer(layer.id)?.buffer[1][2].char).toBe(' ')
    // Cut clears the source region as one undo step.
    const cutCopy = c.cutLayerRegion()
    expect(cutCopy![0][1].char).toBe('B')
    expect(c.getLayer(layer.id)?.buffer[0][0].char).toBe(' ')
    expect(c.getLayer(layer.id)?.buffer[0][1].char).toBe(' ')
    c.undo()
    expect(c.getLayer(layer.id)?.buffer[0][0].char).toBe('A')
    // Selection-clear fills the region (Delete with Select armed).
    expect(c.clearLayerSelectionRegion()).toBe(true)
    expect(c.getLayer(layer.id)?.buffer[0][1].char).toBe(' ')
    // Locked/missing layers refuse clipboard writes with no history.
    const locked = c.createLayer({ name: 'locked', buffer: createBuffer(4, 2) })
    c.lockLayer(locked.id)
    const canUndo = c.canUndo
    expect(c.selectLayerRegion('missing', { x: 0, y: 0, w: 1, h: 1 })).toBe(false)
    expect(c.pasteLayerRegion(locked.id, 0, 0)).toBe(false)
    expect(c.canUndo).toBe(canUndo)
    // Deleting the selection's layer drops the selection.
    c.selectLayerRegion(layer.id, { x: 0, y: 0, w: 1, h: 1 })
    c.unlockLayer(locked.id)
    c.deleteLayer(locked.id)
    expect(c.getLayerSelection()?.layerId).toBe(layer.id)
    c.deleteLayer(layer.id)
    expect(c.getLayerSelection()).toBeNull()
  })

  it('restores with empty history', () => {
    const c = new LayerComposer()
    c.createLayer({ name: 'terrain', buffer: createBuffer(2, 1) })
    const restored = deserializeLayerProject(JSON.parse(JSON.stringify(serializeLayerProject(c))))
    expect(restored.composer.canUndo).toBe(false)
    expect(restored.composer.canRedo).toBe(false)
    expect(restored.composer.dirty).toBe(false)
  })
})
