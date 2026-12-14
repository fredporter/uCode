import type { Cell, Grid, Viewport } from '@udos/gridcore'

export interface CanvasViewportOptions {
  width: number
  height: number
  zoom: 'auto' | number
  borderMode: 1 | 2 | 3
  displayMode: 'teletext' | 'mono' | 'wireframe'
  palette: 'usx' | 'c64' | 'teletext' | 'nes'
  font: 'petme64' | 'teletext50' | 'press-start-2p' | 'custom'
  flashInterval?: number
  /**
   * Motion preference (F5): `reduced` stills blink/flash timers and animation
   * playback; `no-preference` always allows them. Default `auto` follows the
   * host `prefers-reduced-motion` media query when one is available.
   */
  motionPreference?: 'auto' | 'reduced' | 'no-preference'
  /**
   * Pointer kind (F5 CP4): `coarse` sizes every toolbar control to the
   * shared 44px minimum via `coarseTargetSize`. Default `auto` follows the
   * host `(pointer: coarse)` media query when one is available.
   */
  pointerPreference?: 'auto' | 'coarse' | 'fine'
  /**
   * Forced-colour scheme (F5 CP4): `active` routes fg/bg through the shared
   * forced-colour mapping and outlines focus in `Highlight`. Default `auto`
   * follows the host `(forced-colors: active)` media query.
   */
  forcedColors?: 'auto' | 'active' | 'none'
  /** Show cell gridlines (editor surfaces; rendering-only, buffer untouched). */
  showGridlines?: boolean
  crtEffects?: {
    scanlines: boolean
    glow: boolean
    vignette: boolean
  }
  target?: HTMLElement
}

export abstract class ViewportWidget {
  protected options: CanvasViewportOptions

  constructor(options: CanvasViewportOptions) {
    this.options = options
  }

  abstract render(grid: Grid): void
  abstract update(grid: Grid): void
  abstract updateCell(x: number, y: number, cell: Cell): void
  abstract destroy(): void

  setBorderMode(mode: 1 | 2 | 3): void {
    this.options.borderMode = mode
  }

  setDisplayMode(mode: 'teletext' | 'mono' | 'wireframe'): void {
    this.options.displayMode = mode
  }

  setPalette(palette: 'usx' | 'c64' | 'teletext' | 'nes'): void {
    this.options.palette = palette
  }
}

export interface ViewportWidgetOptions extends CanvasViewportOptions {}
