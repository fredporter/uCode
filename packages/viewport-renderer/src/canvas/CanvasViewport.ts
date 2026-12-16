import {
  BORDER_MODE_CONFIGS,
  calculateViewportLayout,
  charToPattern,
  clampViewportZoom,
  focusOutlineColor,
  forcedColourColors,
  mediaPrefersCoarsePointer,
  mediaPrefersForcedColors,
  mediaPrefersReducedMotion,
  resolveMotionPolicy,
  getViewportCells,
  viewportPointToCell,
  zoomPanAtAnchor,
  type Cell,
  type Grid,
  type Viewport,
  type ViewportLayout,
} from '@udos/gridcore'
import { applyCRTEffectsFilter } from '../effects/crt'
import { getPalette } from '../palette/usx'
import { resolveDisplayColors } from '../palette/display'
import { ViewportWidget, type CanvasViewportOptions } from '../core/ViewportWidget'

const FONT_FAMILIES: Record<string, string> = {
  petme64: 'PetMe64, PetMe128, monospace',
  teletext50: 'Teletext50, Bedstead, monospace',
  'press-start-2p': '"Press Start 2P", monospace',
  custom: 'custom-font, monospace',
}

export const CANVAS_CELL_PX = 24

/**
 * Rendering-only overlay rects (F2 S3), in lattice-dot coordinates
 * (3×5 dots per reading cell). The viewport strokes them after the grid
 * without touching the buffer — the same contract as gridlines.
 */
export interface ViewportOverlayRect {
  x: number
  y: number
  width: number
  height: number
  /** Stroke colour (CSS); defaults to white. */
  color?: string
}

export class CanvasViewport extends ViewportWidget {
  private canvas: HTMLCanvasElement
  private context: CanvasRenderingContext2D
  private lastGrid: Grid | null = null
  private blinkOn = true
  private blinkTimer: ReturnType<typeof setInterval> | null = null
  private panX = 0
  private panY = 0
  private lastLayout: ViewportLayout | null = null
  private focusRect: ViewportOverlayRect | null = null
  private pressedRect: ViewportOverlayRect | null = null

  constructor(options: CanvasViewportOptions) {
    super(options)
    this.canvas = document.createElement('canvas')
    this.canvas.width = options.width
    this.canvas.height = options.height
    this.context = this.canvas.getContext('2d') as CanvasRenderingContext2D
    if (options.target) options.target.appendChild(this.canvas)
  }

  render(grid: Grid): void {
    this.lastGrid = grid
    this.ensureBlink(grid)
    this.drawGrid(grid)
  }

  update(grid: Grid): void {
    this.lastGrid = grid
    this.ensureBlink(grid)
    this.drawGrid(grid)
  }

  updateCell(x: number, y: number, cell: Cell): void {
    if (!this.lastGrid) return
    this.lastGrid.cells.set(`${x}:${y}:${cell.layer}`, cell)
    this.ensureBlink(this.lastGrid)
    this.drawGrid(this.lastGrid)
  }

  setZoom(zoom: number, anchor?: { x: number; y: number }): void {
    const nextZoom = clampViewportZoom(zoom)
    if (anchor && this.lastLayout && this.lastLayout.scale > 0) {
      const base = this.buildViewport(this.lastGrid!)
      const provisional = calculateViewportLayout(this.options.width, this.options.height, { ...base, zoom: nextZoom }, CANVAS_CELL_PX, CANVAS_CELL_PX)
      const pan = zoomPanAtAnchor(
        this.panX,
        this.panY,
        this.lastLayout.scale,
        provisional.scale,
        anchor.x,
        anchor.y,
        this.lastLayout.offsetX,
        this.lastLayout.offsetY,
      )
      this.panX = pan.panX
      this.panY = pan.panY
    }
    this.options.zoom = nextZoom
    if (this.lastGrid) this.drawGrid(this.lastGrid)
  }

  getZoom(): number {
    return typeof this.options.zoom === 'number' ? this.options.zoom : 1
  }

  /** Pan in container px (positive dx moves content right). Clamped by the layout. */
  panBy(dx: number, dy: number): void {
    this.panX = Math.max(0, this.panX - dx)
    this.panY = Math.max(0, this.panY - dy)
    if (this.lastGrid) this.drawGrid(this.lastGrid)
  }

  getPan(): { x: number; y: number } {
    return { x: this.lastLayout?.panX ?? this.panX, y: this.lastLayout?.panY ?? this.panY }
  }

  setShowGridlines(show: boolean): void {
    this.options.showGridlines = show
    if (this.lastGrid) this.drawGrid(this.lastGrid)
  }

  getShowGridlines(): boolean {
    return this.options.showGridlines ?? false
  }

  /** Set/clear the visible focus outline (lattice dots; null clears). */
  setFocusRect(rect: ViewportOverlayRect | null): void {
    this.focusRect = rect
    if (this.lastGrid) this.drawGrid(this.lastGrid)
  }

