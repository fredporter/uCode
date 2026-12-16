import { cloneBuffer, createBuffer, createBufferCell, type GridBuffer } from '../buffer/cell'
import { cropBuffer, overlayBuffer } from '../buffer/transform'
import type { GridSelection } from '../editor/GridEditor'
import type { WorkCounter } from '../interaction/performance'
import { workCounterFor } from '../interaction/performance'

export interface EncodedGridCell {
  c: string
  f: number
  b: number
  bold?: boolean
  blink?: boolean
  dh?: 'top' | 'bottom'
  dw?: 'left' | 'right'
  mosaic?: boolean
  width?: number
  concealed?: boolean
}

/** Lossless cell encoding shared by the layer project and the unified project document. */
export function encodeGridBuffer(buffer: GridBuffer): EncodedGridCell[][] {
  return buffer.map(row => row.map(cell => ({
    c: cell.char,
    f: cell.fg,
    b: cell.bg,
    ...(cell.bold ? { bold: true } : {}),
    ...(cell.blink ? { blink: true } : {}),
    ...(cell.dh ? { dh: cell.dh } : {}),
    ...(cell.dw ? { dw: cell.dw } : {}),
    ...(cell.mosaic ? { mosaic: true } : {}),
    ...(cell.width !== undefined ? { width: cell.width } : {}),
    ...(cell.concealed ? { concealed: true } : {}),
  })))
}

export function decodeEncodedCell(cell: EncodedGridCell): GridBuffer[number][number] {
  return {
    ...createBufferCell(cell.c, cell.f ?? 7, cell.b ?? 0),
    ...(cell.bold ? { bold: true } : {}),
    ...(cell.blink ? { blink: true } : {}),
    ...(cell.dh ? { dh: cell.dh } : {}),
    ...(cell.dw ? { dw: cell.dw } : {}),
    ...(cell.mosaic ? { mosaic: true } : {}),
    ...(cell.width !== undefined ? { width: cell.width } : {}),
    ...(cell.concealed ? { concealed: true } : {}),
  }
}

export type BlendMode = 'normal' | 'multiply' | 'screen' | 'overlay'

export interface ComposedLayer {
  id: string
  name: string
  zIndex: number
  visible: boolean
  opacity: number
  blendMode: BlendMode
  locked?: boolean
  /** Per-layer cell data. */
  buffer: GridBuffer
}

export interface CreateLayerOptions {
  name: string
  zIndex?: number
  visible?: boolean
  opacity?: number
  blendMode?: BlendMode
  locked?: boolean
  buffer?: GridBuffer
  cols?: number
  rows?: number
}

export interface LayerProjectDocumentV1 {
  format: 'ucode-layer-project-v1'
  version: 1
  cols: number
  rows: number
  selectedLayer?: number
  layers: Array<{
    name: string
    visible: boolean
    opacity: number
    blendMode: BlendMode
    locked: boolean
    cells: Array<Array<{ c: string; f: number; b: number; mosaic?: boolean }>>
  }>
}

export interface LayerProjectDocumentV2 {
  format: 'ucode-layer-project-v2'
  version: 2
  cols: number
  rows: number
  selectedLayer?: number
  layers: Array<{
    name: string
    visible: boolean
    opacity: number
    blendMode: BlendMode
    locked: boolean
    cells: EncodedGridCell[][]
  }>
}

export type LayerProjectDocument = LayerProjectDocumentV1 | LayerProjectDocumentV2

export const BASELINE_LAYER_NAMES = ['terrain', 'details', 'foreground', 'lighting', 'collision', 'entities'] as const
export const MAX_LAYER_PROJECT_CELLS = 1_000_000
export const MAX_LAYER_HISTORY = 100

const BAYER_2X2 = [0, 2, 3, 1] as const

function blendIndex(base: number, top: number, mode: BlendMode): number {
  if (mode === 'multiply') return Math.min(base, top)
  if (mode === 'screen') return Math.max(base, top)
  if (mode === 'overlay') return base < 4 ? Math.min(base, top) : Math.max(base, top)
  return top
}

