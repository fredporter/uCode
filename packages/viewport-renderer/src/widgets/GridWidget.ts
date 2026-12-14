import { actionFromKey, bufferToGrid, cursorAccessibleText, firstGrapheme, liveStatusAttributes, segmentGraphemes, type SurfaceStore } from '@udos/gridcore'
import { CanvasViewport } from '../canvas/CanvasViewport'
import { attachTouchGestures, sizeControlsForPointer, type TouchGestureBinding } from './touchGestures'

export interface GridWidgetOptions {
  store: SurfaceStore
  width: number
  height: number
  /** Initial brush character (default '#'). */
  brush?: string
  fg?: number
  bg?: number
  motionPreference?: 'auto' | 'reduced' | 'no-preference'
  pointerPreference?: 'auto' | 'coarse' | 'fine'
  forcedColors?: 'auto' | 'active' | 'none'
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
  private tool: 'place' | 'erase' | 'line' | 'fill' | 'select' | 'rect' = 'place'
  private dragStart: { x: number; y: number } | null = null
  private dragging = false
  private lineStart: { x: number; y: number } | null = null
  private rectStart: { x: number; y: number } | null = null
  private dirtyEl: HTMLSpanElement
  private undoButton: HTMLButtonElement
  private redoButton: HTMLButtonElement
  private toolButtons = new Map<string, HTMLButtonElement>()
  private labelEl: HTMLSpanElement
  private brushInput: HTMLInputElement
  private registerEl: HTMLSpanElement
  private register: 'reading' | 'square' = 'reading'
  private unsubscribe: () => void
  private cursor = { x: 0, y: 0 }
  private canvasEl: HTMLCanvasElement | null = null
  private keydownHandler: ((event: KeyboardEvent) => void) | null = null
  private touchGestures: TouchGestureBinding | null = null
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
    const makeToolButton = (label: string, tool: 'place' | 'erase' | 'line' | 'fill' | 'select' | 'rect') => {
      const button = makeButton(label, () => { this.tool = tool; this.refresh(store) })
      this.toolButtons.set(label, button)
      return button
    }
    makeToolButton('Place', 'place')
    makeToolButton('Erase', 'erase')
    makeToolButton('Line', 'line')
    makeToolButton('Fill', 'fill')
    makeToolButton('Select', 'select')
    makeToolButton('Rect', 'rect')
    makeButton('Copy', () => { store.gridEditor.copy(); this.refresh(store) })
    makeButton('Cut', () => { store.gridEditor.cut(); this.refresh(store) })
    makeButton('Paste', () => { store.gridEditor.paste(this.cursor.x, this.cursor.y); this.refresh(store) })
    makeButton('Move selection', () => this.moveSelection(store))
    this.undoButton = makeButton('Undo', () => store.gridEditor.undo())
    this.redoButton = makeButton('Redo', () => store.gridEditor.redo())
    const brushInput = document.createElement('input')
    brushInput.placeholder = 'Brush e.g. #'
    brushInput.title = 'Brush character (Enter applies, grapheme-safe)'
    brushInput.value = this.brush
    brushInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return
      event.stopPropagation()
      const grapheme = firstGrapheme(brushInput.value)
      if (grapheme) this.brush = grapheme
      this.refresh(store)
    })
    toolbar.appendChild(brushInput)
    this.brushInput = brushInput
    // Foreground swatches (0–7 parity): sets the palette foreground for
    // place/fill/line/rect/text, re-arming Place.
    const colourRow = document.createElement('div')
    colourRow.style.display = 'flex'
    colourRow.style.gap = '2px'
    for (let colour = 0; colour < 8; colour++) {
      const swatch = document.createElement('button')
      swatch.textContent = String(colour)
      swatch.setAttribute('aria-label', `Colour ${colour}`)
      swatch.addEventListener('click', () => {
        this.fg = colour
        this.tool = 'place'
        this.refresh(store)
      })
      colourRow.appendChild(swatch)
    }
    toolbar.appendChild(colourRow)
    this.registerEl = document.createElement('span')
    this.registerEl.textContent = 'Register: reading'
    toolbar.appendChild(this.registerEl)
    makeButton('Register', () => {
      this.register = this.register === 'reading' ? 'square' : 'reading'
      this.refresh(store)
    })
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
    this.dirtyEl = document.createElement('span')
    this.dirtyEl.setAttribute('data-role', 'dirty')
    toolbar.appendChild(this.dirtyEl)
    this.labelEl = document.createElement('span')
    toolbar.appendChild(this.labelEl)
    this.statusEl = document.createElement('span')
    const attrs = liveStatusAttributes(); this.statusEl.setAttribute('role', attrs.role); this.statusEl.setAttribute('aria-live', attrs['aria-live']); this.statusEl.setAttribute('aria-atomic', attrs['aria-atomic'])
    toolbar.appendChild(this.statusEl)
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
        if (this.tool === 'select') {
          // Delete with Select armed blanks the selection (one undo step,
          // default createBufferCell patch) — previously an empty {} patch
          // consumed undo/dirty and cleared nothing.
          editor.clearSelectionRegion()
        } else editor.clearCell(this.cursor.x, this.cursor.y)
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

  /** Move the selection so its top-left lands on the keyboard cursor (PixelWidget parity). */
  private moveSelection(store: SurfaceStore): void {
    const editor = store.gridEditor
    const sel = editor.getSelection()
    if (!sel) return
    editor.moveSelection(this.cursor.x - sel.x, this.cursor.y - sel.y)
    this.refresh(store)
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
    } else if (this.tool === 'rect') {
      if (this.rectStart) {
        editor.fillRect(this.rectStart.x, this.rectStart.y, x, y, { char: this.brush, fg: this.fg, bg: this.bg })
        this.rectStart = null
      } else {
        this.rectStart = { x, y }
      }
    } else editor.placeCharacter(x, y, this.brush)
  }

  /** Current keyboard cursor (clamped to the grid buffer). */
  getCursor(): { x: number; y: number } {
    return { ...this.cursor }
  }

  private wirePointer(store: SurfaceStore, canvas: HTMLCanvasElement): void {
    // F3 CP4: bind two-finger pinch/pan FIRST so its pointer count is current
    // when the draw handlers below run. A second finger suspends the stroke
    // (and any pending line/rect anchor is dropped with it).
    this.touchGestures = attachTouchGestures(canvas, this.viewport, () => {
      this.dragging = false
      this.dragStart = null
      this.lineStart = null
      this.rectStart = null
      store.gridEditor.endStroke()
    })
    const cellOf = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      return this.viewport.pointToCell(event.clientX - rect.left, event.clientY - rect.top)
    }
    canvas.addEventListener('pointerdown', (event) => {
      if ((this.touchGestures?.pointerCount() ?? 0) > 1) return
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
      } else if (this.tool === 'rect') {
        this.rectStart = cell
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
      if ((this.touchGestures?.pointerCount() ?? 0) > 1) return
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
      } else if (this.tool === 'rect' && this.rectStart) {
        const cell = cellOf(event)
        if (cell) {
          store.gridEditor.fillRect(this.rectStart.x, this.rectStart.y, cell.x, cell.y, { char: this.brush, fg: this.fg, bg: this.bg })
        }
        this.rectStart = null
      }
      this.dragging = false
      this.dragStart = null
      store.gridEditor.endStroke()
      this.refresh(store)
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

  /** True while the two-finger pinch/pan gesture is active (F3 CP4). */
  isTouchGesturing(): boolean { return this.touchGestures?.isGesturing() ?? false }

  /** True when this widget's viewport resolves reduced motion (F5). */
  isReducedMotion(): boolean { return this.viewport.isReducedMotion() }

  /** Current live-status text (F5). */
  getStatusText(): string { return this.statusEl.textContent }

  /** Current brush character (grapheme-safe). */
  getBrush(): string { return this.brush }

  /** Current paint foreground (0–7). */
  getForeground(): number { return this.fg }

  /** Current register preview mode ('reading' 3×5 dots/cell or 'square'). */
  getRegister(): 'reading' | 'square' { return this.register }

  refresh(store: SurfaceStore): void {
    const editor = store.gridEditor
    ;(this.undoButton as unknown as { disabled: boolean }).disabled = !editor.canUndo
    ;(this.redoButton as unknown as { disabled: boolean }).disabled = !editor.canRedo
    this.dirtyEl.textContent = editor.dirty ? '● modified' : 'saved'
    const sel = editor.getSelection()
    this.labelEl.textContent = sel
      ? `Selection ${sel.w}×${sel.h} at ${sel.x},${sel.y}`
      : `Cursor ${this.cursor.x},${this.cursor.y}`
    for (const [label, button] of this.toolButtons) {
      const active = (label === 'Place' && this.tool === 'place')
        || (label === 'Erase' && this.tool === 'erase')
        || (label === 'Line' && this.tool === 'line')
        || (label === 'Fill' && this.tool === 'fill')
        || (label === 'Select' && this.tool === 'select')
        || (label === 'Rect' && this.tool === 'rect')
      button.setAttribute('aria-pressed', active ? 'true' : 'false')
      button.style.fontWeight = active ? 'bold' : 'normal'
    }
    this.registerEl.textContent = `Register: ${this.register}`
    if (document.activeElement !== this.brushInput) {
      this.brushInput.value = this.brush
    }
    // Visible selection / pending line-rect / cursor before render.
    if (sel) {
      this.viewport.setFocusRect({ x: sel.x * 3, y: sel.y * 5, width: sel.w * 3, height: sel.h * 5 })
    } else if (this.lineStart) {
      const x = Math.min(this.lineStart.x, this.cursor.x)
      const y = Math.min(this.lineStart.y, this.cursor.y)
      this.viewport.setFocusRect({
        x: x * 3,
        y: y * 5,
        width: (Math.abs(this.cursor.x - this.lineStart.x) + 1) * 3,
        height: (Math.abs(this.cursor.y - this.lineStart.y) + 1) * 5,
      })
    } else if (this.rectStart) {
      const x = Math.min(this.rectStart.x, this.cursor.x)
      const y = Math.min(this.rectStart.y, this.cursor.y)
      this.viewport.setFocusRect({
        x: x * 3,
        y: y * 5,
        width: (Math.abs(this.cursor.x - this.rectStart.x) + 1) * 3,
        height: (Math.abs(this.cursor.y - this.rectStart.y) + 1) * 5,
      })
    } else {
      this.viewport.setFocusRect({ x: this.cursor.x * 3, y: this.cursor.y * 5, width: 3, height: 5 })
    }
    this.viewport.render(bufferToGrid(editor.buffer))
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
