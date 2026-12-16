import {
  forcedColourColors,
  getViewportCells,
  mediaPrefersForcedColors,
  mediaPrefersReducedMotion,
  resolveMotionPolicy,
  type Cell,
  type Grid,
  type Viewport,
} from '@udos/gridcore'
import { getPalette } from '../palette/usx'
import { resolveDisplayColors } from '../palette/display'
import { ViewportWidget, type CanvasViewportOptions } from '../core/ViewportWidget'

let blinkStyleInjected = false
function ensureBlinkStyle(): void {
  if (blinkStyleInjected || typeof document === 'undefined') return
  const style = document.createElement('style')
  // Reduced motion stills the blink (safe-flash, F5): the media query lives
  // in the injected CSS so every DOM cell obeys it without per-cell JS.
  style.textContent =
    '@keyframes ucode-blink { 0%, 49% { opacity: 1 } 50%, 100% { opacity: 0.15 } }' +
    '@media (prefers-reduced-motion: reduce) { .ucode-blink { animation: none !important; opacity: 1 } }'
  document.head.appendChild(style)
  blinkStyleInjected = true
}

export class DOMViewport extends ViewportWidget {
  private root: HTMLDivElement
  private lastGrid: Grid | null = null

  constructor(options: CanvasViewportOptions) {
    super(options)
    this.root = document.createElement('div')
    this.root.style.display = 'grid'
    this.root.style.fontFamily = options.font === 'press-start-2p' ? '"Press Start 2P", monospace' : 'monospace'
    if (options.font === 'press-start-2p') {
      this.root.className = 'ucode-terminal-grid'
      this.root.style.width = 'max-content'
      this.root.style.fontSize = 'var(--ucode-terminal-glyph, 16px)'
      this.root.style.fontSynthesis = 'none'
      this.root.style.backgroundColor = '#000'
    }
    this.root.style.lineHeight = '1'
    if (options.target) options.target.appendChild(this.root)
  }

  render(grid: Grid): void {
    this.lastGrid = grid
    this.drawGrid(grid)
  }

  update(grid: Grid): void {
    this.lastGrid = grid
    this.drawGrid(grid)
  }

  updateCell(x: number, y: number, cell: Cell): void {
    if (!this.lastGrid) return
    this.lastGrid.cells.set(`${x}:${y}:${cell.layer}`, cell)
    this.drawGrid(this.lastGrid)
  }

  getElement(): HTMLDivElement {
    return this.root
  }

  destroy(): void {
    this.root.remove()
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

  private drawGrid(grid: Grid): void {
    const viewport: Viewport = {
      cols: grid.cols,
      rows: grid.rows,
      zoom: typeof this.options.zoom === 'number' ? this.options.zoom : 1,
      borderMode: this.options.borderMode,
      displayMode: this.options.displayMode,
    }
    const visible = getViewportCells(grid, viewport)
    const palette = getPalette(this.options.palette)

    const cellSize = this.options.font === 'press-start-2p' ? 'var(--ucode-terminal-cell, 20px)' : '24px'
    this.root.style.gridTemplateColumns = `repeat(${grid.cols}, ${cellSize})`
    this.root.style.gridTemplateRows = `repeat(${grid.rows}, ${cellSize})`
    this.root.innerHTML = ''

    for (const cell of visible) {
      const node = document.createElement('span')
      const char = cell.char ?? ' '
      const baseFg = palette[Math.max(0, Math.min(cell.fg ?? 7, palette.length - 1))]
      const baseBg = palette[Math.max(0, Math.min(cell.bg ?? 0, palette.length - 1))]
      const resolved = resolveDisplayColors(baseFg, baseBg, this.options.displayMode, char)
      const { fg: rawFg, bg } = forcedColourColors(this.forcedColourScheme(), resolved.fg, resolved.bg)
      // CONCEAL (CP3): hidden ink renders as the background colour.
      const fg = cell.concealed ? bg : rawFg

      // Double-width right half: no glyph of its own. (The DOM grid keeps
      // one node per cell; the stretched draw is CanvasViewport's job.)
      node.textContent = char === ' ' ? '\u00a0' : char
      node.style.width = cellSize
      node.style.height = cellSize
      node.style.gridColumnStart = String(cell.x + 1)
      node.style.gridRowStart = String(cell.y + 1)
      if (cell.dw === 'right') node.textContent = '\u00a0'
      node.style.display = 'inline-flex'
      node.style.alignItems = 'center'
      node.style.justifyContent = 'center'
      node.style.color = fg
      node.style.backgroundColor = bg
      node.style.fontWeight = cell.bold ? 'bold' : 'normal'
      if (cell.blink && this.motionPolicy().allowBlinkTimer) {
        ensureBlinkStyle()
        node.className = 'ucode-blink'
        node.style.animation = 'ucode-blink 1s step-start infinite'
      }
      this.root.appendChild(node)
    }
  }
}
