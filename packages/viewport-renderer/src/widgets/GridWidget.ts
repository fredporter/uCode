import { actionFromKey, bufferToGrid, cursorAccessibleText, firstGrapheme, liveStatusAttributes, segmentGraphemes, type SurfaceStore } from '@udos/gridcore'
import { CanvasViewport } from '../canvas/CanvasViewport'

export interface GridWidgetOptions {
  store: SurfaceStore
  width: number
  height: number
  /** Initial brush character (default '#'). */
  brush?: string
  fg?: number
  bg?: number
  motionPreference?: 'auto' | 'reduced' | 'no-preference'
}

/**
 * Interactive Grid editor surface: pointer place/erase/select-drag, line
 * tool, fill, text entry, clipboard ops, zoom/pan/gridlines. All edits flow
 * through the shared SurfaceStore's GridEditor. `applyGridAction` is the
 * shared GridAction entry point (pan/zoom/drag) used by TabHost.
 */
export class GridWidget {
  private root: HTMLDivElement
  private viewport: CanvasViewport
  private brush: string
  private fg: number
  private bg: number
  private tool: 'place' | 'erase' | 'line' | 'fill' | 'select' = 'place'
  private dragStart: { x: number; y: number } | null = null
  private dragging = false
  private lineStart: { x: number; y: number } | null = null
  private unsubscribe: () => void
  private cursor = { x: 0, y: 0 }
  private canvasEl: HTMLCanvasElement | null = null
  private keydownHandler: ((event: KeyboardEvent) => void) | null = null
  private statusEl: HTMLSpanElement
  private textInputRef: HTMLInputElement | null = null
  private sizeInputRef: HTMLInputElement | null = null