  getFocusRect(): ViewportOverlayRect | null {
    return this.focusRect
  }

  /** Set/clear the pressed flash outline drawn over the focus rect. */
  setPressedRect(rect: ViewportOverlayRect | null): void {
    this.pressedRect = rect
    if (this.lastGrid) this.drawGrid(this.lastGrid)
  }

  getPressedRect(): ViewportOverlayRect | null {
    return this.pressedRect
  }

  /** Map a canvas-relative point to a grid cell (null outside the content). */
  pointToCell(px: number, py: number): { x: number; y: number } | null {
    if (!this.lastGrid || !this.lastLayout) return null
    return viewportPointToCell(px, py, this.lastLayout, CANVAS_CELL_PX, CANVAS_CELL_PX, this.lastGrid.cols, this.lastGrid.rows)
  }

  getLayout(): ViewportLayout | null {
    return this.lastLayout
  }

  toDataURL(format: 'image/png' = 'image/png'): string {
    return this.canvas.toDataURL(format)
  }

  toBlob(callback: (blob: Blob | null) => void): void {
    this.canvas.toBlob(callback)
  }

  getElement(): HTMLCanvasElement {
    return this.canvas
  }

  destroy(): void {
    if (this.blinkTimer) {
      clearInterval(this.blinkTimer)
      this.blinkTimer = null
    }
    this.canvas.remove()
  }

