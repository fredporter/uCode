import { createBuffer } from '../buffer/cell'
import { GridEditor } from '../editor/GridEditor'
import { LayerComposer } from '../layers/LayerComposer'
import { PixelAnimation } from '../pixel/pixel-animation'
import { createPixelBuffer } from '../pixel/pixel-buffer'
import { PixelEditor } from '../pixel/pixel-editor'
import { deserializeProject, serializeProject, type ProjectDocument } from './project'

export type TabId = 'terminal' | 'teletext' | 'pixel' | 'grid' | 'layer'

export const TABS: TabId[] = ['terminal', 'teletext', 'pixel', 'grid', 'layer']

export interface SurfaceStoreOptions {
  cols?: number
  rows?: number
  pixelWidth?: number
  pixelHeight?: number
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
  private readonly pixelWidth: number
  private readonly pixelHeight: number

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
    this.wireEditors()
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

  markAllSaved(): void {
    this.gridEditor.markSaved()
    this.pixelEditor.markSaved()
    this.layerComposer.markSaved()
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
   */
  loadProject(value: unknown): void {
    const { cols, rows, activeTab, restored } = deserializeProject(value)
    this._cols = cols
    this._rows = rows
    this.gridEditor = new GridEditor(restored.gridBuffer)
    this.layerComposer = restored.composer
    this.pixelEditor = new PixelEditor(restored.pixelBuffer, this.pixelWidth, this.pixelHeight)
    this.pixelAnimation = restored.animation
    this.pixelAnimation.setSize(this.pixelWidth, this.pixelHeight)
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