function overlayComposedLayer(base: GridBuffer, layer: ComposedLayer, counter?: WorkCounter): GridBuffer {
  const out = cloneBuffer(base)
  const threshold = Math.round(layer.opacity * 4)
  for (let y = 0; y < Math.min(out.length, layer.buffer.length); y++) {
    for (let x = 0; x < Math.min(out[y]?.length ?? 0, layer.buffer[y].length); x++) {
      counter?.charge(1)
      const top = layer.buffer[y][x]
      if (top.char === ' ' && top.bg === 0) continue
      if (threshold < 4 && BAYER_2X2[(y % 2) * 2 + (x % 2)] >= threshold) continue
      const bottom = out[y][x]
      out[y][x] = {
        ...top,
        fg: blendIndex(bottom.fg, top.fg, layer.blendMode),
        bg: blendIndex(bottom.bg, top.bg, layer.blendMode),
      }
    }
  }
  return out
}

/** The 6 baseline layers (terrain, details, foreground, lighting, collision, entities). */
export function createBaselineLayers(cols = 80, rows = 24): ComposedLayer[] {
  return BASELINE_LAYER_NAMES.map((name, i) => ({
    id: `layer-${name}`,
    name,
    zIndex: i,
    visible: i === 5 ? false : i === 0,
    opacity: 1,
    blendMode: 'normal',
    buffer: createBuffer(cols, rows),
  }))
}

/**
 * Seed `composer` with the six baseline layer buffers at the given size,
 * replacing any existing layers. History is cleared and the composer is
 * marked saved, so a freshly seeded document loads as clean state.
 * Returns the created layers in z order.
 */
export function seedBaselineLayers(
  composer: LayerComposer,
  cols: number,
  rows: number,
): ComposedLayer[] {
  // Replace wholesale: clearing via deleteLayer would refuse locked layers.
  const fresh = new LayerComposer()
  const created = createBaselineLayers(cols, rows).map(spec =>
    fresh.createLayer({
      name: spec.name,
      zIndex: spec.zIndex,
      visible: spec.visible,
      opacity: spec.opacity,
      blendMode: spec.blendMode,
      buffer: cloneBuffer(spec.buffer),
    }),
  )
  Object.assign(composer, fresh)
  composer.clearHistory()
  composer.markSaved()
  return composer.list()
}

export interface LayerComposerOptions {
  /** Override id generation (defaults to a deterministic per-composer counter). */
  nextId?: () => string
  /**
   * Document dimensions remembered while the layer stack is empty, so
   * `serializeLayerProject` round-trips an empty stack instead of writing
   * `cols: 0`/`rows: 0` (Sprint 7 CP2: a fresh store autosaves before any
   * layer exists). Ignored once a layer exists (first layer wins).
   */
  cols?: number
  rows?: number
}

interface LayerComposerSnapshot {
  layers: ComposedLayer[]
  idCounter: number
}

/** Opacity floor for hit-testing a layer as “present” at a cell (0 = transparent). */
export const LAYER_HIT_TEST_MIN_OPACITY = 0.05

export class LayerComposer {
  private layers: ComposedLayer[] = []
  private revision = 0
  private savedRevision = 0
  private idCounter = 0
  private listeners: Set<() => void> = new Set()
  private readonly nextId: () => string
  private undoStack: LayerComposerSnapshot[] = []
  private redoStack: LayerComposerSnapshot[] = []
  private strokeOpen = false
  private strokeCommitted = false
  private selection: (GridSelection & { layerId: string }) | null = null
  private clipboard: GridBuffer | null = null

  private readonly emptyCols: number
  private readonly emptyRows: number

  constructor(options: LayerComposerOptions = {}) {
    this.nextId = options.nextId ?? (() => `layer-${++this.idCounter}`)
    this.emptyCols = options.cols ?? 0
    this.emptyRows = options.rows ?? 0
  }

  get dirty(): boolean {
    return this.revision !== this.savedRevision
  }