  /** Resolved motion policy for this viewport (F5 safe-flash contract). */
  motionPolicy() {
    const media = typeof globalThis !== 'undefined'
      ? (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia?.('(prefers-reduced-motion: reduce)')
      : undefined
    return resolveMotionPolicy(this.options.motionPreference ?? 'auto', mediaPrefersReducedMotion(() => media ?? null))
  }

  isReducedMotion(): boolean {
    return this.motionPolicy().reducedMotion
  }

  /** Resolved coarse-pointer state for this viewport (F5 CP4). */
  isCoarsePointer(): boolean {
    const pref = this.options.pointerPreference ?? 'auto'
    if (pref === 'coarse') return true
    if (pref === 'fine') return false
    const media = typeof globalThis !== 'undefined'
      ? (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia?.('(pointer: coarse)')
      : undefined
    return mediaPrefersCoarsePointer(() => media ?? null)
  }

  /** Resolved forced-colour scheme for this viewport (F5 CP4). */
  forcedColourScheme(): 'none' | 'active' {
    const pref = this.options.forcedColors ?? 'auto'
    if (pref === 'active') return 'active'
    if (pref === 'none') return 'none'
    const media = typeof globalThis !== 'undefined'
      ? (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia?.('(forced-colors: active)')
      : undefined
    return mediaPrefersForcedColors(() => media ?? null) ? 'active' : 'none'
  }

  private ensureBlink(grid: Grid): void {
    if (!this.motionPolicy().allowBlinkTimer) {
      if (this.blinkTimer) { clearInterval(this.blinkTimer); this.blinkTimer = null }
      this.blinkOn = true
      return
    }
    const hasFlash = Array.from(grid.cells.values()).some(cell => cell.blink)
    if (hasFlash && !this.blinkTimer) {
      this.blinkTimer = setInterval(() => {
        this.blinkOn = !this.blinkOn
        if (this.lastGrid) this.drawGrid(this.lastGrid)
      }, 500)
    } else if (!hasFlash && this.blinkTimer) {
      clearInterval(this.blinkTimer)
      this.blinkTimer = null
      this.blinkOn = true
    }
  }

  private buildViewport(grid: Grid): Viewport {
    return {
      cols: grid.cols,
      rows: grid.rows,
      zoom: typeof this.options.zoom === 'number' ? this.options.zoom : 1,
      borderMode: this.options.borderMode,
      displayMode: this.options.displayMode,
      panX: this.panX,
      panY: this.panY,
      showGridlines: this.options.showGridlines,
    }
  }

  private drawGrid(grid: Grid): void {
    const viewport = this.buildViewport(grid)

    const visible = getViewportCells(grid, viewport)
    const metrics = calculateViewportLayout(
      this.options.width,
      this.options.height,
      viewport,
      CANVAS_CELL_PX,
      CANVAS_CELL_PX,
    )
    this.lastLayout = metrics
    this.panX = metrics.panX
    this.panY = metrics.panY
    const palette = getPalette(this.options.palette)
    const fontFamily = FONT_FAMILIES[this.options.font] ?? FONT_FAMILIES.petme64

    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.context.save()
    this.context.translate(metrics.offsetX, metrics.offsetY)
    this.context.scale(metrics.scale, metrics.scale)

    for (const cell of visible) {
      const char = cell.char ?? ' '
      const baseFg = palette[Math.max(0, Math.min(cell.fg ?? 7, palette.length - 1))]
      const baseBg = palette[Math.max(0, Math.min(cell.bg ?? 0, palette.length - 1))]
      const resolved = resolveDisplayColors(baseFg, baseBg, this.options.displayMode, char)
      const { fg: rawFg, bg } = forcedColourColors(this.forcedColourScheme(), resolved.fg, resolved.bg)
      // CONCEAL (CP3): hidden ink renders as the background colour —
      // the glyph/mosaic still exists in the cell, it just does not show.
      const fg = cell.concealed ? bg : rawFg

      const x = cell.x * 24
      const y = cell.y * 24

      // Zero-gap background (1px overlap per the rendering contract).
      this.context.fillStyle = bg
      this.context.fillRect(x, y, 25, 25)

      // Flash precedes the mosaic branch ([11d1a] S1): a flashing mosaic
      // cell hides its ink in the off phase like any other cell.
      if (cell.blink && !this.blinkOn) continue
      if (cell.mosaic) {
        this.drawMosaic(x, y, charToPattern(char), fg)
        continue
      }
      if (char === ' ') continue
      // Double-height ([11d1a] S2): the top cell draws the glyph stretched
      // over two rows; the bottom cell is background only.
      if (cell.dh === 'bottom') continue
      // Double-width (CP2): the right cell is background only (its bg fill
      // above already painted); the left cell draws stretched over both.
      if (cell.dw === 'right') continue

      const widthScale = cell.dw === 'left' ? 2 : 1
      const scaleX = widthScale * (cell.width ? cell.width / 24 : 1)
      const scaleY = cell.dh ? 2 : 1
      const fontSize = 18
      this.context.save()
      this.context.translate(x + 12, y + 12)
      this.context.scale(scaleX, scaleY)
      this.context.fillStyle = fg
      this.context.font = `${cell.bold ? 'bold ' : ''}${fontSize}px ${fontFamily}`
      this.context.textBaseline = 'middle'
      this.context.textAlign = 'center'
      this.context.fillText(char, 0, 0)
      this.context.restore()
    }

    this.context.restore()

    // Focus/pressed outlines (F2 S3): lattice dots -> cell px, stroked in
    // content space so pan/zoom keep the outline glued to its region.
    const scheme = this.forcedColourScheme()
    const strokeOverlay = (rect: ViewportOverlayRect, pressed: boolean, lineScale: number): void => {
      this.context.save()
      this.context.translate(metrics.offsetX, metrics.offsetY)
      this.context.scale(metrics.scale, metrics.scale)
      this.context.strokeStyle = rect.color ?? focusOutlineColor(scheme, pressed)
      this.context.lineWidth = lineScale
      this.context.strokeRect(
        (rect.x / 3) * CANVAS_CELL_PX,
        (rect.y / 5) * CANVAS_CELL_PX,
        (rect.width / 3) * CANVAS_CELL_PX,
        (rect.height / 5) * CANVAS_CELL_PX,
      )
      this.context.restore()
    }
    if (this.focusRect) strokeOverlay(this.focusRect, false, 2)
    if (this.pressedRect) strokeOverlay(this.pressedRect, true, 3)

    if (this.options.showGridlines) {
      // Rendering-only overlay: strokes cell borders without touching the buffer.
      this.context.strokeStyle = 'rgba(128,128,128,0.5)'
      this.context.lineWidth = 1 / Math.max(metrics.scale, 0.0001)
      this.context.beginPath()
      for (let x = 0; x <= grid.cols; x++) {
        this.context.moveTo(x * CANVAS_CELL_PX, 0)
        this.context.lineTo(x * CANVAS_CELL_PX, grid.rows * CANVAS_CELL_PX)
      }
      for (let y = 0; y <= grid.rows; y++) {
        this.context.moveTo(0, y * CANVAS_CELL_PX)
        this.context.lineTo(grid.cols * CANVAS_CELL_PX, y * CANVAS_CELL_PX)
      }
      this.context.stroke()
    }

    if (this.options.crtEffects) {
      this.canvas.style.filter = applyCRTEffectsFilter(this.options.crtEffects)
    }

    const border = BORDER_MODE_CONFIGS[this.options.borderMode]
    this.canvas.style.padding = `${((1 - border.fillFraction) / 2) * 100}%`
  }

  /** Render a 2x3 teletext mosaic block from a 6-bit pattern. */
  private drawMosaic(x: number, y: number, pattern: number, fg: string): void {
    const cellW = 24 / 2
    const cellH = 24 / 3
    for (let sub = 0; sub < 6; sub++) {
      if ((pattern >> sub) & 1) {
        const sx = x + (sub % 2) * cellW
        const sy = y + Math.floor(sub / 2) * cellH
        this.context.fillStyle = fg
        this.context.fillRect(sx, sy, cellW + 1, cellH + 1)
      }
    }
  }
}