  constructor(options: GridWidgetOptions) {
    const { store, width, height } = options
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
    makeButton('Place', () => { this.tool = 'place' })
    makeButton('Erase', () => { this.tool = 'erase' })
    makeButton('Line', () => { this.tool = 'line' })
    makeButton('Fill', () => { this.tool = 'fill' })
    makeButton('Select', () => { this.tool = 'select' })
    makeButton('Copy', () => store.gridEditor.copy())
    makeButton('Cut', () => store.gridEditor.cut())
    makeButton('Paste', () => store.gridEditor.paste(this.cursor.x, this.cursor.y))
    makeButton('Undo', () => store.gridEditor.undo())
    makeButton('Redo', () => store.gridEditor.redo())
    makeButton('Zoom +', () => this.viewport.setZoom(this.viewport.getZoom() * 1.25))
    makeButton('Zoom −', () => this.viewport.setZoom(this.viewport.getZoom() / 1.25))
    makeButton('Gridlines', () => this.viewport.setShowGridlines(!this.viewport.getShowGridlines()))
    const sizeInput = document.createElement('input')
    this.sizeInputRef = sizeInput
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
    const textInput = document.createElement('input')
    textInput.placeholder = 'Type text, Enter places at cursor'
    textInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return
      event.stopPropagation()
      store.gridEditor.placeText(this.cursor.x, this.cursor.y, textInput.value, this.fg, this.bg)
      textInput.value = ''
    })
    this.textInputRef = textInput
    toolbar.appendChild(textInput)
    this.statusEl = document.createElement('span')
    const attrs = liveStatusAttributes(); this.statusEl.setAttribute('role', attrs.role); this.statusEl.setAttribute('aria-live', attrs['aria-live']); this.statusEl.setAttribute('aria-atomic', attrs['aria-atomic'])
    toolbar.appendChild(this.statusEl)
    this.viewport = new CanvasViewport({
      width, height, zoom: 1, borderMode: 2, displayMode: 'teletext',
      palette: 'teletext', font: 'teletext50', showGridlines: true,
      motionPreference: options.motionPreference,
    })
    const canvas = this.viewport.getElement()
    canvas.style.touchAction = 'none'
    canvas.tabIndex = 0
    canvas.setAttribute('aria-label', 'Grid editor canvas. Arrow keys move the cursor, typing places a grapheme, Delete erases, Ctrl+Z undoes.')
    this.canvasEl = canvas
    this.root.appendChild(canvas)
    this.wirePointer(store, canvas)
    this.wireKeyboard(store, canvas)
    this.unsubscribe = store.subscribe(() => this.refresh(store))
    this.refresh(store)
  }

  /** Keyboard cursor editing, routed through the shared GridAction vocabulary. */
  private wireKeyboard(store: SurfaceStore, canvas: HTMLCanvasElement): void {
    this.keydownHandler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target === this.textInputRef || target === this.sizeInputRef) return
      const tag = target?.tagName ?? ''
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const action = actionFromKey(event)
      if (!action) return
      const editor = store.gridEditor
      const clampCursor = () => {
        this.cursor.x = Math.max(0, Math.min(Math.max(0, editor.cols - 1), this.cursor.x))
        this.cursor.y = Math.max(0, Math.min(Math.max(0, editor.rows - 1), this.cursor.y))
      }
      clampCursor()
      if (action.action.type === 'move') {
        const amount = action.action.amount ?? 1
        if (action.action.direction === 'up') this.cursor.y -= amount
        else if (action.action.direction === 'down') this.cursor.y += amount
        else if (action.action.direction === 'left') this.cursor.x -= amount
        else this.cursor.x += amount
        clampCursor()
        canvas.setAttribute('aria-label', cursorAccessibleText('Grid', this.cursor.x, this.cursor.y))
        this.statusEl.textContent = cursorAccessibleText('Grid', this.cursor.x, this.cursor.y)
        event.preventDefault()
      } else if (action.action.type === 'activate') {
        this.applyToolAtCursor(store)
        event.preventDefault()
      } else if (action.action.type === 'erase') {
        if (this.tool === 'select') editor.clearSelection()
        else editor.clearCell(this.cursor.x, this.cursor.y)
        event.preventDefault()
      } else if (action.action.type === 'undo') {
        editor.undo()
        event.preventDefault()
      } else if (action.action.type === 'redo') {
        editor.redo()
        event.preventDefault()
      } else if (action.action.type === 'copy') {
        editor.copy()
        event.preventDefault()
      } else if (action.action.type === 'cut') {
        editor.cut()
        event.preventDefault()
      } else if (action.action.type === 'paste') {
        editor.paste(this.cursor.x, this.cursor.y)
        event.preventDefault()
      } else if (action.action.type === 'zoom') {
        this.viewport.setZoom(this.viewport.getZoom() * (1 + action.action.delta))
        event.preventDefault()
      } else if (action.action.type === 'input') {
        const grapheme = segmentGraphemes(action.action.text)[0]?.text
        if (grapheme) {
          editor.beginStroke()
          editor.placeCharacter(this.cursor.x, this.cursor.y, grapheme)
          // placeCharacter preserves fg/bg; a typed grapheme uses the brush colours when set.
          if (this.fg !== undefined) editor.setForeground(this.cursor.x, this.cursor.y, this.fg)
          if (this.bg !== undefined) editor.setBackground(this.cursor.x, this.cursor.y, this.bg)
          editor.endStroke()
        }
        event.preventDefault()
      }
    }
    canvas.addEventListener('keydown', this.keydownHandler)
  }

  private applyToolAtCursor(store: SurfaceStore): void {
    const { x, y } = this.cursor
    const editor = store.gridEditor
    if (this.tool === 'erase') editor.clearCell(x, y)
    else if (this.tool === 'fill') editor.floodFill(x, y, { char: this.brush, fg: this.fg, bg: this.bg })
    else if (this.tool === 'select') editor.select(x, y, 1, 1)
    else if (this.tool === 'line') {
      if (this.lineStart) {
        editor.drawLine(this.lineStart.x, this.lineStart.y, x, y, { char: this.brush, fg: this.fg, bg: this.bg })
        this.lineStart = null
      } else {
        this.lineStart = { x, y }
      }
    } else editor.placeCharacter(x, y, this.brush)
  }

  /** Current keyboard cursor (clamped to the grid buffer). */
  getCursor(): { x: number; y: number } {
    return { ...this.cursor }
  }

  private wirePointer(store: SurfaceStore, canvas: HTMLCanvasElement): void {
    const cellOf = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      return this.viewport.pointToCell(event.clientX - rect.left, event.clientY - rect.top)
    }
    canvas.addEventListener('pointerdown', (event) => {
      const cell = cellOf(event)
      if (!cell) return
      this.dragging = true
      store.gridEditor.beginStroke()
      canvas.setPointerCapture?.(event.pointerId)
      if (this.tool === 'select') {
        this.dragStart = cell
        store.gridEditor.select(cell.x, cell.y, 1, 1)
      } else if (this.tool === 'line') {
        this.lineStart = cell
      } else if (this.tool === 'erase') {
        store.gridEditor.clearCell(cell.x, cell.y)
      } else if (this.tool === 'fill') {
        store.gridEditor.floodFill(cell.x, cell.y, { char: this.brush, fg: this.fg, bg: this.bg })
      } else {
        store.gridEditor.placeCharacter(cell.x, cell.y, this.brush)
      }
    })
    canvas.addEventListener('pointermove', (event) => {
      if (!this.dragging) return
      const cell = cellOf(event)
      if (!cell) return
      if (this.tool === 'select' && this.dragStart) {
        store.gridEditor.select(
          Math.min(this.dragStart.x, cell.x),
          Math.min(this.dragStart.y, cell.y),
          Math.abs(cell.x - this.dragStart.x) + 1,
          Math.abs(cell.y - this.dragStart.y) + 1,
        )
      } else if (this.tool === 'place') {
        store.gridEditor.placeCharacter(cell.x, cell.y, this.brush)
      } else if (this.tool === 'erase') {
        store.gridEditor.clearCell(cell.x, cell.y)
      }
    })
    const finish = (event: PointerEvent) => {
      if (this.tool === 'line' && this.lineStart) {
        const cell = cellOf(event)
        if (cell) {
          store.gridEditor.drawLine(this.lineStart.x, this.lineStart.y, cell.x, cell.y, { char: this.brush, fg: this.fg, bg: this.bg })
        }
        this.lineStart = null
      }
      this.dragging = false
      this.dragStart = null
      store.gridEditor.endStroke()
    }
    canvas.addEventListener('pointerup', finish)
    canvas.addEventListener('pointercancel', finish)
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault()
      const rect = canvas.getBoundingClientRect()
      this.viewport.setZoom(
        this.viewport.getZoom() * (event.deltaY < 0 ? 1.1 : 1 / 1.1),
        { x: event.clientX - rect.left, y: event.clientY - rect.top },
      )
    }, { passive: false })
  }

  /** True when this widget's viewport resolves reduced motion (F5). */
  isReducedMotion(): boolean { return this.viewport.isReducedMotion() }

  /** Current live-status text (F5). */
  getStatusText(): string { return this.statusEl.textContent }

  refresh(store: SurfaceStore): void {
    this.viewport.render(bufferToGrid(store.gridEditor.buffer))
  }

  getElement(): HTMLDivElement {
    return this.root
  }

  getViewport(): CanvasViewport {
    return this.viewport
  }

  destroy(): void {
    this.unsubscribe()
    if (this.canvasEl && this.keydownHandler) {
      this.canvasEl.removeEventListener('keydown', this.keydownHandler)
      this.keydownHandler = null
    }
    this.viewport.destroy()
    this.root.remove()
  }
}
