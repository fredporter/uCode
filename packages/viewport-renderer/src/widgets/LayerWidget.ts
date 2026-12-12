import {
  bufferToGrid,
  type BlendMode,
  type SurfaceStore,
} from '@udos/gridcore'
import { CanvasViewport } from '../canvas/CanvasViewport'

export interface LayerWidgetOptions {
  store: SurfaceStore
  width: number
  height: number
  brush?: string
  fg?: number
  bg?: number
}

const BLEND_MODES: BlendMode[] = ['normal', 'multiply', 'screen', 'overlay']

/**
 * Interactive Layer editor surface: layer list with add/duplicate/delete,
 * visibility/lock toggles, opacity slider, blend selector, merge with the
 * layer above, reorder, and pointer painting into the selected unlocked
 * layer (rendered as the composition preview).
 */
export class LayerWidget {
  private root: HTMLDivElement
  private viewport: CanvasViewport
  private listEl: HTMLDivElement
  private statusEl: HTMLSpanElement
  private brush: string
  private fg: number
  private bg: number
  private tool: 'paint' | 'erase' = 'paint'
  private dragging = false
  private unsubscribe: () => void

  constructor(options: LayerWidgetOptions) {
    const { store, width, height } = options
    this.brush = options.brush ?? '#'
    this.fg = options.fg ?? 7
    this.bg = options.bg ?? 0
    this.root = document.createElement('div')
    this.root.style.display = 'flex'
    this.root.style.flexDirection = 'column'
    this.root.style.gap = '4px'
    const toolbar = document.createElement('div')
    toolbar.style.display = 'flex'
    toolbar.style.gap = '4px'
    toolbar.style.flexWrap = 'wrap'
    this.root.appendChild(toolbar)
    const makeButton = (label: string, onClick: () => void) => {
      const button = document.createElement('button')
      button.textContent = label
      button.addEventListener('click', onClick)
      toolbar.appendChild(button)
      return button
    }
    makeButton('Paint', () => { this.tool = 'paint' })
    makeButton('Erase', () => { this.tool = 'erase' })
    makeButton('＋ Layer', () => {
      const layer = store.layerComposer.createLayer({ name: `Layer ${store.layerComposer.list().length + 1}` })
      store.setSelectedLayerId(layer.id)
      this.refresh(store)
    })
    makeButton('Duplicate', () => {
      const id = store.getSelectedLayerId()
      if (id) {
        const copy = store.layerComposer.duplicateLayer(id)
        if (copy) store.setSelectedLayerId(copy.id)
      }
      this.refresh(store)
    })
    makeButton('Delete layer', () => {
      const id = store.getSelectedLayerId()
      if (id) store.layerComposer.deleteLayer(id)
      this.refresh(store)
    })
    makeButton('Merge down', () => {
      const layers = store.layerComposer.list()
      const selected = store.getSelectedLayerId()
      const index = layers.findIndex(layer => layer.id === selected)
      if (index > 0 && selected) {
        const merged = store.layerComposer.mergeLayers(layers[index - 1].id, selected)
        if (merged) store.setSelectedLayerId(merged.id)
      }
      this.refresh(store)
    })
    makeButton('Move up', () => this.moveSelected(store, 1))
    makeButton('Move down', () => this.moveSelected(store, -1))
    makeButton('Undo', () => store.layerComposer.undo())
    makeButton('Redo', () => store.layerComposer.redo())
    makeButton('Zoom +', () => this.viewport.setZoom(this.viewport.getZoom() * 1.25))
    makeButton('Zoom −', () => this.viewport.setZoom(this.viewport.getZoom() / 1.25))
    makeButton('Gridlines', () => this.viewport.setShowGridlines(!this.viewport.getShowGridlines()))
    this.statusEl = document.createElement('span')
    toolbar.appendChild(this.statusEl)
    this.listEl = document.createElement('div')
    this.listEl.style.display = 'flex'
    this.listEl.style.flexDirection = 'column'
    this.listEl.style.gap = '2px'
    this.root.appendChild(this.listEl)
    this.viewport = new CanvasViewport({
      width, height, zoom: 1, borderMode: 2, displayMode: 'teletext',
      palette: 'teletext', font: 'teletext50', showGridlines: true,
    })
    const canvas = this.viewport.getElement()
    canvas.style.touchAction = 'none'
    this.root.appendChild(canvas)
    this.wirePointer(store, canvas)
    this.unsubscribe = store.subscribe(() => this.refresh(store))
    this.refresh(store)
  }

  private moveSelected(store: SurfaceStore, delta: number): void {
    const layers = store.layerComposer.list()
    const selected = store.getSelectedLayerId()
    const index = layers.findIndex(layer => layer.id === selected)
    if (index === -1) return
    store.layerComposer.reorderLayer(selected!, Math.max(0, Math.min(layers.length - 1, index + delta)))
    this.refresh(store)
  }

