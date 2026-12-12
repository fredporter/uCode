import { cloneBuffer, createBuffer, createBufferCell } from '../buffer/cell'
import { resizeBuffer } from '../buffer/transform'
import { firstGrapheme, GridEditor } from '../editor/GridEditor'
import { LayerComposer, seedBaselineLayers as seedBaselineLayersInComposer } from '../layers/LayerComposer'
import { PixelAnimation } from '../pixel/pixel-animation'
import { createPixelBuffer, setPixel, type PixelBuffer } from '../pixel/pixel-buffer'
import { PixelEditor } from '../pixel/pixel-editor'
import type { CharacterCatalogueEntry } from '../characters/catalogue'
import { characterToPixels } from '../characters/catalogue'
import { deserializeProject, serializeProject, type ProjectDocument } from './project'

export type TabId = 'terminal' | 'teletext' | 'pixel' | 'grid' | 'layer'

export const TABS: TabId[] = ['terminal', 'teletext', 'pixel', 'grid', 'layer']

export interface SurfaceStoreOptions {
  cols?: number
  rows?: number
  pixelWidth?: number
  pixelHeight?: number
  /**
   * Seed the six baseline layer buffers (terrain…entities) at store
   * dimensions on construction. Default false preserves the historic
   * empty composer for hosts that seed their own layers.
   */
  seedBaselineLayers?: boolean
}

/**
 * Shared state store coordinating the five uCode tabs (Terminal, Teletext,
 * Pixel, Grid, Layer). Owns the three editors plus the pixel animation,
 * selected layer and catalogue pick; emits on any editor mutation so hosts
 * re-render from one dirty/save authority (see `ucode-project-v1`).
 */
export class SurfaceStore {
  private _cols: number
  private _rows: number
  private pixelWidth: number
  private pixelHeight: number

  gridEditor: GridEditor
  layerComposer: LayerComposer
  pixelEditor: PixelEditor
  pixelAnimation: PixelAnimation

  private activeTab: TabId = 'terminal'
  private pendingTeletextPage: number | null = null
  private listeners: Set<() => void> = new Set()
  private selectedLayerId: string | null = null
  private cataloguePick: string | null = null
  private suppressPixelSync = false

  constructor(options: SurfaceStoreOptions = {}) {
    this._cols = options.cols ?? 80
    this._rows = options.rows ?? 24
    this.pixelWidth = options.pixelWidth ?? 24
    this.pixelHeight = options.pixelHeight ?? 24
    this.gridEditor = new GridEditor(createBuffer(this._cols, this._rows))
    this.layerComposer = new LayerComposer()
    this.pixelEditor = new PixelEditor(undefined, this.pixelWidth, this.pixelHeight)
    this.pixelAnimation = new PixelAnimation(this.pixelEditor.buffer, this.pixelWidth, this.pixelHeight)
    if (options.seedBaselineLayers) this.seedBaselineLayers()
    this.wireEditors()
  }

  /**
   * Create (or recreate) the six baseline layer buffers at the store's
   * current dimensions, selected on the first one. Returns the layers.
   */
  seedBaselineLayers(): ReturnType<LayerComposer['list']> {
    const created = seedBaselineLayersInComposer(this.layerComposer, this._cols, this._rows)
    this.selectedLayerId = created[0]?.id ?? null
    return created
  }

  get cols(): number { return this._cols }
  get rows(): number { return this._rows }
  get dirty(): boolean {
    return this.gridEditor.dirty || this.pixelEditor.dirty || this.layerComposer.dirty
  }

  private wireEditors(): void {
    this.gridEditor.subscribe(() => this.emit())
    this.layerComposer.subscribe(() => {
      if (this.selectedLayerId && !this.layerComposer.getLayer(this.selectedLayerId)) {
        this.selectedLayerId = this.layerComposer.list()[0]?.id ?? null
      }
      this.emit()
    })
    this.pixelEditor.subscribe(() => {
      if (!this.suppressPixelSync) this.pixelAnimation.update(this.pixelEditor.buffer)
      this.emit()
    })
  }

  getActiveTab(): TabId {
    return this.activeTab
  }

  setActiveTab(tab: TabId): void {
    if (this.activeTab === tab) return
    this.activeTab = tab
    this.emit()
  }

  /** Cross-tab wiring: switch to the teletext tab with a pending page. */
  navigateToTeletext(page: number): void {
    this.pendingTeletextPage = page
    this.activeTab = 'teletext'
    this.emit()
  }

  /** Consume (and clear) the pending teletext page, if any. */
  consumeTeletextPage(): number | null {
    const page = this.pendingTeletextPage
    this.pendingTeletextPage = null
    return page
  }

  getSelectedLayerId(): string | null {
    return this.selectedLayerId
  }

  setSelectedLayerId(id: string | null): void {
    if (this.selectedLayerId === id) return
    this.selectedLayerId = id
    this.emit()
  }

  getCataloguePick(): string | null {
    return this.cataloguePick
  }

  setCataloguePick(id: string | null): void {
    if (this.cataloguePick === id) return
    this.cataloguePick = id
    this.emit()
  }

  /** Switch the pixel animation frame, loading it into the editor. */
  setActivePixelFrame(index: number): void {
    this.pixelAnimation.select(index)
    this.suppressPixelSync = true
    try {
      this.pixelEditor.replace(this.pixelAnimation.current().pixels)
    } finally {
      this.suppressPixelSync = false
    }
    this.emit()
  }

