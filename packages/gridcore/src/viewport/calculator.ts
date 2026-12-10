import type { Grid } from '../geometry/grid'
import type { Cell } from '../geometry/cell'

export type BorderMode = 1 | 2 | 3
export type DisplayMode = 'teletext' | 'mono' | 'wireframe'

export interface Viewport {
  cols: number
  rows: number
  zoom: number
  borderMode: BorderMode
  displayMode: DisplayMode
  panX?: number
  panY?: number
  showGridlines?: boolean
}

export const MIN_VIEWPORT_ZOOM = 0.25
export const MAX_VIEWPORT_ZOOM = 16

export function clampViewportZoom(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return 1
  return Math.max(MIN_VIEWPORT_ZOOM, Math.min(MAX_VIEWPORT_ZOOM, zoom))
}

export const BORDER_MODE_CONFIGS: Record<BorderMode, { fillFraction: number }> = {
  1: { fillFraction: 0.8 },
  2: { fillFraction: 0.9 },
  3: { fillFraction: 0.98 },
}

export function getViewportCells(grid: Grid, viewport: Viewport): Cell[] {
  const rows = Math.min(viewport.rows, grid.rows)
  const cols = Math.min(viewport.cols, grid.cols)
  const visible: Cell[] = []

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const key = `${x}:${y}:0`
      const cell = grid.cells.get(key)
      if (cell) visible.push(cell)
    }
  }

  return visible
}

export interface ViewportLayout {
  width: number
  height: number
  scale: number
  offsetX: number
  offsetY: number
  panX: number
  panY: number
}

/**
 * Clamp a pan offset (in unscaled content px) so the scaled content never
 * exposes more than half a cell past the viewport edge, and never pans
 * content smaller than the viewport away from the origin. With no overflow
 * the content is centred naturally (the pad), so pan collapses to 0.
 */
export function clampPan(
  panX: number,
  panY: number,
  scaledWidth: number,
  scaledHeight: number,
  availableWidth: number,
  availableHeight: number,
): { panX: number; panY: number } {
  const clampAxis = (pan: number, scaled: number, available: number) => {
    if (scaled <= available) return 0
    return Math.max(0, Math.min(scaled - available, pan))
  }
  return {
    panX: clampAxis(panX, scaledWidth, availableWidth),
    panY: clampAxis(panY, scaledHeight, availableHeight),
  }
}

export function calculateViewportLayout(
  containerWidth: number,
  containerHeight: number,
  viewport: Viewport,
  cellWidth: number,
  cellHeight: number,
): ViewportLayout {
  const border = BORDER_MODE_CONFIGS[viewport.borderMode]
  const padFraction = (1 - border.fillFraction) / 2
  const availableWidth = containerWidth * (1 - padFraction * 2)
  const availableHeight = containerHeight * (1 - padFraction * 2)
  const padX = containerWidth * padFraction
  const padY = containerHeight * padFraction

  const contentWidth = viewport.cols * cellWidth
  const contentHeight = viewport.rows * cellHeight
  const zoom = clampViewportZoom(viewport.zoom)
  const baseScale = Math.min(availableWidth / Math.max(1, contentWidth), availableHeight / Math.max(1, contentHeight), 4)
  const scale = baseScale * zoom
  const width = contentWidth * scale
  const height = contentHeight * scale

  const centeredX = padX + Math.max(0, (availableWidth - width) / 2)
  const centeredY = padY + Math.max(0, (availableHeight - height) / 2)
  const { panX, panY } = clampPan(
    viewport.panX ?? 0,
    viewport.panY ?? 0,
    width,
    height,
    availableWidth,
    availableHeight,
  )
  return {
    width,
    height,
    scale,
    offsetX: centeredX - panX,
    offsetY: centeredY - panY,
    panX,
    panY,
  }
}

export function calculateViewportSize(
  containerWidth: number,
  containerHeight: number,
  viewport: Viewport,
  cellWidth: number,
  cellHeight: number,
): { width: number; height: number; scale: number; padX: number; padY: number } {
  const layout = calculateViewportLayout(containerWidth, containerHeight, viewport, cellWidth, cellHeight)
  return {
    width: layout.width,
    height: layout.height,
    scale: layout.scale,
    padX: layout.offsetX,
    padY: layout.offsetY,
  }
}

/**
 * Map a container point to the content cell under it (inverse of the layout
 * transform). Returns null outside the content.
 */
export function viewportPointToCell(
  px: number,
  py: number,
  layout: { offsetX: number; offsetY: number; scale: number },
  cellWidth: number,
  cellHeight: number,
  cols: number,
  rows: number,
): { x: number; y: number } | null {
  if (layout.scale <= 0) return null
  const x = Math.floor((px - layout.offsetX) / layout.scale / cellWidth)
  const y = Math.floor((py - layout.offsetY) / layout.scale / cellHeight)
  if (x < 0 || y < 0 || x >= cols || y >= rows) return null
  return { x, y }
}

/**
 * Zoom the layout keeping a container anchor point fixed: returns the new
 * pan (unscaled content px) that leaves the anchored content point stationary.
 */
export function zoomPanAtAnchor(
  panX: number,
  panY: number,
  oldScale: number,
  newScale: number,
  anchorPx: number,
  anchorPy: number,
  offsetX: number,
  offsetY: number,
): { panX: number; panY: number } {
  if (oldScale <= 0 || newScale <= 0 || oldScale === newScale) return { panX, panY }
  const contentX = (anchorPx - offsetX) / oldScale
  const contentY = (anchorPy - offsetY) / oldScale
  const newOffsetX = anchorPx - contentX * newScale
  const newOffsetY = anchorPy - contentY * newScale
  return { panX: panX + (offsetX - newOffsetX), panY: panY + (offsetY - newOffsetY) }
}
