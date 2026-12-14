import { PALETTE_PIXEL_32, actionFromKey, bufferToGrid, cursorAccessibleText, liveStatusAttributes, pixelBufferToGridBuffer, type SurfaceStore } from '@udos/gridcore'
import { CanvasViewport } from '../canvas/CanvasViewport'
import { attachTouchGestures, sizeControlsForPointer, type TouchGestureBinding } from './touchGestures'

export interface PixelWidgetOptions {
  store: SurfaceStore
  width: number
  height: number
  colour?: number
  motionPreference?: 'auto' | 'reduced' | 'no-preference'
  pointerPreference?: 'auto' | 'coarse' | 'fine'
  forcedColors?: 'auto' | 'active' | 'none'
}

/**
 * Interactive Pixel editor surface: pointer painting, flood fill, onion-skin
 * preview of the previous animation frame, frame controls, playback-frame
 * selection and zoom/pan wiring. All edits flow through the shared
 * SurfaceStore (PixelEditor + PixelAnimation sync).
 */
export class PixelWidget {
  private root: HTMLDivElement
  private viewport: CanvasViewport
  private frameLabel: HTMLSpanElement
  private statusEl: HTMLSpanElement
  private tool: 'paint' | 'erase' | 'fill' | 'pick' | 'select' = 'paint'
  private dragging = false
  private dragStart: { x: number; y: number } | null = null
  private dirtyEl: HTMLSpanElement
  private undoButton: HTMLButtonElement
  private redoButton: HTMLButtonElement
  private toolButtons = new Map<string, HTMLButtonElement>()
  private colourSwatches = new Map<number, HTMLButtonElement>()
  private activeColourEl: HTMLSpanElement | null = null
  private labelEl: HTMLSpanElement
  private durationInput: HTMLInputElement
  private playButton: HTMLButtonElement
  private onionSkinButton: HTMLButtonElement
  private onionSkin = true
  private playing = false
  private playTimer: ReturnType<typeof setInterval> | null = null
  private playStartedAt = 0
  private unsubscribe: () => void
  private cursor = { x: 0, y: 0 }
  private canvasEl: HTMLCanvasElement | null = null
  private keydownHandler: ((event: KeyboardEvent) => void) | null = null
  private touchGestures: TouchGestureBinding | null = null