  /**
   * Send a catalogue glyph to the Pixel editor as pixels.
   * Deterministic bitmaps (sprite/BOB stamps, emoji atlas) land verbatim;
   * platform-fallback entries are refused (return false) — never rasterise
   * host-dependent glyphs as if they were deterministic assets.
   */
  sendCharacterToPixel(entry: CharacterCatalogueEntry, at?: { x: number; y: number }): boolean {
    const bitmap = characterToPixels(entry)
    if (!bitmap) return false
    const base = this.pixelEditor.buffer
    const merged: PixelBuffer = new Uint8Array(base)
    const ox = at?.x ?? 0
    const oy = at?.y ?? 0
    for (let y = 0; y < bitmap.height; y++) {
      for (let x = 0; x < bitmap.width; x++) {
        const value = bitmap.color
          ? Number(bitmap.pixels[y * bitmap.width + x] ?? 0)
          : bitmap.pixels[y * bitmap.width + x] ? this.pixelEditor.getColor() || 7 : 0
        setPixel(merged, ox + x, oy + y, value, this.pixelWidth, this.pixelHeight)
      }
    }
    this.pixelEditor.replace(merged)
    return true
  }

  /** Stamp a catalogue glyph into the Grid editor (grapheme-safe). */
  stampCharacterToGrid(entry: CharacterCatalogueEntry, x: number, y: number): boolean {
    const grapheme = firstGrapheme(entry.preview)
    if (!grapheme) return false
    this.gridEditor.placeCharacter(x, y, grapheme)
    return true
  }

  /** Clone one layer buffer at destination coords (fixture copy-region helper). */
  copyLayerRegionToLayer(sourceLayerId: string, destLayerId: string, x: number, y: number, w: number, h: number): boolean {
    const source = this.layerComposer.getLayer(sourceLayerId)
    const dest = this.layerComposer.getLayer(destLayerId)
    if (!source || !dest || dest.locked) return false
    const buffer = cloneBuffer(dest.buffer)
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const sx = x + dx
        const sy = y + dy
        if (sy >= 0 && sy < source.buffer.length && sx >= 0 && sx < source.buffer[sy].length &&
            sy < buffer.length && sx < buffer[sy].length) {
          buffer[sy][sx] = { ...source.buffer[sy][sx] }
        }
      }
    }
    this.layerComposer.setLayerBuffer(destLayerId, buffer)
    return true
  }

  /** Create a new layer whose first cell carries the catalogue glyph. */
  createLayerFromCharacter(entry: CharacterCatalogueEntry, name?: string): string | null {
    const grapheme = firstGrapheme(entry.preview)
    if (!grapheme) return null
    const buffer = createBuffer(this._cols, this._rows)
    if (buffer[0]?.[0]) buffer[0][0] = createBufferCell(grapheme)
    const layer = this.layerComposer.createLayer({
      name: name ?? entry.label,
      buffer,
    })
    this.setSelectedLayerId(layer.id)
    return layer.id
  }

  markAllSaved(): void {
    this.gridEditor.markSaved()
    this.pixelEditor.markSaved()
    this.layerComposer.markSaved()
    this.emit()
  }

  /**
   * Resize the shared document: the grid editor resizes as one undoable
   * transaction and every layer buffer is resized to match (overlap
   * preserved). Selection (store selected layer) is unaffected by size;
   * the grid editor clamps its own region selection. Pixel surface size
   * is independent and unchanged.
   */
  resize(cols: number, rows: number): void {
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1) {
      throw new Error('Project dimensions must be positive integers')
    }
    if (cols === this._cols && rows === this._rows) return
    this._cols = cols
    this._rows = rows
    this.gridEditor.resize(cols, rows)
    for (const layer of this.layerComposer.list()) {
      this.layerComposer.setLayerBuffer(layer.id, resizeBuffer(layer.buffer, cols, rows))
    }
    this.emit()
  }

  serializeProject(): ProjectDocument {
    this.pixelAnimation.update(this.pixelEditor.buffer)
    return serializeProject({
      cols: this._cols,
      rows: this._rows,
      activeTab: this.activeTab,
      selectedLayerId: this.selectedLayerId,
      gridBuffer: this.gridEditor.buffer,
      pixelEditor: { buffer: this.pixelEditor.buffer, width: this.pixelWidth, height: this.pixelHeight },
      animation: this.pixelAnimation,
      layerComposer: this.layerComposer,
    })
  }

  /**
   * Load a `ucode-project-v1` document into the live editors as clean state.
   * Throws on invalid documents without mutating the current state.
   * The store adopts the document's own pixel dimensions (a project saved
   * from a 4×2 pixel surface must reload as 4×2, not the host default).
   */
  loadProject(value: unknown): void {
    const { cols, rows, pixelWidth, pixelHeight, activeTab, restored } = deserializeProject(value)
    this._cols = cols
    this._rows = rows
    this.pixelWidth = pixelWidth
    this.pixelHeight = pixelHeight
    this.gridEditor = new GridEditor(restored.gridBuffer)
    this.pixelEditor = new PixelEditor(restored.pixelBuffer, pixelWidth, pixelHeight)
    // Restored history is not part of the document: start from a clean slate.
    this.pixelEditor.replace(restored.pixelBuffer)
    this.pixelAnimation = restored.animation
    this.pixelAnimation.setSize(pixelWidth, pixelHeight)
    this.pixelAnimation.update(restored.pixelBuffer)
    this.layerComposer = restored.composer
    this.selectedLayerId = restored.selectedLayerId
    this.cataloguePick = null
    if ((TABS as string[]).includes(activeTab)) this.activeTab = activeTab as TabId
    this.wireEditors()
    this.markAllSaved()
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(): void {
    this.listeners.forEach(fn => fn())
  }
}
