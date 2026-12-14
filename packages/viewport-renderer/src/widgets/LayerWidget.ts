import {
  actionFromKey,
  bufferToGrid,
  cursorAccessibleText,
  firstGrapheme,
  liveStatusAttributes,
  type BlendMode,
  type SurfaceStore,
} from '@udos/gridcore'
import { CanvasViewport } from '../canvas/CanvasViewport'
import { attachTouchGestures, sizeControlsForPointer, type TouchGestureBinding } from './touchGestures'

export interface LayerWidgetOptions {
  store: SurfaceStore
  width: number
  height: number
  brush?: string
  fg?: number
  bg?: number
  motionPreference?: 'auto' | 'reduced' | 'no-preference'
  pointerPreference?: 'auto' | 'coarse' | 'fine'
  forcedColors?: 'auto' | 'active' | 'none'
}

const BLEND_MODES: BlendMode[] = ['normal', 'multiply', 'screen', 'overlay']

/**
 * Interactive Layer editor surface: layer list with add/duplicate/delete,
 * rename, visibility/lock toggles, opacity slider, blend selector, merge
 * with the layer above or below, reorder, and pointer painting/flood-fill
 * into the selected unlocked layer (rendered as the composition preview).
 */
export class LayerWidget {
  private root: HTMLDivElement
  private viewport: CanvasViewport
  private listEl: HTMLDivElement
  private statusEl: HTMLSpanElement
  private nameInputEl: HTMLInputElement
  private brush: string
  private fg: number
  private bg: number
  private tool: 'paint' | 'erase' | 'fill' | 'select' = 'paint'
  private dragging = false
  private dragStart: { x: number; y: number } | null = null
  private dirtyEl: HTMLSpanElement
  private undoButton: HTMLButtonElement
  private redoButton: HTMLButtonElement
  private toolButtons = new Map<string, HTMLButtonElement>()
  private labelEl: HTMLSpanElement
  private unsubscribe: () => void
  private cursor = { x: 0, y: 0 }
  private canvasEl: HTMLCanvasElement | null = null
  private keydownHandler: ((event: KeyboardEvent) => void) | null = null
  private touchGestures: TouchGestureBinding | null = null

