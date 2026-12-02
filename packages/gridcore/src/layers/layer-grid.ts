/**
 * Layer lattice — the single derivation every layer size comes from.
 *
 * A teletext page is 40 × 25 character cells. Two lattices are derived from it,
 * and they are **not** the same grid:
 *
 *  1. **Mosaic sub-cells** — each cell is 2 × 3 sub-cells, so a layer is
 *     **80 × 75** (the teletext 2:3 dimension). This is the layout grid for mosaic
 *     art.
 *  2. **Dots** — each cell is 3 × 5 dots (12 × 20 px ÷ DOT_PX 4), so a layer is
 *     **120 × 125 dots**. This is the geometry authority: every glyph register is
 *     an integer dot rectangle (8×8 px → 2×2 dots, 12×12 → 3×3, 12×20 → 3×5), so
 *     placement maths happens here and layout survives between different cell
 *     sizes.
 *
 * One mosaic sub-cell is therefore **1.5 × 1.67 dots** — fractional, by
 * construction, because 2 and 3 do not divide 3 and 5. Anything that mixes the two
 * grids must convert deliberately; `mosaicSubCellDots()` returns the fractions so
 * a caller cannot assume otherwise.
 *
 * @see docs/GRID_CELL_ALGEBRA.md
 */
import {
  DOT_PX,
  TALL_CELL,
  registerDotsH,
  registerDotsW,
  type DotRect,
} from "../coordinates/dot"
import { DEFAULT_TELETEXT_COLS, DEFAULT_TELETEXT_ROWS } from "../teletext/teletext-surface"

/** Mosaic subdivision of one character cell. */
export const MOSAIC = { cols: 2, rows: 3 } as const

/** The page this layer family is measured against: 40 × 25 character cells. */
export const PAGE_CELLS = {
  cols: DEFAULT_TELETEXT_COLS,
  rows: DEFAULT_TELETEXT_ROWS,
} as const

/** Dots occupied by one character cell: 12 × 20 px = 3 × 5 dots. */
export const CELL_DOTS = {
  w: registerDotsW(TALL_CELL),
  h: registerDotsH(TALL_CELL),
} as const

/** Layer size in mosaic sub-cells — the teletext 2:3 dimension: 80 × 75. */
export const LAYER_GRID = {
  cols: PAGE_CELLS.cols * MOSAIC.cols,
  rows: PAGE_CELLS.rows * MOSAIC.rows,
} as const

/** Layer size in dots — the geometry authority: 120 × 125. */
export const LAYER_DOTS = {
  cols: PAGE_CELLS.cols * CELL_DOTS.w,
  rows: PAGE_CELLS.rows * CELL_DOTS.h,
} as const

/** Layer size in device pixels at DOT_PX. */
export const LAYER_PX = {
  w: LAYER_DOTS.cols * DOT_PX,
  h: LAYER_DOTS.rows * DOT_PX,
} as const

/** Mosaic grid for a page of any size. */
export function layerGridFor(page: { cols: number; rows: number }) {
  return {
    cols: page.cols * MOSAIC.cols,
    rows: page.rows * MOSAIC.rows,
  }
}

/** Dot extent for a page of any size. */
export function layerDotsFor(page: { cols: number; rows: number }) {
  return {
    cols: page.cols * CELL_DOTS.w,
    rows: page.rows * CELL_DOTS.h,
  }
}

/** Dot rectangle of one character cell on the layer. Integer by construction. */
export function layerCellDotRect(col: number, row: number): DotRect {
  return {
    x: col * CELL_DOTS.w,
    y: row * CELL_DOTS.h,
    w: CELL_DOTS.w,
    h: CELL_DOTS.h,
  }
}

/** Mosaic sub-cell rectangle of one character cell. Integer in sub-cells. */
export function layerCellMosaicRect(col: number, row: number) {
  return {
    x: col * MOSAIC.cols,
    y: row * MOSAIC.rows,
    w: MOSAIC.cols,
    h: MOSAIC.rows,
  }
}

/**
 * Size of one mosaic sub-cell in dots.
 *
 * Deliberately fractional: 3 dots across 2 sub-cells and 5 dots down 3 sub-cells.
 * Use it to rasterise mosaic art; never to place a glyph.
 */
export function mosaicSubCellDots() {
  return { w: CELL_DOTS.w / MOSAIC.cols, h: CELL_DOTS.h / MOSAIC.rows }
}

/** Is this a canonical layer size in mosaic sub-cells? */
export function isLayerGrid(cols: number, rows: number): boolean {
  return cols === LAYER_GRID.cols && rows === LAYER_GRID.rows
}

/** Is this a canonical layer size in dots? */
export function isLayerDots(cols: number, rows: number): boolean {
  return cols === LAYER_DOTS.cols && rows === LAYER_DOTS.rows
}

/** Does a dot rectangle sit wholly inside the layer? */
export function dotRectFitsLayer(rect: DotRect): boolean {
  return (
    rect.x >= 0 &&
    rect.y >= 0 &&
    rect.x + rect.w <= LAYER_DOTS.cols &&
    rect.y + rect.h <= LAYER_DOTS.rows
  )
}

/**
 * Footprint of a glyph bitmap in mosaic sub-cells.
 *
 * A sub-cell is one teletext cell divided 2 × 3, so it is 6 × 6.67 px. A 12 × 20 px
 * character is therefore exactly 2 × 3 sub-cells (one cell); an 8 × 8 px terminal
 * glyph needs 2 × 2. Rounding up is deliberate: a glyph occupies every sub-cell it
 * touches.
 */
export function subCellFootprintFromPx(px: { width: number; height: number }): {
  w: number
  h: number
} {
  const w = Math.ceil(px.width / (CELL_DOTS.w * DOT_PX / MOSAIC.cols))
  const h = Math.ceil(px.height / (CELL_DOTS.h * DOT_PX / MOSAIC.rows))
  return { w: Math.max(1, w), h: Math.max(1, h) }
}

/** Footprint of a dot rectangle in mosaic sub-cells. */
export function subCellFootprintFromDots(dots: { w: number; h: number }): {
  w: number
  h: number
} {
  const w = Math.ceil(dots.w / mosaicSubCellDots().w)
  const h = Math.ceil(dots.h / mosaicSubCellDots().h)
  return { w: Math.max(1, w), h: Math.max(1, h) }
}

/** Does a sub-cell footprint at (col,row) fit inside the layer? */
export function footprintFits(col: number, row: number, size: { w: number; h: number }): boolean {
  return col >= 0 && row >= 0 && col + size.w <= LAYER_GRID.cols && row + size.h <= LAYER_GRID.rows
}

/**
 * Footprint of a glyph bitmap in dots.
 *
 * Integer dots are required: a bitmap that is not a whole number of dots cannot be
 * placed without resampling, so this refuses rather than rounding.
 */
export function glyphFootprintDots(px: { width: number; height: number }): {
  w: number
  h: number
} {
  const w = px.width / DOT_PX
  const h = px.height / DOT_PX
  if (!Number.isInteger(w) || !Number.isInteger(h)) {
    throw new Error(
      `glyph ${px.width}×${px.height} px is not a whole number of ${DOT_PX}px dots`,
    )
  }
  return { w, h }
}