  get canUndo(): boolean { return this.undoStack.length > 0 }
  get canRedo(): boolean { return this.redoStack.length > 0 }

  markSaved(): void {
    this.savedRevision = this.revision
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  private notifyListeners(): void {
    this.listeners.forEach(fn => fn())
  }

  /**
   * Snapshot the pre-mutation state as one undo step. Inside a stroke
   * (beginStroke/endStroke) only the first commit snapshots, so a drag is
   * a single undo step; commits against locked layers never reach here
   * because the mutating methods return before committing.
   */
  private commit(): void {
    if (this.strokeOpen && this.strokeCommitted) return
    this.undoStack.push(this.snapshot())
    if (this.undoStack.length > MAX_LAYER_HISTORY) this.undoStack.shift()
    this.redoStack = []
    this.revision++
    this.strokeCommitted = true
  }

  private snapshot(): LayerComposerSnapshot {
    return {
      layers: this.layers.map(layer => ({ ...layer, buffer: cloneBuffer(layer.buffer) })),
      idCounter: this.idCounter,
    }
  }

  private applySnapshot(snapshot: LayerComposerSnapshot): void {
    this.layers = snapshot.layers.map(layer => ({ ...layer, buffer: cloneBuffer(layer.buffer) }))
    this.idCounter = snapshot.idCounter
  }

  /** Open a stroke: coalesce every commit until endStroke into one undo step. */
  beginStroke(): void {
    if (this.strokeOpen) return
    this.strokeOpen = true
    this.strokeCommitted = false
  }

  endStroke(): void {
    this.strokeOpen = false
    this.strokeCommitted = false
  }

  undo(): void {
    const prev = this.undoStack.pop()
    if (!prev) return
    this.redoStack.push(this.snapshot())
    this.applySnapshot(prev)
    this.revision--
    this.notifyListeners()
  }

  redo(): void {
    const next = this.redoStack.pop()
    if (!next) return
    this.undoStack.push(this.snapshot())
    if (this.undoStack.length > MAX_LAYER_HISTORY) this.undoStack.shift()
    this.applySnapshot(next)
    this.revision++
    this.notifyListeners()
  }

  /** Drop all history (project restore lands as clean, non-undoable state). */
  clearHistory(): void {
    this.undoStack = []
    this.redoStack = []
    this.strokeOpen = false
    this.strokeCommitted = false
    this.selection = null
    this.clipboard = null
  }

  /** Alias for {@link clearHistory} (restore bookkeeping in surface-store). */
  resetHistory(): void {
    this.clearHistory()
  }

  createLayer(options: CreateLayerOptions): ComposedLayer {
    const buffer = options.buffer ?? createBuffer(options.cols ?? 80, options.rows ?? 24)
    const layer: ComposedLayer = {
      id: this.nextId(),
      name: options.name,
      zIndex: options.zIndex ?? this.layers.length,
      visible: options.visible ?? true,
      opacity: options.opacity ?? 1,
      blendMode: options.blendMode ?? 'normal',
      locked: options.locked ?? false,
      buffer: cloneBuffer(buffer),
    }
    this.commit()
    this.layers.push(layer)
    this.layers.sort((a, b) => a.zIndex - b.zIndex)
    this.notifyListeners()
    return { ...layer, buffer: cloneBuffer(layer.buffer) }
  }

  getLayer(layerId: string): ComposedLayer | null {
    return this.layers.find(layer => layer.id === layerId) ?? null
  }

  setLayerBuffer(layerId: string, buffer: GridBuffer): void {
    const target = this.layers.find(layer => layer.id === layerId)
    if (!target || target.locked) return
    this.commit()
    this.layers = this.layers.map(layer => (layer.id === layerId ? { ...layer, buffer: cloneBuffer(buffer) } : layer))
    this.notifyListeners()
  }

  deleteLayer(layerId: string): void {
    const target = this.layers.find(layer => layer.id === layerId)
    if (!target || target.locked) return
    this.commit()
    this.layers = this.layers.filter(layer => layer.id !== layerId)
    if (this.selection?.layerId === layerId) this.selection = null
    this.notifyListeners()
  }

  setLayerVisibility(layerId: string, visible: boolean): void {
    if (!this.layers.some(layer => layer.id === layerId)) return
    this.commit()
    this.layers = this.layers.map(layer => (layer.id === layerId ? { ...layer, visible } : layer))
    this.notifyListeners()
  }

  /**
   * Rename one layer (the "update" half of layer CRUD). The name is trimmed;
   * blank or unchanged names are a no-op with no history entry. Renaming a
   * locked layer is refused — lock first protects name and buffer alike,
   * matching the other content mutators (visibility stays toggleable).
   * Returns true when the rename was applied.
   */
  renameLayer(layerId: string, name: string): boolean {
    const target = this.layers.find(layer => layer.id === layerId)
    const trimmed = name.trim()
    if (!target || target.locked || !trimmed || trimmed === target.name) return false
    this.commit()
    this.layers = this.layers.map(layer => (layer.id === layerId ? { ...layer, name: trimmed } : layer))
    this.notifyListeners()
    return true
  }

  setLayerOpacity(layerId: string, opacity: number): void {
    const target = this.layers.find(layer => layer.id === layerId)
    if (!target || target.locked) return
    this.commit()
    this.layers = this.layers.map(layer =>
      layer.id === layerId ? { ...layer, opacity: Math.max(0, Math.min(opacity, 1)) } : layer,
    )
    this.notifyListeners()
  }

  setLayerBlendMode(layerId: string, blendMode: BlendMode): void {
    const target = this.layers.find(layer => layer.id === layerId)
    if (!target || target.locked) return
    this.commit()
    this.layers = this.layers.map(layer =>
      layer.id === layerId ? { ...layer, blendMode } : layer,
    )
    this.notifyListeners()
  }

  duplicateLayer(layerId: string, name?: string): ComposedLayer | null {
    const source = this.layers.find(layer => layer.id === layerId)
    if (!source) return null
    // createLayer + reorderLayer below are one transaction: coalesce them.
    const outerStroke = this.strokeOpen
    if (!outerStroke) this.beginStroke()
    const duplicate = this.createLayer({
      name: name ?? `${source.name} copy`,
      zIndex: source.zIndex + 1,
      visible: source.visible,
      opacity: source.opacity,
      blendMode: source.blendMode,
      locked: false,
      buffer: cloneBuffer(source.buffer),
    })
    this.reorderLayer(duplicate.id, source.zIndex + 1)
    if (!outerStroke) this.endStroke()
    return duplicate
  }

  reorderLayer(layerId: string, newIndex: number): void {
    const targetLayer = this.layers.find(layer => layer.id === layerId)
    if (!targetLayer || targetLayer.locked) return
    const idx = this.layers.findIndex(layer => layer.id === layerId)
    if (idx === -1) return
    this.commit()
    const [layer] = this.layers.splice(idx, 1)
    const target = Math.max(0, Math.min(this.layers.length, newIndex))
    this.layers.splice(target, 0, layer)
    this.layers = this.layers.map((entry, index) => ({ ...entry, zIndex: index }))
    this.notifyListeners()
  }

  mergeLayers(layerId1: string, layerId2: string): ComposedLayer | null {
    const l1 = this.layers.find(layer => layer.id === layerId1)
    const l2 = this.layers.find(layer => layer.id === layerId2)
    if (!l1 || !l2 || l1.locked || l2.locked) return null

    this.commit()
    const merged: ComposedLayer = {
      id: this.nextId(),
      name: `${l1.name} + ${l2.name}`,
      zIndex: Math.max(l1.zIndex, l2.zIndex),
      visible: l1.visible || l2.visible,
      opacity: 1,
      blendMode: 'normal',
      locked: false,
      buffer: overlayComposedLayer(l1.buffer, l2),
    }

    this.layers = this.layers.filter(layer => layer.id !== layerId1 && layer.id !== layerId2)
    this.layers.push(merged)
    this.layers.sort((a, b) => a.zIndex - b.zIndex)
    this.notifyListeners()
    return { ...merged, buffer: cloneBuffer(merged.buffer) }
  }

  /**
   * Merge one layer with its neighbour: `direction: 'down'` merges with the
   * layer below (zIndex −1), `'up'` with the layer above (zIndex +1). The
   * merged layer keeps the explicit mergeLayers argument order (lower first)
   * and the higher zIndex. At either end of the stack — or when the layer is
   * missing/locked, or its neighbour is locked — this is a no-op returning
   * null with no history entry.
   */
  mergeLayerWith(layerId: string, direction: 'down' | 'up'): ComposedLayer | null {
    const index = this.layers.findIndex(layer => layer.id === layerId)
    if (index === -1) return null
    const neighbour = this.layers[index + (direction === 'up' ? 1 : -1)]
    if (!neighbour) return null
    const lower = direction === 'down' ? neighbour : this.layers[index]
    const upper = direction === 'down' ? this.layers[index] : neighbour
    return this.mergeLayers(lower.id, upper.id)
  }

  lockLayer(layerId: string): void {
    if (!this.layers.some(layer => layer.id === layerId)) return
    this.commit()
    this.layers = this.layers.map(layer => (layer.id === layerId ? { ...layer, locked: true } : layer))
    this.notifyListeners()
  }

  unlockLayer(layerId: string): void {
    if (!this.layers.some(layer => layer.id === layerId)) return
    this.commit()
    this.layers = this.layers.map(layer => (layer.id === layerId ? { ...layer, locked: false } : layer))
    this.notifyListeners()
  }

  list(): ComposedLayer[] {
    return this.layers.map(layer => ({ ...layer, buffer: cloneBuffer(layer.buffer) }))
  }

  /**
   * Compose all visible layers bottom-up into a single buffer.
   * Mixed-size layers are clipped/exposed deterministically against the first
   * layer's dimensions (see {@link composeSize}).
   */
  compose(counter?: WorkCounter): GridBuffer {
    const budget = counter ?? workCounterFor('layerComposition')
    const { cols, rows } = this.composeSize()
    budget.charge(cols * rows)
    const visible = this.layers.filter(layer => layer.visible).sort((a, b) => a.zIndex - b.zIndex)
    if (visible.length === 0) return createBuffer(cols, rows)
    let out = createBuffer(cols, rows)
    for (const layer of visible) out = overlayComposedLayer(out, layer, budget)
    return out
  }

  /** Deterministic compose dimensions: the first layer's, or 0×0 for an empty composer. */
  composeSize(): { cols: number; rows: number } {
    const first = this.layers[0]
    if (!first?.buffer.length) return { cols: 0, rows: 0 }
    return { cols: first.buffer[0]?.length ?? 0, rows: first.buffer.length }
  }

  /**
   * Patch one unlocked layer cell (pointer/keyboard drawing on the Layer
   * tab). `patch.grapheme` is accepted for callers holding an extended
   * patch shape: it sets the cell character and is not stored.
   */
  setLayerCell(layerId: string, x: number, y: number, patch: Partial<GridBuffer[number][number]> & { grapheme?: string }): boolean {
    const layer = this.layers.find(entry => entry.id === layerId)
    if (!layer || layer.locked || y < 0 || y >= layer.buffer.length || x < 0 || x >= (layer.buffer[y]?.length ?? 0)) {
      return false
    }
    this.commit()
    const { grapheme, ...cellPatch } = patch
    layer.buffer[y][x] = { ...layer.buffer[y][x], ...cellPatch, ...(grapheme !== undefined ? { char: grapheme } : {}) }
    this.notifyListeners()
    return true
  }

  /**
   * Flood-fill the connected region of cells equal to the seed cell on one
   * unlocked layer with a patch (mirrors GridEditor.floodFill). Equality is
   * on the full cell (char + fg + bg + flags), so a solid region fills as one
   * undo step. Out-of-bounds seeds, locked/missing layers and no-op fills
   * (patch already matches the seed) return false with no history entry.
   */
  floodFillLayer(layerId: string, x: number, y: number, patch: Partial<GridBuffer[number][number]>, counter?: WorkCounter): boolean {
    const layer = this.layers.find(entry => entry.id === layerId)
    if (!layer || layer.locked || y < 0 || y >= layer.buffer.length || x < 0 || x >= (layer.buffer[y]?.length ?? 0)) {
      return false
    }
    const seed = { ...layer.buffer[y][x] }
    const same = (cell: GridBuffer[number][number]) =>
      cell.char === seed.char && cell.fg === seed.fg && cell.bg === seed.bg &&
      cell.bold === seed.bold && cell.blink === seed.blink && cell.dh === seed.dh &&
      cell.dw === seed.dw && cell.mosaic === seed.mosaic && cell.width === seed.width &&
      cell.concealed === seed.concealed
    if (same({ ...seed, ...patch })) return false
    const budget = counter ?? workCounterFor('paintStroke')
    this.commit()
    const stack: [number, number][] = [[x, y]]
    const visited = new Set<string>()
    while (stack.length > 0) {
      const [cx, cy] = stack.pop()!
      const key = `${cx},${cy}`
      if (visited.has(key)) continue
      visited.add(key)
      budget.charge(1)
      if (cy < 0 || cy >= layer.buffer.length || cx < 0 || cx >= (layer.buffer[cy]?.length ?? 0)) continue
      if (!same(layer.buffer[cy][cx])) continue
      layer.buffer[cy][cx] = { ...layer.buffer[cy][cx], ...patch }
      stack.push([cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1])
    }
    this.notifyListeners()
    return true
  }

  /**
   * Topmost visible layer with ink under `(x, y)` — the per-layer hit test
   * (Sprint F3): layers are probed in descending z order; a layer hits when
   * it is visible, its opacity clears {@link LAYER_HIT_TEST_MIN_OPACITY}, and
   * the cell is opaque (char ≠ ' ' or bg ≠ 0, the compose overlay rule).
   * Returns null for empty/hidden stacks or out-of-bounds points.
   */
  hitTestLayer(x: number, y: number): ComposedLayer | null {
    if (y < 0 || x < 0) return null
    const ordered = [...this.layers].sort((a, b) => b.zIndex - a.zIndex)
    for (const layer of ordered) {
      if (!layer.visible || layer.opacity < LAYER_HIT_TEST_MIN_OPACITY) continue
      const cell = layer.buffer[y]?.[x]
      if (!cell) continue
      if (cell.char === ' ' && cell.bg === 0) continue
      return { ...layer, buffer: cloneBuffer(layer.buffer) }
    }
    return null
  }

  // ── selection / clipboard (F3: Grid/Pixel parity on the selected layer) ──

  /** Rectangular selection on one layer, clamped like `GridEditor.select`. */
  selectLayerRegion(layerId: string, rect: GridSelection): boolean {
    const layer = this.layers.find(entry => entry.id === layerId)
    if (!layer || !layer.buffer.length) return false
    const rows = layer.buffer.length
    const cols = layer.buffer[0]?.length ?? 0
    if (!cols) return false
    const left = Math.max(0, Math.min(cols - 1, rect.x))
    const top = Math.max(0, Math.min(rows - 1, rect.y))
    this.selection = {
      layerId,
      x: left,
      y: top,
      w: Math.max(1, Math.min(rect.w, cols - left)),
      h: Math.max(1, Math.min(rect.h, rows - top)),
    }
    return true
  }

  /** Current layer selection (layer-scoped), or null. */
  getLayerSelection(): (GridSelection & { layerId: string }) | null {
    return this.selection ? { ...this.selection } : null
  }

  clearLayerSelection(): void {
    this.selection = null
  }

  /** Copy the layer selection to the composer clipboard (no history entry). */
  copyLayerRegion(layerId?: string): GridBuffer | null {
    const layerIdResolved = layerId ?? this.selection?.layerId
    if (!layerIdResolved || !this.selection || this.selection.layerId !== layerIdResolved) return null
    const layer = this.layers.find(entry => entry.id === layerIdResolved)
    if (!layer) return null
    const { x, y, w, h } = this.selection
    this.clipboard = cropBuffer(layer.buffer, x, y, w, h)
    return cloneBuffer(this.clipboard)
  }

  get hasLayerClipboard(): boolean {
    return this.clipboard !== null
  }

  /** Cut the layer selection: copy, then clear the region as one undo step. */
  cutLayerRegion(layerId?: string): GridBuffer | null {
    const copied = this.copyLayerRegion(layerId)
    if (!copied || !this.selection) return copied
    const layerIdResolved = this.selection.layerId
    const { x, y, w, h } = this.selection
    this.fillLayerRegion(layerIdResolved, x, y, w, h, createBufferCell())
    return copied
  }

  /**
   * Paste the clipboard into the selected (or given) unlocked layer at
   * `(x, y)` as one undo step. Opaque cells only (the `overlayBuffer` /
   * `GridEditor.paste` rule), so transparent clipboard cells never erase
   * destinations. Returns false with no history for locked/missing/empty.
   */
  pasteLayerRegion(layerId: string, x: number, y: number): boolean {
    if (!this.clipboard) return false
    const layer = this.layers.find(entry => entry.id === layerId)
    if (!layer || layer.locked) return false
    this.setLayerBuffer(layerId, overlayBuffer(layer.buffer, this.clipboard, x, y))
    return true
  }

  /** Fill the current layer selection with a patch (one undo step; e.g. Delete with Select armed). */
  clearLayerSelectionRegion(
    layerId?: string,
    patch: Partial<GridBuffer[number][number]> = createBufferCell(),
  ): boolean {
    const layerIdResolved = layerId ?? this.selection?.layerId
    if (!layerIdResolved || !this.selection || this.selection.layerId !== layerIdResolved) return false
    const { x, y, w, h } = this.selection
    return this.fillLayerRegion(layerIdResolved, x, y, w, h, patch)
  }

  /** Fill a rectangle on one unlocked layer with a patch (one undo step). */
  fillLayerRegion(layerId: string, x: number, y: number, w: number, h: number, patch: Partial<GridBuffer[number][number]>): boolean {
    const layer = this.layers.find(entry => entry.id === layerId)
    if (!layer || layer.locked) return false
    this.commit()
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const cx = x + dx
        const cy = y + dy
        if (cy >= 0 && cy < layer.buffer.length && cx >= 0 && cx < (layer.buffer[cy]?.length ?? 0)) {
          layer.buffer[cy][cx] = { ...layer.buffer[cy][cx], ...patch }
        }
      }
    }
    this.notifyListeners()
    return true
  }

  get cols(): number {
    const first = this.layers[0]
    return first && first.buffer.length ? first.buffer[0].length : this.emptyCols
  }

  get rows(): number {
    return this.layers[0] ? this.layers[0].buffer.length : this.emptyRows
  }
}

