/**
 * Deterministic performance budgets (Sprint F5, frozen in Macro D).
 *
 * Wall-clock milliseconds are host-dependent and flaky in CI, so budgets here
 * bound *work* — cell visits, region tests, composition steps — which is the
 * quantity the editors actually control. Each budget is a pure counter:
 * operations increment it and the budget throws before unbounded work
 * happens (see {@link WorkCounter.charge}). Hosts may additionally time
 * phases, but the gate is these counters.
 *
 * Every budget is wired into its production operation (Macro D CP1):
 * `catalogueSearch` → `searchCharacterCatalogue`, `hitTesting` →
 * `hitTestGridRegions`, `layerComposition` → `LayerComposer.compose`,
 * `paintStroke` → the Grid/Pixel/Layer stroke writers, `atlasResolution` →
 * `characterToPixels`, `animationTiming` → `PixelAnimation.frameIndexAt`.
 * An explicit counter may be supplied by a host that wants to observe or
 * tighten a budget; omitting one always charges the shared default.
 */

export interface WorkBudget {
  /** Human-readable budget name (used in error messages). */
  name: string
  /** Maximum permitted work units for one operation. */
  maxUnits: number
}

/** Shared default budgets, sized from the persistence caps (1e6 cells). */
export const PERFORMANCE_BUDGETS = {
  /** Catalogue search: one substring test per candidate entry. */
  catalogueSearch: { name: 'catalogue search', maxUnits: 250_000 } satisfies WorkBudget,
  /** Hit testing: region rect tests per pointer event. */
  hitTesting: { name: 'hit testing', maxUnits: 10_000 } satisfies WorkBudget,
  /** Painting a stroke: cell writes per stroke transaction. */
  paintStroke: { name: 'paint stroke', maxUnits: 1_000_000 } satisfies WorkBudget,
  /** Layer composition: cell visits across all buffers. */
  layerComposition: { name: 'layer composition', maxUnits: 6_000_000 } satisfies WorkBudget,
  /** Atlas pixel resolution: glyph lookups per render pass. */
  atlasResolution: { name: 'atlas resolution', maxUnits: 1_000_000 } satisfies WorkBudget,
  /** Animation timing: frame visits per playback evaluation (Macro D). */
  animationTiming: { name: 'animation timing', maxUnits: 10_000 } satisfies WorkBudget,
} as const

export type PerformanceBudgetName = keyof typeof PERFORMANCE_BUDGETS

export class WorkCounter {
  units = 0
  constructor(readonly budget: WorkBudget) {}
  /** Charge `amount` work units; throws when the budget is exceeded. */
  charge(amount = 1): number {
    if (!Number.isFinite(amount) || amount < 0) throw new Error(`Invalid work charge for ${this.budget.name}`)
    this.units += amount
    if (this.units > this.budget.maxUnits) {
      throw new Error(`${this.budget.name} budget exceeded: ${this.units} > ${this.budget.maxUnits} work units`)
    }
    return this.units
  }
  withinBudget(): boolean { return this.units <= this.budget.maxUnits }
}

export function workCounterFor(name: PerformanceBudgetName): WorkCounter {
  return new WorkCounter(PERFORMANCE_BUDGETS[name])
}

/** Charge one unit per item examined; returns the count examined. */
export function chargePerItem<T>(counter: WorkCounter, items: Iterable<T>): number {
  let count = 0
  for (const _item of items) { void _item; counter.charge(1); count++ }
  return count
}
