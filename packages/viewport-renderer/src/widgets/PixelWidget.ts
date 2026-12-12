import { actionFromKey, bufferToGrid, cursorAccessibleText, liveStatusAttributes, pixelBufferToGridBuffer, type SurfaceStore } from '@udos/gridcore'
import { CanvasViewport } from '../canvas/CanvasViewport'

export interface PixelWidgetOptions {
  store: SurfaceStore
  width: number
  height: number
  colour?: number
  motionPreference?: 'auto' | 'reduced' | 'no-preference'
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
  private tool: 'paint' | 'erase' | 'fill' | 'pick' = 'paint'
  private dragging = false
  private playing = false
  private playTimer: ReturnType<typeof setInterval> | null = null
  private playStartedAt = 0
  private unsubscribe: () => void
  private cursor = { x: 0, y: 0 }
  private canvasEl: HTMLCanvasElement | null = null
  private keydownHandler: ((event: KeyboardEvent) => void) | null = null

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
    makeButton('Paint', () => { this.tool = 'paint' })
    makeButton('Erase', () => { this.tool = 'erase' })
    makeButton('Fill', () => { this.tool = 'fill' })
    makeButton('Pick', () => { this.tool = 'pick' })
    makeButton('Undo', () => store.pixelEditor.undo())
    makeButton('Redo', () => store.pixelEditor.redo())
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
    makeButton('▶ Play', () => this.togglePlay(store))
    const colourRow = document.createElement('div')
    colourRow.style.display = 'flex'
    colourRow.style.gap = '2px'
    for (let colour = 0; colour < 8; colour++) {
      const swatch = document.createElement('button')
      swatch.textContent = String(colour)
      swatch.addEventListener('click', () => {
        store.pixelEditor.setColor(colour)
        this.tool = 'paint'
      })
      colourRow.appendChild(swatch)
    }
    this.root.appendChild(colourRow)
    this.viewport = new CanvasViewport({
      width, height, zoom: 1, borderMode: 2, displayMode: 'teletext',
      palette: 'teletext', font: 'teletext50', showGridlines: true,
      motionPreference: options.motionPreference,
    })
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
        editor.erase(this.cursor.x, this.cursor.y)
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

  private applyToolAtCursor(store: SurfaceStore): void {
    const { x, y } = this.cursor
    if (this.tool === 'fill') store.pixelEditor.floodFill(x, y)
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
    const handle = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const cell = this.viewport.pointToCell(event.clientX - rect.left, event.clientY - rect.top)
      if (!cell) return
      if (this.tool === 'fill') store.pixelEditor.floodFill(cell.x, cell.y)
      else if (this.tool === 'erase') store.pixelEditor.erase(cell.x, cell.y)
      else if (this.tool === 'pick') {
        const picked = store.pixelEditor.pick(cell.x, cell.y)
        if (picked !== null) store.pixelEditor.setColor(picked)
      } else store.pixelEditor.paint(cell.x, cell.y)
    }
    canvas.addEventListener('pointerdown', (event) => {
      this.dragging = true
      store.pixelEditor.beginStroke()
      canvas.setPointerCapture?.(event.pointerId)
      handle(event)
      if (this.tool !== 'fill' && this.tool !== 'pick') {
        // Keep the stroke open so the drag coalesces into one undo step;
        // it closes on pointerup/pointercancel below.
      } else {
        store.pixelEditor.endStroke()
      }
    })
    canvas.addEventListener('pointermove', (event) => { if (this.dragging) handle(event) })
    canvas.addEventListener('pointerup', () => { this.dragging = false; store.pixelEditor.endStroke() })
    canvas.addEventListener('pointercancel', () => { this.dragging = false; store.pixelEditor.endStroke() })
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

  private togglePlay(store: SurfaceStore): void {
    // Reduced motion: playback is a no-op (safe-flash / still-frame policy).
    if (this.viewport.isReducedMotion()) { this.statusEl.textContent = 'Pixel playback paused (reduced motion).'; return }
    if (this.playing) {
      this.playing = false
      if (this.playTimer) clearInterval(this.playTimer)
      this.playTimer = null
      return
    }
    this.playing = true
    this.playStartedAt = Date.now()
    this.playTimer = setInterval(() => {
      const index = store.pixelAnimation.frameIndexAt(Date.now() - this.playStartedAt)
      if (index !== store.pixelAnimation.active) store.setActivePixelFrame(index)
    }, 50)
  }

  /** Re-render from the store, overlaying the previous frame as an onion skin. */
  refresh(store: SurfaceStore): void {
    this.frameLabel.textContent = `Frame ${store.pixelAnimation.active + 1}/${store.pixelAnimation.length}`
    const buffer = pixelBufferToGridBuffer(store.pixelEditor.buffer)
    const previous = store.pixelAnimation.previous()
    if (previous) {
      previous.pixels.forEach((colour, index) => {
        if (colour === 0) return
        const x = index % store.pixelEditor.width
        const y = Math.floor(index / store.pixelEditor.width)
        if (buffer[y]?.[x] && buffer[y][x].char === ' ' && buffer[y][x].bg === 0) {
          buffer[y][x] = { ...buffer[y][x], char: '░', fg: colour, bg: 0 }
        }
      })
    }
    this.viewport.render(bufferToGrid(buffer))
  }

  getElement(): HTMLDivElement {
    return this.root
  }

  getViewport(): CanvasViewport {
    return this.viewport
  }

  destroy(): void {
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
