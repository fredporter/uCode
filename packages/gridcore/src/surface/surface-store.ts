import { cloneBuffer, createBuffer, createBufferCell } from '../buffer/cell'
import { resizeBuffer } from '../buffer/transform'
import { firstGrapheme, GridEditor } from '../editor/GridEditor'
import { LayerComposer, seedBaselineLayers as seedBaselineLayersInComposer } from '../layers/LayerComposer'
import { PixelAnimation } from '../pixel/pixel-animation'
import { createPixelBuffer, setPixel, type PixelBuffer } from '../pixel/pixel-buffer'
import { PixelEditor } from '../pixel/pixel-editor'
import { glyphBitmapToPixelBuffer } from '../pixel/symbol-map'
import type { CharacterCatalogueEntry } from '../characters/catalogue'
import { characterToMosaic, characterToPixels } from '../characters/catalogue'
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
    // Carry the document dimensions into the (initially empty) composer so
    // an empty layer stack serializes with real dims and round-trips
    // (Sprint 7 CP2 autosave autosaves a fresh store before any layer).
    this.layerComposer = new LayerComposer({ cols: this._cols, rows: this._rows })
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
   * Deterministic bitmaps (sprite/BOB stamps, emoji colour atlas, Bedstead
   * 12×20 mono, Terminal 8×8 mono) are integer-scaled and ink-centred via
   * `glyphBitmapToPixelBuffer` (colour indices verbatim for the emoji atlas);
   * `at` offsets the centred cell on the pixel surface. Platform-fallback
   * entries are refused (return false) — never rasterise host-dependent
   * glyphs as if they were deterministic assets. Teletext mosaics are
   * procedural: their 2×3 pattern is rasterised deterministically here.
   */
  sendCharacterToPixel(entry: CharacterCatalogueEntry, at?: { x: number; y: number }): boolean {
    const mosaic = characterToMosaic(entry)
    const bitmap = characterToPixels(entry)
    if (!bitmap && !mosaic) return false
    const base = this.pixelEditor.buffer
    const merged: PixelBuffer = new Uint8Array(base)
    const ink = this.pixelEditor.getColor() || 7
    // Centred cell at (at ?? centre-of-surface), sized to the pixel surface.
    const cellX = at?.x ?? Math.floor(this.pixelWidth / 2)
    const cellY = at?.y ?? Math.floor(this.pixelHeight / 2)
    const stampCell = (cell: PixelBuffer) => {
      for (let y = 0; y < this.pixelHeight; y++) {
        for (let x = 0; x < this.pixelWidth; x++) {
          const value = cell[y * this.pixelWidth + x]
          if (value !== 0) setPixel(merged, cellX + x - Math.floor(this.pixelWidth / 2), cellY + y - Math.floor(this.pixelHeight / 2), value, this.pixelWidth, this.pixelHeight)
        }
      }
    }
    if (bitmap?.color) {
      // Colour indices verbatim; same integer-scale/centre placement as
      // glyphBitmapToPixelBuffer, applied per source pixel.
      const scale = Math.max(1, Math.min(Math.floor(this.pixelWidth / bitmap.width), Math.floor(this.pixelHeight / bitmap.height)))
      let minX = bitmap.width, minY = bitmap.height, maxX = -1, maxY = -1
      for (let y = 0; y < bitmap.height; y++) for (let x = 0; x < bitmap.width; x++) {
        if (Number(bitmap.pixels[y * bitmap.width + x] ?? 0) === 0) continue
        minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y)
      }
      if (maxX >= minX) {
        const ox = cellX - Math.floor(((maxX - minX + 1) * scale) / 2)
        const oy = cellY - Math.floor(((maxY - minY + 1) * scale) / 2)
        for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
          const value = Number(bitmap.pixels[y * bitmap.width + x] ?? 0)
          if (value === 0) continue
          for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
            setPixel(merged, ox + (x - minX) * scale + dx, oy + (y - minY) * scale + dy, value, this.pixelWidth, this.pixelHeight)
          }
        }
      }
    } else if (bitmap) {
      const mono = new Uint8Array(bitmap.width * bitmap.height)
      for (let i = 0; i < mono.length; i++) mono[i] = bitmap.pixels[i] ? 1 : 0
      stampCell(glyphBitmapToPixelBuffer(mono, bitmap.width, bitmap.height, ink, this.pixelWidth, this.pixelHeight))
    } else if (mosaic) {
      const mono = new Uint8Array(2 * 3)
      for (let bit = 0; bit < 6; bit++) mono[bit] = (mosaic.bits >> bit) & 1 ? 1 : 0
      stampCell(glyphBitmapToPixelBuffer(mono, 2, 3, ink, this.pixelWidth, this.pixelHeight))
    }
    this.pixelEditor.replace(merged)
    return true
  }

  /** Stamp a catalogue glyph into the Grid editor (grapheme-safe, lossless). */
  stampCharacterToGrid(entry: CharacterCatalogueEntry, x: number, y: number): boolean {
    const mosaic = characterToMosaic(entry)
    if (mosaic && entry.kind === 'teletext-mosaic') {
      this.gridEditor.placeCharacter(x, y, entry.preview)
      const cell = this.gridEditor.getCell(x, y)
      if (cell) this.gridEditor.replace(this.gridEditor.buffer.map((row, ry) => row.map((c, rx) => (rx === x && ry === y ? { ...c, mosaic: true } : c))))
      return true
    }
    const bitmap = characterToPixels(entry)
    if (bitmap && (entry.kind === 'sprite' || entry.kind === 'bob')) {
      // Multi-cell pixel stamp: each source pixel becomes a solid-colour cell
      // (existing pixel→grid conversion), transparent pixels untouched.
      const w = bitmap.width
      const h = bitmap.height
      const stamp: import('../buffer/cell').GridBuffer = []
      for (let sy = 0; sy < h; sy++) {
        const row: import('../buffer/cell').GridBuffer[number] = []
        for (let sx = 0; sx < w; sx++) {
          const on = bitmap.color ? Number(bitmap.pixels[sy * w + sx] ?? 0) !== 0 : Boolean(bitmap.pixels[sy * w + sx])
          row.push(on ? createBufferCell(' ', bitmap.color ? Number(bitmap.pixels[sy * w + sx]) : 7, bitmap.color ? Number(bitmap.pixels[sy * w + sx]) : 7) : createBufferCell(' ', 0, 0))
        }
        stamp.push(row)
      }
      this.gridEditor.stamp(stamp.filter(row => row.some(c => c.fg !== 0 || c.bg !== 0)).length ? stamp : stamp, x, y)
      return true
    }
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

  /** Create a new layer carrying the catalogue asset (bitmap stamps lossless). */
  createLayerFromCharacter(entry: CharacterCatalogueEntry, name?: string): string | null {
    const buffer = createBuffer(this._cols, this._rows)
    const bitmap = characterToPixels(entry)
    if (bitmap && (entry.kind === 'sprite' || entry.kind === 'bob')) {
      for (let sy = 0; sy < bitmap.height; sy++) for (let sx = 0; sx < bitmap.width; sx++) {
        const on = bitmap.color ? Number(bitmap.pixels[sy * bitmap.width + sx] ?? 0) !== 0 : Boolean(bitmap.pixels[sy * bitmap.width + sx])
        if (!on || !buffer[sy]?.[sx]) continue
        const colour = bitmap.color ? Number(bitmap.pixels[sy * bitmap.width + sx]) : 7
        buffer[sy][sx] = createBufferCell(' ', colour, colour)
      }
    } else {
      const grapheme = firstGrapheme(entry.preview)
      if (!grapheme) return null
      if (buffer[0]?.[0]) {
        buffer[0][0] = createBufferCell(grapheme)
        if (entry.kind === 'teletext-mosaic') buffer[0][0] = { ...buffer[0][0], mosaic: true }
      }
    }
    const layer = this.layerComposer.createLayer({
      name: name ?? entry.label,
      buffer,
    })
    this.setSelectedLayerId(layer.id)
    // BOB handoff: frames become PixelAnimation frames in the Pixel editor.
    if (entry.kind === 'bob' && entry.frames?.length) {
      this.applyBobFramesToPixelAnimation(entry)
    }
    return layer.id
  }

  /** Load BOB frames (mono pixels → editor colour) into the PixelAnimation. */
  private applyBobFramesToPixelAnimation(entry: CharacterCatalogueEntry): void {
    const frames = entry.frames ?? []
    if (!frames.length) return
    const toBuffer = (frame: NonNullable<CharacterCatalogueEntry['frames']>[number]): PixelBuffer => {
      const out = createPixelBuffer(0, this.pixelWidth, this.pixelHeight)
      const mono = new Uint8Array(frame.width * frame.height)
      frame.pixels.forEach((p, i) => { mono[i] = p ? 1 : 0 })
      const cell = glyphBitmapToPixelBuffer(mono, frame.width, frame.height, this.pixelEditor.getColor() || 7, this.pixelWidth, this.pixelHeight)
      out.set(cell)
      return out
    }
    const durations = entry.frameDurationMs ?? []
    this.pixelAnimation.update(toBuffer(frames[0]))
    if (durations[0]) this.pixelAnimation.setDuration(durations[0])
    for (let i = 1; i < frames.length; i++) {
      this.pixelAnimation.add(toBuffer(frames[i]))
      if (durations[i]) this.pixelAnimation.setDuration(durations[i])
    }
    if (frames.length) this.setActivePixelFrame(0)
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
    // Keep an empty restored composer's remembered dims in sync with the
    // document so a subsequent save stays byte-identical.
    if (!this.layerComposer.list().length) {
      this.layerComposer = new LayerComposer({ cols: this._cols, rows: this._rows })
    }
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