  constructor(options: LayerWidgetOptions) {
    const { store, width, height } = options
    // Grapheme-safe brush from the start (GridWidget parity): a ZWJ sequence
    // lands as one cell char, never as a split surrogate fragment.
    this.brush = firstGrapheme(options.brush ?? '#') || '#'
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
    const makeToolButton = (label: string, tool: 'paint' | 'erase' | 'fill' | 'select') => {
      const button = makeButton(label, () => { this.tool = tool; this.refresh(store) })
      this.toolButtons.set(label, button)
      return button
    }
    makeToolButton('Paint', 'paint')
    makeToolButton('Erase', 'erase')
    makeToolButton('Fill', 'fill')
    makeToolButton('Select', 'select')
    makeButton('Copy', () => { store.layerComposer.copyLayerRegion(); this.refresh(store) })
    makeButton('Cut', () => { store.layerComposer.cutLayerRegion(); this.refresh(store) })
    makeButton('Paste', () => {
      const id = store.getSelectedLayerId()
      if (id) store.layerComposer.pasteLayerRegion(id, this.cursor.x, this.cursor.y)
      this.refresh(store)
    })
    makeButton('Hit-test layer', () => this.hitTestAtCursor(store))
    makeButton('＋ Layer', () => {
      const layer = store.layerComposer.createLayer({
        name: `Layer ${store.layerComposer.list().length + 1}`,
        cols: store.cols,
        rows: store.rows,
      })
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
      const selected = store.getSelectedLayerId()
      if (selected) {
        const merged = store.layerComposer.mergeLayerWith(selected, 'down')
        if (merged) store.setSelectedLayerId(merged.id)
      }
      this.refresh(store)
    })
    makeButton('Merge up', () => {
      const selected = store.getSelectedLayerId()
      if (selected) {
        const merged = store.layerComposer.mergeLayerWith(selected, 'up')
        if (merged) store.setSelectedLayerId(merged.id)
      }
      this.refresh(store)
    })
    makeButton('Move up', () => this.moveSelected(store, 1))
    makeButton('Move down', () => this.moveSelected(store, -1))
    this.undoButton = makeButton('Undo', () => store.layerComposer.undo())
    this.redoButton = makeButton('Redo', () => store.layerComposer.redo())
    makeButton('Zoom +', () => this.viewport.setZoom(this.viewport.getZoom() * 1.25))
    makeButton('Zoom −', () => this.viewport.setZoom(this.viewport.getZoom() / 1.25))
    makeButton('Gridlines', () => this.viewport.setShowGridlines(!this.viewport.getShowGridlines()))
    const sizeInput = document.createElement('input')
    sizeInput.placeholder = 'Cols×Rows e.g. 10x5'
    sizeInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return
      event.stopPropagation()
      const match = sizeInput.value.trim().match(/^(\d+)\s*[×x]\s*(\d+)$/)
      if (!match) { sizeInput.value = ''; return }
      store.resize(Number(match[1]), Number(match[2]))
      sizeInput.value = ''
    })
    toolbar.appendChild(sizeInput)
    // Rename the selected layer: Enter applies (the composer trims and
    // refuses blank/locked renames with no history entry).
    const nameInput = document.createElement('input')
    nameInput.placeholder = 'Layer name'
    nameInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return
      event.stopPropagation()
      const id = store.getSelectedLayerId()
      if (id) store.layerComposer.renameLayer(id, nameInput.value)
      nameInput.value = ''
      this.refresh(store)
    })
    toolbar.appendChild(nameInput)
    this.nameInputEl = nameInput
    // Foreground swatches (MODE7 0–7, PixelWidget/GridWidget parity): clicking
    // one sets the paint foreground and re-arms the paint tool.
    const colourRow = document.createElement('div')
    colourRow.style.display = 'flex'
    colourRow.style.gap = '2px'
    for (let colour = 0; colour < 8; colour++) {
      const swatch = document.createElement('button')
      swatch.textContent = String(colour)
      swatch.setAttribute('aria-label', `Colour ${colour}`)
      swatch.addEventListener('click', () => {
        this.fg = colour
        this.tool = 'paint'
      })
      colourRow.appendChild(swatch)
    }
    this.root.appendChild(colourRow)
    this.dirtyEl = document.createElement('span')
    this.dirtyEl.setAttribute('data-role', 'dirty')
    toolbar.appendChild(this.dirtyEl)
    this.labelEl = document.createElement('span')
    toolbar.appendChild(this.labelEl)
    this.statusEl = document.createElement('span')
    const attrs = liveStatusAttributes(); this.statusEl.setAttribute('role', attrs.role); this.statusEl.setAttribute('aria-live', attrs['aria-live']); this.statusEl.setAttribute('aria-atomic', attrs['aria-atomic'])
    toolbar.appendChild(this.statusEl)
    this.listEl = document.createElement('div')
    this.listEl.style.display = 'flex'
    this.listEl.style.flexDirection = 'column'
    this.listEl.style.gap = '2px'
    this.root.appendChild(this.listEl)
    this.viewport = new CanvasViewport({
      width, height, zoom: 1, borderMode: 2, displayMode: 'teletext',
      palette: 'teletext', font: 'teletext50', showGridlines: true,
      motionPreference: options.motionPreference,
      pointerPreference: options.pointerPreference,
      forcedColors: options.forcedColors,
    })
    sizeControlsForPointer(
      (typeof this.root.querySelectorAll === 'function' ? Array.from(this.root.querySelectorAll('button, input, select')) : []),
      this.viewport.isCoarsePointer(),
    )
    const canvas = this.viewport.getElement()
    canvas.style.touchAction = 'none'
    canvas.tabIndex = 0
    canvas.setAttribute('aria-label', 'Layer editor canvas. Arrow keys move the cursor, Enter paints the selected layer, Delete erases, Ctrl+Z undoes.')
    this.canvasEl = canvas
    this.root.appendChild(canvas)
    this.wirePointer(store, canvas)
    this.wireKeyboard(store, canvas)
    this.unsubscribe = store.subscribe(() => this.refresh(store))
    this.refresh(store)
  }

  /** Keyboard cursor editing into the selected layer, via the shared GridAction vocabulary. */
  private wireKeyboard(store: SurfaceStore, canvas: HTMLCanvasElement): void {
    this.keydownHandler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const tag = target?.tagName ?? ''
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const action = actionFromKey(event)
      if (!action) return
      const composer = store.layerComposer
      const clampCursor = () => {
        const { cols, rows } = composer.composeSize()
        this.cursor.x = Math.max(0, Math.min(Math.max(0, cols - 1), this.cursor.x))
        this.cursor.y = Math.max(0, Math.min(Math.max(0, rows - 1), this.cursor.y))
      }
      clampCursor()
      if (action.action.type === 'move') {
        const amount = action.action.amount ?? 1
        if (action.action.direction === 'up') this.cursor.y -= amount
        else if (action.action.direction === 'down') this.cursor.y += amount
        else if (action.action.direction === 'left') this.cursor.x -= amount
        else this.cursor.x += amount
        clampCursor()
        canvas.setAttribute('aria-label', cursorAccessibleText('Layer', this.cursor.x, this.cursor.y))
        this.statusEl.textContent = cursorAccessibleText('Layer', this.cursor.x, this.cursor.y)
        event.preventDefault()
      } else if (action.action.type === 'activate') {
        this.applyToolAtCursor(store)
        event.preventDefault()
      } else if (action.action.type === 'erase') {
        if (this.tool === 'select') composer.clearLayerSelectionRegion()
        else {
          const id = store.getSelectedLayerId()
          if (id) composer.setLayerCell(id, this.cursor.x, this.cursor.y, { char: ' ', fg: 7, bg: 0 })
        }
        event.preventDefault()
      } else if (action.action.type === 'undo') {
        composer.undo()
        event.preventDefault()
      } else if (action.action.type === 'redo') {
        composer.redo()
        event.preventDefault()
      } else if (action.action.type === 'copy') {
        composer.copyLayerRegion()
        event.preventDefault()
      } else if (action.action.type === 'cut') {
        composer.cutLayerRegion()
        event.preventDefault()
      } else if (action.action.type === 'paste') {
        const id = store.getSelectedLayerId()
        if (id) composer.pasteLayerRegion(id, this.cursor.x, this.cursor.y)
        event.preventDefault()
      } else if (action.action.type === 'zoom') {
        this.viewport.setZoom(this.viewport.getZoom() * (1 + action.action.delta))
        event.preventDefault()
      }
    }
    canvas.addEventListener('keydown', this.keydownHandler)
  }

  private applyToolAtCursor(store: SurfaceStore): void {
    const id = store.getSelectedLayerId()
    if (!id) return
    const { x, y } = this.cursor
    if (this.tool === 'select') store.layerComposer.selectLayerRegion(id, { x, y, w: 1, h: 1 })
    else if (this.tool === 'erase') store.layerComposer.setLayerCell(id, x, y, { char: ' ', fg: 7, bg: 0 })
    else if (this.tool === 'fill') store.layerComposer.floodFillLayer(id, x, y, { char: this.brush, fg: this.fg, bg: this.bg })
    else store.layerComposer.setLayerCell(id, x, y, { char: firstGrapheme(this.brush) || '#', fg: this.fg, bg: this.bg })
  }

  /** Per-layer hit test at the keyboard cursor: select the topmost inked layer and report it. */
  private hitTestAtCursor(store: SurfaceStore): void {
    const hit = store.layerComposer.hitTestLayer(this.cursor.x, this.cursor.y)
    if (hit) {
      store.setSelectedLayerId(hit.id)
      this.statusEl.textContent = `Hit: ${hit.name} at ${this.cursor.x},${this.cursor.y}`
    } else {
      this.statusEl.textContent = `No layer at ${this.cursor.x},${this.cursor.y}`
    }
    this.refresh(store)
  }

  /** Current keyboard cursor (clamped to the composed layer size). */
  getCursor(): { x: number; y: number } {
    return { ...this.cursor }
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
    // F3 CP4: bind two-finger pinch/pan FIRST so its pointer count is current
    // when the draw handlers below run. A second finger suspends the stroke.
    this.touchGestures = attachTouchGestures(canvas, this.viewport, () => {
      this.dragging = false
      this.dragStart = null
      store.layerComposer.endStroke()
    })
    const cellOf = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      return this.viewport.pointToCell(event.clientX - rect.left, event.clientY - rect.top)
    }
    const apply = (event: PointerEvent) => {
      const id = store.getSelectedLayerId()
      if (!id) return
      const cell = cellOf(event)
      if (!cell) return
      if (this.tool === 'select') {
        if (this.dragStart) {
          store.layerComposer.selectLayerRegion(id, {
            x: Math.min(this.dragStart.x, cell.x),
            y: Math.min(this.dragStart.y, cell.y),
            w: Math.abs(cell.x - this.dragStart.x) + 1,
            h: Math.abs(cell.y - this.dragStart.y) + 1,
          })
        } else {
          store.layerComposer.selectLayerRegion(id, { x: cell.x, y: cell.y, w: 1, h: 1 })
        }
      }
      else if (this.tool === 'erase') store.layerComposer.setLayerCell(id, cell.x, cell.y, { char: ' ', fg: 7, bg: 0 })
      else if (this.tool === 'fill') store.layerComposer.floodFillLayer(id, cell.x, cell.y, { char: this.brush, fg: this.fg, bg: this.bg })
      else store.layerComposer.setLayerCell(id, cell.x, cell.y, { char: this.brush, fg: this.fg, bg: this.bg })
      this.refresh(store)
    }
    canvas.addEventListener('pointerdown', (event) => {
      if ((this.touchGestures?.pointerCount() ?? 0) > 1) return
      this.dragging = true
      const cell = cellOf(event)
      this.dragStart = cell ?? null
      store.layerComposer.beginStroke()
      canvas.setPointerCapture?.(event.pointerId)
      apply(event)
    })
    canvas.addEventListener('pointermove', (event) => {
      if (!this.dragging) return
      if ((this.touchGestures?.pointerCount() ?? 0) > 1) return
      apply(event)
    })
    canvas.addEventListener('pointerup', () => { this.dragging = false; this.dragStart = null; store.layerComposer.endStroke(); this.refresh(store) })
    canvas.addEventListener('pointercancel', () => { this.dragging = false; this.dragStart = null; store.layerComposer.endStroke(); this.refresh(store) })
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
    select.setAttribute('aria-label', `Select layer ${layer.name}`)
    select.setAttribute('aria-pressed', store.getSelectedLayerId() === layer.id ? 'true' : 'false')
    select.addEventListener('click', () => store.setSelectedLayerId(layer.id))
    row.appendChild(select)
    const visibility = document.createElement('button')
    visibility.textContent = layer.visible ? '👁' : '—'
    visibility.setAttribute('aria-label', `${layer.visible ? 'Hide' : 'Show'} layer ${layer.name}`)
    visibility.setAttribute('aria-pressed', layer.visible ? 'true' : 'false')
    visibility.addEventListener('click', () => store.layerComposer.setLayerVisibility(layer.id, !layer.visible))
    row.appendChild(visibility)
    const lock = document.createElement('button')
    lock.textContent = layer.locked ? '🔒' : '🔓'
    lock.setAttribute('aria-label', `${layer.locked ? 'Unlock' : 'Lock'} layer ${layer.name}`)
    lock.setAttribute('aria-pressed', layer.locked ? 'true' : 'false')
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

  /** True while the two-finger pinch/pan gesture is active (F3 CP4). */
  isTouchGesturing(): boolean { return this.touchGestures?.isGesturing() ?? false }

  /** True when this widget's viewport resolves reduced motion (F5). */
  isReducedMotion(): boolean { return this.viewport.isReducedMotion() }

  /** Current live-status text (F5). */
  getStatusText(): string { return this.statusEl.textContent }

  /** Current paint foreground (0–7), as set by the colour swatches. */
  getForeground(): number { return this.fg }

  /** Layer-name input (widget tests reach it by placeholder). */
  getNameInput(): HTMLInputElement { return this.nameInputEl }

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
    const selection = store.layerComposer.getLayerSelection()
    const dirty = store.layerComposer.dirty
    ;(this.undoButton as unknown as { disabled: boolean }).disabled = !store.layerComposer.canUndo
    ;(this.redoButton as unknown as { disabled: boolean }).disabled = !store.layerComposer.canRedo
    this.dirtyEl.textContent = dirty ? '● modified' : 'saved'
    this.labelEl.textContent = selectedLayer
      ? `${selectedLayer.name}${selectedLayer.locked ? ' (locked)' : ''}${selection && selection.layerId === selected ? ` · selection ${selection.w}×${selection.h} at ${selection.x},${selection.y}` : ''}`
      : 'No layer selected'
    this.statusEl.textContent = this.labelEl.textContent
    for (const [label, button] of this.toolButtons) {
      const active = (label === 'Paint' && this.tool === 'paint')
        || (label === 'Erase' && this.tool === 'erase')
        || (label === 'Fill' && this.tool === 'fill')
        || (label === 'Select' && this.tool === 'select')
      button.setAttribute('aria-pressed', active ? 'true' : 'false')
      button.style.fontWeight = active ? 'bold' : 'normal'
    }
    const composed = store.layerComposer.compose()
    const { cols, rows } = store.layerComposer.composeSize()
    void cols; void rows
    const sel = selection && selection.layerId === selected ? selection : null
    // Set the overlay before render so it draws in the same pass.
    this.viewport.setFocusRect(sel
      ? { x: sel.x * 3, y: sel.y * 5, width: sel.w * 3, height: sel.h * 5 }
      : { x: this.cursor.x * 3, y: this.cursor.y * 5, width: 3, height: 5 })
    this.viewport.render(bufferToGrid(composed.length ? composed : store.gridEditor.buffer))
  }

  getElement(): HTMLDivElement {
    return this.root
  }

  getViewport(): CanvasViewport {
    return this.viewport
  }

  destroy(): void {
    this.touchGestures?.detach()
    this.touchGestures = null
    this.unsubscribe()
    if (this.canvasEl && this.keydownHandler) {
      this.canvasEl.removeEventListener('keydown', this.keydownHandler)
      this.keydownHandler = null
    }
    this.viewport.destroy()
    this.root.remove()
  }
}
