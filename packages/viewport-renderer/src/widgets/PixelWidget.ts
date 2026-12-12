import { bufferToGrid, pixelBufferToGridBuffer, type SurfaceStore } from '@udos/gridcore'
import { CanvasViewport } from '../canvas/CanvasViewport'

export interface PixelWidgetOptions {
  store: SurfaceStore
  width: number
  height: number
  colour?: number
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
  private tool: 'paint' | 'erase' | 'fill' = 'paint'
  private dragging = false
  private playing = false
  private playTimer: ReturnType<typeof setInterval> | null = null
  private playStartedAt = 0
  private unsubscribe: () => void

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
    })
    const canvas = this.viewport.getElement()
    canvas.style.touchAction = 'none'
    this.root.appendChild(canvas)
    this.wirePointer(store, canvas)
    this.unsubscribe = store.subscribe(() => this.refresh(store))
    this.refresh(store)
  }

  private wirePointer(store: SurfaceStore, canvas: HTMLCanvasElement): void {
    const handle = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const cell = this.viewport.pointToCell(event.clientX - rect.left, event.clientY - rect.top)
      if (!cell) return
      if (this.tool === 'fill') store.pixelEditor.floodFill(cell.x, cell.y)
      else if (this.tool === 'erase') store.pixelEditor.erase(cell.x, cell.y)
      else store.pixelEditor.paint(cell.x, cell.y)
    }
    canvas.addEventListener('pointerdown', (event) => {
      this.dragging = true
      store.pixelEditor.beginStroke()
      canvas.setPointerCapture?.(event.pointerId)
      handle(event)
      if (this.tool !== 'fill') {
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

  private togglePlay(store: SurfaceStore): void {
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
    this.viewport.destroy()
    this.root.remove()
  }
}
