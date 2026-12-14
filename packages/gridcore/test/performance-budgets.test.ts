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
})