  private wirePointer(store: SurfaceStore, canvas: HTMLCanvasElement): void {
    const cellOf = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      return this.viewport.pointToCell(event.clientX - rect.left, event.clientY - rect.top)
    }
    const apply = (event: PointerEvent) => {
      const id = store.getSelectedLayerId()
      if (!id) return
      const cell = cellOf(event)
      if (!cell) return
      if (this.tool === 'erase') store.layerComposer.setLayerCell(id, cell.x, cell.y, { char: ' ', fg: 7, bg: 0 })
      else store.layerComposer.setLayerCell(id, cell.x, cell.y, { char: this.brush, fg: this.fg, bg: this.bg })
    }
    canvas.addEventListener('pointerdown', (event) => {
      this.dragging = true
      store.layerComposer.beginStroke()
      canvas.setPointerCapture?.(event.pointerId)
      apply(event)
    })
    canvas.addEventListener('pointermove', (event) => { if (this.dragging) apply(event) })
    canvas.addEventListener('pointerup', () => { this.dragging = false; store.layerComposer.endStroke() })
    canvas.addEventListener('pointercancel', () => { this.dragging = false; store.layerComposer.endStroke() })
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault()
      const rect = canvas.getBoundingClientRect()
      this.viewport.setZoom(
        this.viewport.getZoom() * (event.deltaY < 0 ? 1.1 : 1 / 1.1),
        { x: event.clientX - rect.left, y: event.clientY - rect.top },
      )
    }, { passive: false })
  }

  private buildLayerRow(store: SurfaceStore, layer: ReturnType<SurfaceStore['layerComposer']['list']>[number]): HTMLDivElement {
    const row = document.createElement('div')
    row.style.display = 'flex'
    row.style.gap = '4px'
    row.style.alignItems = 'center'
    const select = document.createElement('button')
    select.textContent = `${layer.name}${store.getSelectedLayerId() === layer.id ? ' ●' : ' ○'}`
    select.addEventListener('click', () => store.setSelectedLayerId(layer.id))
    row.appendChild(select)
    const visibility = document.createElement('button')
    visibility.textContent = layer.visible ? '👁' : '—'
    visibility.addEventListener('click', () => store.layerComposer.setLayerVisibility(layer.id, !layer.visible))
    row.appendChild(visibility)
    const lock = document.createElement('button')
    lock.textContent = layer.locked ? '🔒' : '🔓'
    lock.addEventListener('click', () => {
      if (layer.locked) store.layerComposer.unlockLayer(layer.id)
      else store.layerComposer.lockLayer(layer.id)
    })
    row.appendChild(lock)
    const opacity = document.createElement('input')
    opacity.type = 'range'
    opacity.min = '0'
    opacity.max = '1'
    opacity.step = '0.05'
    opacity.value = String(layer.opacity)
    opacity.addEventListener('input', () => store.layerComposer.setLayerOpacity(layer.id, Number(opacity.value)))
    row.appendChild(opacity)
    const blend = document.createElement('select')
    for (const mode of BLEND_MODES) {
      const option = document.createElement('option')
      option.value = mode
      option.textContent = mode
      if (mode === layer.blendMode) option.selected = true
      blend.appendChild(option)
    }
    blend.addEventListener('change', () => store.layerComposer.setLayerBlendMode(layer.id, blend.value as BlendMode))
    row.appendChild(blend)
    return row
  }

  refresh(store: SurfaceStore): void {
    const layers = store.layerComposer.list()
    this.listEl.innerHTML = ''
    if (layers.length === 0) {
      const empty = document.createElement('div')
      empty.textContent = 'No layers — use ＋ Layer to add one.'
      this.listEl.appendChild(empty)
    }
    for (const layer of [...layers].reverse()) this.listEl.appendChild(this.buildLayerRow(store, layer))
    const selected = store.getSelectedLayerId()
    const selectedLayer = layers.find(layer => layer.id === selected)
    this.statusEl.textContent = selectedLayer
      ? `${selectedLayer.name}${selectedLayer.locked ? ' (locked)' : ''}`
      : 'No layer selected'
    const composed = store.layerComposer.compose()
    const { cols, rows } = store.layerComposer.composeSize()
    this.viewport.render(bufferToGrid(composed.length ? composed : store.gridEditor.buffer))
    void cols; void rows
  }

  getElement(): HTMLDivElement {
    return this.root
  }

  getViewport(): CanvasViewport {
    return this.viewport
  }

  destroy(): void {
    this.unsubscribe()
    this.viewport.destroy()
    this.root.remove()
  }
}
