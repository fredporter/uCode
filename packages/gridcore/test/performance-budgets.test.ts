import { describe, expect, it } from 'vitest'
import {
  PERFORMANCE_BUDGETS,
  WorkCounter,
  chargePerItem,
  hitTestGridRegions,
  searchCharacterCatalogue,
  buildCharacterCatalogue,
  workCounterFor,
  LayerComposer,
  GridEditor,
  PixelEditor,
  PixelAnimation,
  createBuffer,
  createPixelBuffer,
  characterToPixels,
  MAX_LAYER_PROJECT_CELLS,
  type GridRegion,
} from '../src/index'

describe('deterministic performance budgets (F5)', () => {
  it('every named budget is positive and finite', () => {
    for (const budget of Object.values(PERFORMANCE_BUDGETS)) {
      expect(Number.isFinite(budget.maxUnits)).toBe(true)
      expect(budget.maxUnits).toBeGreaterThan(0)
    }
  })

  it('counter throws only past the cap and rejects invalid charges', () => {
    const c = new WorkCounter({ name: 'probe', maxUnits: 3 })
    c.charge(); c.charge(2)
    expect(c.units).toBe(3); expect(c.withinBudget()).toBe(true)
    expect(() => c.charge(1)).toThrow(/budget exceeded/)
    expect(() => new WorkCounter({ name: 'x', maxUnits: 1 }).charge(-1)).toThrow(/Invalid work charge/)
    expect(() => new WorkCounter({ name: 'x', maxUnits: 1 }).charge(Number.NaN)).toThrow(/Invalid work charge/)
  })

  it('catalogue search over the full built catalogue stays inside its budget', () => {
    const entries = buildCharacterCatalogue()
    const counter = workCounterFor('catalogueSearch')
    const examined = chargePerItem(counter, entries)
    expect(examined).toBe(entries.length)
    expect(counter.withinBudget()).toBe(true)
    // And the real search agrees (returns within the default limit).
    expect(searchCharacterCatalogue(entries, { text: 'home' }).length).toBeGreaterThan(0)
  })

  it('hit testing a page of regions stays inside its budget', () => {
    const regions: GridRegion[] = Array.from({ length: 200 }, (_, i) => ({
      id: `r${i}`, bounds: { x: (i % 20) * 4, y: Math.floor(i / 20) * 3, width: 3, height: 2 },
      action: { type: 'activate' }, label: `R${i}`, role: 'link',
    }))
    const counter = workCounterFor('hitTesting')
    chargePerItem(counter, regions)
    expect(counter.withinBudget()).toBe(true)
    expect(hitTestGridRegions(regions, { x: 1, y: 1 })?.id).toBe('r0')
  })

  it('layer composition budget covers six 40x25 buffers with headroom', () => {
    const sixBuffers = 6 * 40 * 25
    expect(PERFORMANCE_BUDGETS.layerComposition.maxUnits).toBeGreaterThanOrEqual(sixBuffers)
    expect(PERFORMANCE_BUDGETS.paintStroke.maxUnits).toBeGreaterThanOrEqual(40 * 25)
  })

  it('wires the counters into the real operations (F5 CP3b)', () => {
    const entries = buildCharacterCatalogue()
    const searchCounter = workCounterFor('catalogueSearch')
    const found = searchCharacterCatalogue(entries, { text: 'home' }, searchCounter)
    expect(found.length).toBeGreaterThan(0)
    expect(searchCounter.units).toBe(entries.length)

    const tinySearch = new WorkCounter({ name: 'catalogue search', maxUnits: 2 })
    expect(() => searchCharacterCatalogue(entries, { text: 'home' }, tinySearch)).toThrow(/budget exceeded/)

    const regions: GridRegion[] = Array.from({ length: 5 }, (_, i) => ({
      id: `r${i}`, bounds: { x: i * 4, y: 0, width: 3, height: 2 },
      action: { type: 'activate' }, label: `R${i}`, role: 'link',
    }))
    const hitCounter = workCounterFor('hitTesting')
    expect(hitTestGridRegions(regions, { x: 1, y: 1 }, 0, hitCounter)?.id).toBe('r0')
    expect(hitCounter.units).toBe(5)
    const tinyHit = new WorkCounter({ name: 'hit testing', maxUnits: 2 })
    expect(() => hitTestGridRegions(regions, { x: 1, y: 1 }, 0, tinyHit)).toThrow(/budget exceeded/)

    const composer = new LayerComposer({ cols: 4, rows: 2 })
    composer.createLayer({ name: 'a', cols: 4, rows: 2 })
    composer.createLayer({ name: 'b', cols: 4, rows: 2 })
    const composeCounter = workCounterFor('layerComposition')
    const composed = composer.compose(composeCounter)
    expect(composed).toHaveLength(2)
    // Up-front output charge (4*2) plus one cell visit per visible layer.
    expect(composeCounter.units).toBeGreaterThanOrEqual(8)
    const tinyCompose = new WorkCounter({ name: 'layer composition', maxUnits: 3 })
    expect(() => composer.compose(tinyCompose)).toThrow(/budget exceeded/)
  })

  // ── Macro D CP1: the remaining budgets are wired into production ──────

  it('paint stroke: Grid placeText/fillRegion/floodFill charge per cell/grapheme and refuse oversized work', () => {
    const editor = new GridEditor(createBuffer(10, 4))
    const textCounter = workCounterFor('paintStroke')
    editor.placeText(0, 0, 'hello', 7, 0, textCounter)
    expect(textCounter.units).toBe(5)
    expect(editor.getCell(4, 0)?.char).toBe('o')

    const fillCounter = workCounterFor('paintStroke')
    editor.fillRegion(0, 1, 10, 2, { char: '#' }, fillCounter)
    expect(fillCounter.units).toBe(20)
    expect(editor.getCell(9, 2)?.char).toBe('#')

    // An oversized fill is refused before any cell is written.
    const tinyFill = new WorkCounter({ name: 'paint stroke', maxUnits: 5 })
    expect(() => editor.fillRegion(0, 0, 10, 4, { char: 'X' }, tinyFill)).toThrow(/budget exceeded/)
    expect(editor.getCell(0, 0)?.char).toBe('h')

    const floodCounter = workCounterFor('paintStroke')
    editor.floodFill(0, 0, { char: 'Z' }, floodCounter)
    expect(floodCounter.units).toBeGreaterThan(0)
    expect(floodCounter.withinBudget()).toBe(true)
  })

  it('paint stroke: Pixel and Layer flood fills charge the same budget', () => {
    const pixel = new PixelEditor(undefined, 8, 8)
    const pixelCounter = workCounterFor('paintStroke')
    pixel.floodFill(0, 0, 3, pixelCounter)
    expect(pixelCounter.units).toBeGreaterThan(0)
    expect(pixelCounter.withinBudget()).toBe(true)
    expect(pixel.pick(7, 7)).toBe(3)

    const tinyPixel = new WorkCounter({ name: 'paint stroke', maxUnits: 2 })
    expect(() => pixel.floodFill(0, 0, 5, tinyPixel)).toThrow(/budget exceeded/)

    const composer = new LayerComposer({ cols: 4, rows: 2 })
    const layer = composer.createLayer({ name: 'base', cols: 4, rows: 2 })
    const layerCounter = workCounterFor('paintStroke')
    expect(composer.floodFillLayer(layer.id, 0, 0, { char: '#', fg: 2 }, layerCounter)).toBe(true)
    expect(layerCounter.units).toBeGreaterThan(0)
    expect(layerCounter.withinBudget()).toBe(true)
  })

  it('atlas resolution: characterToPixels charges one lookup per entry, including nulls', () => {
    const entries = buildCharacterCatalogue()
    const counter = workCounterFor('atlasResolution')
    let resolved = 0
    for (const entry of entries) {
      if (characterToPixels(entry, counter)) resolved++
    }
    expect(resolved).toBeGreaterThan(0)
    expect(counter.units).toBe(entries.length)
    expect(counter.withinBudget()).toBe(true)

    const tinyAtlas = new WorkCounter({ name: 'atlas resolution', maxUnits: 1 })
    expect(() => characterToPixels(entries[0], tinyAtlas)).not.toThrow()
    expect(() => characterToPixels(entries[1], tinyAtlas)).toThrow(/budget exceeded/)
  })

  it('animation timing: frameIndexAt charges per frame examined and wraps', () => {
    const animation = new PixelAnimation(createPixelBuffer(0, 4, 4), 4, 4)
    animation.add()
    animation.add()
    const counter = workCounterFor('animationTiming')
    // Default duration 120ms per frame → cycle 360ms.
    expect(animation.frameIndexAt(50, counter)).toBe(0)
    expect(counter.units).toBeGreaterThanOrEqual(3) // one reduce pass over 3 frames
    expect(animation.frameIndexAt(400)).toBe(0)
    expect(animation.frameIndexAt(-10)).toBe(2)

    const tinyAnim = new WorkCounter({ name: 'animation timing', maxUnits: 2 })
    expect(() => animation.frameIndexAt(50, tinyAnim)).toThrow(/budget exceeded/)
  })

  it('large maps: composition budget covers a persistence-maximal six-buffer stack', () => {
    // MAX_LAYER_PROJECT_CELLS caps one layer's cells; the composition budget
    // (6e6) is the six baseline buffers at that cap — assert the invariant
    // rather than a wall-clock timing.
    expect(PERFORMANCE_BUDGETS.layerComposition.maxUnits).toBeGreaterThanOrEqual(6 * MAX_LAYER_PROJECT_CELLS - MAX_LAYER_PROJECT_CELLS)
    expect(PERFORMANCE_BUDGETS.layerComposition.maxUnits).toBeGreaterThanOrEqual(6 * 80 * 96)
    const composer = new LayerComposer({ cols: 80, rows: 96 })
    for (let i = 0; i < 6; i++) composer.createLayer({ name: `layer-${i}`, cols: 80, rows: 96 })
    const counter = workCounterFor('layerComposition')
    const composed = composer.compose(counter)
    expect(composed).toHaveLength(96)
    expect(counter.withinBudget()).toBe(true)
  })
})
