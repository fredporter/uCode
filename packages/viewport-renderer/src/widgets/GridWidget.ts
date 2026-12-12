import { bufferToGrid, firstGrapheme, type SurfaceStore } from '@udos/gridcore'
import { CanvasViewport } from '../canvas/CanvasViewport'

export interface GridWidgetOptions {
  store: SurfaceStore
  width: number
  height: number
  /** Initial brush character (default '#'). */
  brush?: string
  fg?: number
  bg?: number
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
    makeButton('Paste', () => store.gridEditor.paste(store.gridEditor.cols - 1, store.gridEditor.rows - 1))
    makeButton('Undo', () => store.gridEditor.undo())
    makeButton('Redo', () => store.gridEditor.redo())
    makeButton('Zoom +', () => this.viewport.setZoom(this.viewport.getZoom() * 1.25))
    makeButton('Zoom −', () => this.viewport.setZoom(this.viewport.getZoom() / 1.25))
    makeButton('Gridlines', () => this.viewport.setShowGridlines(!this.viewport.getShowGridlines()))
    const textInput = document.createElement('input')
    textInput.placeholder = 'Type text, Enter places at 0,0'
    textInput.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return
      store.gridEditor.placeText(0, 0, textInput.value, this.fg, this.bg)
      textInput.value = ''
    })
    toolbar.appendChild(textInput)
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
        store.gridEditor.fillRegion(cell.x, cell.y, 1, 1, { char: this.brush, fg: this.fg, bg: this.bg })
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
    this.viewport.destroy()
    this.root.remove()
  }
}