  constructor(options: PixelWidgetOptions) {
    const { store, width, height } = options
    if (options.colour !== undefined) store.pixelEditor.setColor(options.colour)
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
    const makeToolButton = (label: string, tool: 'paint' | 'erase' | 'fill' | 'pick' | 'select') => {
      const button = makeButton(label, () => { this.tool = tool; this.refresh(store) })
      this.toolButtons.set(label, button)
      return button
    }
    makeToolButton('Paint', 'paint')
    makeToolButton('Erase', 'erase')
    makeToolButton('Fill', 'fill')
    makeToolButton('Pick', 'pick')
    makeToolButton('Select', 'select')
    makeButton('Copy', () => { store.pixelEditor.copy(); this.refresh(store) })
    makeButton('Cut', () => { store.pixelEditor.cut(); this.refresh(store) })
    makeButton('Paste', () => { store.pixelEditor.paste(this.cursor.x, this.cursor.y); this.refresh(store) })
    makeButton('Flip H', () => { store.pixelEditor.flipSelection(true); this.refresh(store) })
    makeButton('Flip V', () => { store.pixelEditor.flipSelection(false); this.refresh(store) })
    makeButton('Rotate CW', () => { store.pixelEditor.rotateSelection(true); this.refresh(store) })
    makeButton('Rotate CCW', () => { store.pixelEditor.rotateSelection(false); this.refresh(store) })
    makeButton('Move selection', () => this.moveSelection(store))
    this.onionSkinButton = makeButton('Onion skin', () => { this.onionSkin = !this.onionSkin; this.refresh(store) })
    this.undoButton = makeButton('Undo', () => store.pixelEditor.undo())
    this.redoButton = makeButton('Redo', () => store.pixelEditor.redo())
    makeButton('Clear', () => store.pixelEditor.clear())
    makeButton('Zoom +', () => this.viewport.setZoom(this.viewport.getZoom() * 1.25))
    makeButton('Zoom −', () => this.viewport.setZoom(this.viewport.getZoom() / 1.25))
    makeButton('Gridlines', () => this.viewport.setShowGridlines(!this.viewport.getShowGridlines()))
    makeButton('⊕ Frame', () => { store.pixelAnimation.add(); this.refresh(store) })
    makeButton('Duplicate', () => { store.pixelAnimation.duplicate(); this.refresh(store) })
    makeButton('Delete frame', () => { store.pixelAnimation.delete(); this.refresh(store) })
    this.frameLabel = document.createElement('span')
    toolbar.appendChild(this.frameLabel)
    this.statusEl = document.createElement('span')
    const attrs = liveStatusAttributes(); this.statusEl.setAttribute('role', attrs.role); this.statusEl.setAttribute('aria-live', attrs['aria-live']); this.statusEl.setAttribute('aria-atomic', attrs['aria-atomic'])
    toolbar.appendChild(this.statusEl)
    makeButton('◀ Prev', () => { store.setActivePixelFrame(store.pixelAnimation.active - 1); this.refresh(store) })
    makeButton('Next ▶', () => { store.setActivePixelFrame(store.pixelAnimation.active + 1); this.refresh(store) })
    this.playButton = makeButton('▶ Play', () => this.togglePlay(store))
    const durationInput = document.createElement('input')
    durationInput.placeholder = 'Frame ms e.g. 120'
    durationInput.title = 'Per-frame duration in milliseconds (Enter applies)'
    durationInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return
      event.stopPropagation()
      const ms = Number(durationInput.value)
      if (Number.isFinite(ms) && ms > 0) store.pixelAnimation.setDuration(ms)
      durationInput.value = ''
      this.refresh(store)
    })
    toolbar.appendChild(durationInput)
    this.durationInput = durationInput
    this.dirtyEl = document.createElement('span')
    this.dirtyEl.setAttribute('data-role', 'dirty')
    toolbar.appendChild(this.dirtyEl)
    this.labelEl = document.createElement('span')
    toolbar.appendChild(this.labelEl)
    const colourRow = document.createElement('div')
    colourRow.style.display = 'flex'
    colourRow.style.gap = '2px'
    // MODE7 8-swatch row (Grid/Layer parity). The active colour is reflected
    // on every refresh — including a picked 8–31, which has no swatch — via
    // aria-pressed/font-weight here and the "Colour:" readout below.
    for (const entry of PALETTE_PIXEL_32.slice(0, 8)) {
      const swatch = document.createElement('button')
      swatch.textContent = String(entry.index)
      swatch.setAttribute('aria-label', `Colour ${entry.index}: ${entry.name} (${entry.hex})`)
      swatch.title = `${entry.name} (${entry.hex})`
      swatch.addEventListener('click', () => {
        store.pixelEditor.setColor(entry.index)
        this.tool = 'paint'
        this.refresh(store)
      })
      this.colourSwatches.set(entry.index, swatch as HTMLButtonElement)
      colourRow.appendChild(swatch)
    }
    this.activeColourEl = document.createElement('span')
    this.activeColourEl.setAttribute('data-role', 'active-colour')
    colourRow.appendChild(this.activeColourEl)
    this.root.appendChild(colourRow)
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
    canvas.setAttribute('aria-label', 'Pixel editor canvas. Arrow keys move the cursor, Enter applies the tool, Delete erases, Ctrl+Z undoes.')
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
      const tag = target?.tagName ?? ''
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const action = actionFromKey(event)
      if (!action) return
      const editor = store.pixelEditor
      const clampCursor = () => {
        this.cursor.x = Math.max(0, Math.min(editor.width - 1, this.cursor.x))
        this.cursor.y = Math.max(0, Math.min(editor.height - 1, this.cursor.y))
      }
      clampCursor()
      if (action.action.type === 'move') {
        const amount = action.action.amount ?? 1
        if (action.action.direction === 'up') this.cursor.y -= amount
        else if (action.action.direction === 'down') this.cursor.y += amount
        else if (action.action.direction === 'left') this.cursor.x -= amount
        else this.cursor.x += amount
        clampCursor()
        canvas.setAttribute('aria-label', cursorAccessibleText('Pixel', this.cursor.x, this.cursor.y))
        this.statusEl.textContent = cursorAccessibleText('Pixel', this.cursor.x, this.cursor.y)
        event.preventDefault()
      } else if (action.action.type === 'activate') {
        this.applyToolAtCursor(store)
        event.preventDefault()
      } else if (action.action.type === 'erase') {
        if (this.tool === 'select') {
          const sel = editor.getSelection()
          if (sel) {
            editor.beginStroke()
            for (let y = sel.y; y < sel.y + sel.height; y++) for (let x = sel.x; x < sel.x + sel.width; x++) editor.erase(x, y)
            editor.endStroke()
          }
        } else editor.erase(this.cursor.x, this.cursor.y)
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
      }
    }
    canvas.addEventListener('keydown', this.keydownHandler)
  }

  /** Move the selection so its top-left lands on the keyboard cursor. */
  private moveSelection(store: SurfaceStore): void {
    const editor = store.pixelEditor
    const sel = editor.getSelection()
    if (!sel) return
    editor.moveSelection(this.cursor.x - sel.x, this.cursor.y - sel.y)
    this.refresh(store)
  }

  private applyToolAtCursor(store: SurfaceStore): void {
    const { x, y } = this.cursor
    if (this.tool === 'select') store.pixelEditor.select(x, y, 1, 1)
    else if (this.tool === 'fill') store.pixelEditor.floodFill(x, y)
    else if (this.tool === 'erase') store.pixelEditor.erase(x, y)
    else if (this.tool === 'pick') {
      const picked = store.pixelEditor.pick(x, y)
      if (picked !== null) store.pixelEditor.setColor(picked)
    } else store.pixelEditor.paint(x, y)
  }

  /** Current keyboard cursor (clamped to the pixel buffer). */
  getCursor(): { x: number; y: number } {
    return { ...this.cursor }
  }

  private wirePointer(store: SurfaceStore, canvas: HTMLCanvasElement): void {
    // F3 CP4: bind two-finger pinch/pan FIRST so its pointer count is current
    // when the draw handlers below run. A second finger suspends the stroke.
    this.touchGestures = attachTouchGestures(canvas, this.viewport, () => {
      this.dragging = false
      this.dragStart = null
      store.pixelEditor.endStroke()
    })
    const handle = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const cell = this.viewport.pointToCell(event.clientX - rect.left, event.clientY - rect.top)
      if (!cell) return
      if (this.tool === 'select') {
        const editor = store.pixelEditor
        if (this.dragStart) {
          editor.select(
            Math.min(this.dragStart.x, cell.x),
            Math.min(this.dragStart.y, cell.y),
            Math.abs(cell.x - this.dragStart.x) + 1,
            Math.abs(cell.y - this.dragStart.y) + 1,
          )
        } else {
          editor.select(cell.x, cell.y, 1, 1)
        }
      }
      else if (this.tool === 'fill') store.pixelEditor.floodFill(cell.x, cell.y)
      else if (this.tool === 'erase') store.pixelEditor.erase(cell.x, cell.y)
      else if (this.tool === 'pick') {
        const picked = store.pixelEditor.pick(cell.x, cell.y)
        if (picked !== null) store.pixelEditor.setColor(picked)
      } else store.pixelEditor.paint(cell.x, cell.y)
      this.refresh(store)
    }
    canvas.addEventListener('pointerdown', (event) => {
      if ((this.touchGestures?.pointerCount() ?? 0) > 1) return
      this.dragging = true
      const rect = canvas.getBoundingClientRect()
      this.dragStart = this.viewport.pointToCell(event.clientX - rect.left, event.clientY - rect.top) ?? null
      store.pixelEditor.beginStroke()
      canvas.setPointerCapture?.(event.pointerId)
      handle(event)
      if (this.tool === 'fill' || this.tool === 'pick' || this.tool === 'select') {
        store.pixelEditor.endStroke()
      }
    })
    canvas.addEventListener('pointermove', (event) => {
      if (!this.dragging) return
      if ((this.touchGestures?.pointerCount() ?? 0) > 1) return
      handle(event)
    })
    canvas.addEventListener('pointerup', () => { this.dragging = false; this.dragStart = null; store.pixelEditor.endStroke(); this.refresh(store) })
    canvas.addEventListener('pointercancel', () => { this.dragging = false; this.dragStart = null; store.pixelEditor.endStroke(); this.refresh(store) })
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

  private togglePlay(store: SurfaceStore): void {
    // Reduced motion: playback is a no-op (safe-flash / still-frame policy).
    if (this.viewport.isReducedMotion()) { this.statusEl.textContent = 'Pixel playback paused (reduced motion).'; return }
    if (this.playing) {
      this.playing = false
      if (this.playTimer) clearInterval(this.playTimer)
      this.playTimer = null
      this.playButton.textContent = '▶ Play'
      this.playButton.setAttribute('aria-pressed', 'false')
      return
    }
    this.playButton.textContent = '⏸ Pause'
    this.playButton.setAttribute('aria-pressed', 'true')
    this.playing = true
    this.playStartedAt = Date.now()
    this.playTimer = setInterval(() => {
      const index = store.pixelAnimation.frameIndexAt(Date.now() - this.playStartedAt)
      if (index !== store.pixelAnimation.active) store.setActivePixelFrame(index)
    }, 50)
  }

  /** Test hook: is the previous-frame onion skin currently shown? */
  isOnionSkinVisible(): boolean { return this.onionSkin }

  /** Re-render from the store, overlaying the previous frame as an onion skin. */
  refresh(store: SurfaceStore): void {
    const frame = store.pixelAnimation.current()
    this.frameLabel.textContent = `Frame ${store.pixelAnimation.active + 1}/${store.pixelAnimation.length} · ${frame.durationMs} ms`
    const editor = store.pixelEditor
    ;(this.undoButton as unknown as { disabled: boolean }).disabled = !editor.canUndo
    ;(this.redoButton as unknown as { disabled: boolean }).disabled = !editor.canRedo
    this.dirtyEl.textContent = store.dirty ? '● modified' : 'saved'
    const sel = editor.getSelection()
    this.labelEl.textContent = sel
      ? `Selection ${sel.width}×${sel.height} at ${sel.x},${sel.y}`
      : 'No selection'
    // Active colour: no swatch is pressed for a picked 8–31, so the readout
    // carries its identity (name/hex from the 32-colour palette).
    const activeColour = editor.getColor()
    for (const [index, swatch] of this.colourSwatches) {
      const active = index === activeColour
      swatch.setAttribute('aria-pressed', active ? 'true' : 'false')
      swatch.style.fontWeight = active ? 'bold' : 'normal'
    }
    if (this.activeColourEl) {
      const entry = PALETTE_PIXEL_32.find(c => c.index === activeColour)
      this.activeColourEl.textContent = entry
        ? `Colour: ${entry.index} ${entry.name} (${entry.hex})`
        : `Colour: ${activeColour}`
    }
    this.onionSkinButton.setAttribute('aria-pressed', this.onionSkin ? 'true' : 'false')
    this.onionSkinButton.style.fontWeight = this.onionSkin ? 'bold' : 'normal'
    for (const [label, button] of this.toolButtons) {
      const active = (label === 'Paint' && this.tool === 'paint')
        || (label === 'Erase' && this.tool === 'erase')
        || (label === 'Fill' && this.tool === 'fill')
        || (label === 'Pick' && this.tool === 'pick')
        || (label === 'Select' && this.tool === 'select')
      button.setAttribute('aria-pressed', active ? 'true' : 'false')
      button.style.fontWeight = active ? 'bold' : 'normal'
    }
    // Show the current frame's duration unless the user is mid-edit.
    if (document.activeElement !== this.durationInput) {
      this.durationInput.value = String(frame.durationMs)
    }
    const buffer = pixelBufferToGridBuffer(editor.buffer, editor.width, editor.height)
    if (this.onionSkin) {
      const previous = store.pixelAnimation.previous()
      if (previous) {
        previous.pixels.forEach((colour, index) => {
          if (colour === 0) return
          const x = index % editor.width
          const y = Math.floor(index / editor.width)
          if (buffer[y]?.[x] && buffer[y][x].char === ' ' && buffer[y][x].bg === 0) {
            buffer[y][x] = { ...buffer[y][x], char: '░', fg: colour, bg: 0 }
          }
        })
      }
    }
    // Visible selection (or keyboard cursor) before render so it draws in-pass.
    this.viewport.setFocusRect(sel
      ? { x: sel.x * 3, y: sel.y * 5, width: sel.width * 3, height: sel.height * 5 }
      : { x: this.cursor.x * 3, y: this.cursor.y * 5, width: 3, height: 5 })
    this.viewport.render(bufferToGrid(buffer))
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
    if (this.playTimer) clearInterval(this.playTimer)
    if (this.canvasEl && this.keydownHandler) {
      this.canvasEl.removeEventListener('keydown', this.keydownHandler)
      this.keydownHandler = null
    }
    this.viewport.destroy()
    this.root.remove()
  }
}