/** Serialize all layer buffers without flattening their document semantics (lossless v2). */
export function serializeLayerProject(
  composer: LayerComposer,
  selectedLayerId?: string | null,
): LayerProjectDocumentV2 {
  const layers = composer.list()
  const selectedLayer = selectedLayerId
    ? layers.findIndex(layer => layer.id === selectedLayerId)
    : undefined
  return {
    format: 'ucode-layer-project-v2',
    version: 2,
    cols: composer.cols,
    rows: composer.rows,
    ...(selectedLayer !== undefined && selectedLayer >= 0 ? { selectedLayer } : {}),
    layers: layers.map(layer => ({
      name: layer.name,
      visible: layer.visible,
      opacity: layer.opacity,
      blendMode: layer.blendMode,
      locked: layer.locked ?? false,
      cells: encodeGridBuffer(layer.buffer),
    })),
  }
}

/** Validate and restore a versioned layered project. */
export function deserializeLayerProject(value: unknown): {
  composer: LayerComposer
  selectedLayerId: string | null
} {
  if (!value || typeof value !== 'object') throw new Error('Invalid layer project')
  const document = value as Partial<LayerProjectDocument>
  const isV1 = document.format === 'ucode-layer-project-v1' && document.version === 1
  const isV2 = document.format === 'ucode-layer-project-v2' && document.version === 2
  if (!isV1 && !isV2) {
    if (document.format === 'ucode-layer-project-v1' || document.format === 'ucode-layer-project-v2') {
      throw new Error('Unsupported layer project version')
    }
    throw new Error('Unsupported layer project format')
  }
  if (!Number.isInteger(document.cols) || !Number.isInteger(document.rows) ||
      !document.cols || !document.rows || !Array.isArray(document.layers)) {
    throw new Error('Invalid layer project dimensions or layers')
  }
  const cellsPerLayer = document.cols * document.rows
  // Oversized check precedes payload checks so a hostile header is
  // rejected by its stated dimensions even with no layer payload.
  if (cellsPerLayer > MAX_LAYER_PROJECT_CELLS) {
    throw new Error(`Layer project exceeds ${MAX_LAYER_PROJECT_CELLS} cell limit`)
  }
  // An empty layer stack is a valid document (a fresh store with no
  // layers yet serializes this way — Sprint 7 CP2 autosave relies on it).
  if (!document.layers.length) {
    return { composer: new LayerComposer({ cols: document.cols, rows: document.rows }), selectedLayerId: null }
  }
  if (cellsPerLayer > MAX_LAYER_PROJECT_CELLS ||
      cellsPerLayer * document.layers.length > MAX_LAYER_PROJECT_CELLS) {
    throw new Error(`Layer project exceeds ${MAX_LAYER_PROJECT_CELLS} cell limit`)
  }
  document.layers.forEach((source, zIndex) => {
    if (!source || typeof source.name !== 'string' || !Array.isArray(source.cells) || source.cells.length !== document.rows) {
      throw new Error(`Invalid layer ${zIndex}`)
    }
    source.cells.forEach((row, rowIndex) => {
      if (!Array.isArray(row) || row.length !== document.cols) {
        throw new Error(`Invalid layer row ${rowIndex}`)
      }
      row.forEach((cell, colIndex) => {
        if (!cell || typeof cell.c !== 'string') {
          throw new Error(`Invalid layer cell ${colIndex},${rowIndex}`)
        }
        const dh = (cell as EncodedGridCell).dh
        if (dh !== undefined && dh !== 'top' && dh !== 'bottom') {
          throw new Error(`Invalid layer cell ${colIndex},${rowIndex}`)
        }
        const dw = (cell as EncodedGridCell).dw
        if (dw !== undefined && dw !== 'left' && dw !== 'right') {
          throw new Error(`Invalid layer cell ${colIndex},${rowIndex}`)
        }
        const concealed = (cell as EncodedGridCell).concealed
        if (concealed !== undefined && typeof concealed !== 'boolean') {
          throw new Error(`Invalid layer cell ${colIndex},${rowIndex}`)
        }
      })
    })
  })
  const composer = new LayerComposer()
  const ids: string[] = []
  document.layers.forEach((source, zIndex) => {
    const buffer = createBuffer(document.cols!, document.rows!)
    for (let row = 0; row < document.rows!; row++) {
      for (let col = 0; col < document.cols!; col++) {
        buffer[row][col] = decodeEncodedCell(source.cells[row][col])
      }
    }
    const layer = composer.createLayer({
      name: source.name,
      zIndex,
      visible: source.visible,
      opacity: source.opacity,
      blendMode: source.blendMode,
      locked: source.locked,
      buffer,
    })
    ids.push(layer.id)
  })
  composer.clearHistory()
  composer.markSaved()
  const selectedIndex = Math.max(0, Math.min(ids.length - 1, document.selectedLayer ?? 0))
  return { composer, selectedLayerId: ids[selectedIndex] ?? null }
}
