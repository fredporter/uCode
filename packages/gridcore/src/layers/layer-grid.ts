/**
 * Layer lattice — the single derivation every layer size comes from.
 *
 * A **teletext page** is measured against the classic MODE 7 geometry
 * (40 × 25, `PAGE_CELLS` below). A **layer** is the canvas a page is drawn
 * into, and it is deliberately larger than a page: 40 × 32 cells. The modern
 * reader's 74 × 25 reading-register geometry is a card size, not this
 * lattice's page measure, so it never redefines the pinned canvas.
 *
 *  1. **Mosaic sub-cells** — each cell is 2 × 3 sub-cells, so the canvas is **80 × 96**.
 *     This is the layout grid for mosaic art.
 *  2. **Dots** — each cell is 3 × 5 dots (12 × 20 px ÷ DOT_PX 4), so the canvas is
 *     **120 × 160 dots**. This is the geometry authority: every glyph register is an integer
 *     dot rectangle, so placement maths happens here and layout survives between cell sizes.
 *
 * Why 96 and not the 75 a 25-row page would give: 160 divides by both the 2-dot square pitch
 * (80) and the 10-dot super-cell pitch (16), while 125 divides by neither — the canvas could
 * not be tiled by either register. 80 × 96 also carries four clean 2 × 2 halvings where 75
 * carried none, and it grows the canvas without invalidating a single existing cell. The
 * bottom 7–8 rows are reserved for a HUD or legend below a 24–25 row page, which is exactly
 * why the canvas is no longer derived from the page.
 *
 * One mosaic sub-cell is therefore **1.5 × 1.67 dots** — fractional, by construction, because
 * 2 and 3 do not divide 3 and 5. Anything that mixes the two grids must convert deliberately;
 * `mosaicSubCellDots()` returns the fractions so a caller cannot assume otherwise.
 *
 * @see docs/GRID_UNIVERSE_MAP_SPEC.md
 */
import {
  DOT_PX,
  TALL_CELL,
  registerDotsH,
  registerDotsW,
  type DotRect,
} from "../coordinates/dot"
import { teletextGeometry } from "../teletext/page"

/** Mosaic subdivision of one character cell. */
export const MOSAIC = { cols: 2, rows: 3 } as const

/**
 * The page this layer family is measured against: the classic MODE 7
 * geometry, 40 × 25 character cells. Derived from the sanctioned profiles
 * so the number has one source of truth.
 */
export const PAGE_CELLS = {
  cols: teletextGeometry("classic").cols,
  rows: teletextGeometry("classic").rows,
} as const

/** Dots occupied by one character cell: 12 × 20 px = 3 × 5 dots. */
export const CELL_DOTS = {
  w: registerDotsW(TALL_CELL),
  h: registerDotsH(TALL_CELL),
} as const

/**
 * Canvas size in mosaic sub-cells: 40 × 32 page cells at a 2 × 3 mosaic.
 *
 * Declared, not derived from a page size — see the header. This is the singular grid.
 */
export const LAYER_GRID = { cols: 80, rows: 96 } as const

/** Canvas size in dots — the geometry authority: 120 × 160. */
export const LAYER_DOTS = { cols: 120, rows: 160 } as const

/** Page rows a teletext page occupies at the top of the canvas. */
export const LAYER_CONTENT_PAGE_ROWS = PAGE_CELLS.rows

/**
 * Reserved HUD/legend rows below content: 7 beside a 25-row page, 8 beside a 24-row one.
 * Reserved rather than spare — a surface may not draw content here.
 */
export const LAYER_HUD_PAGE_ROWS = LAYER_GRID.rows / MOSAIC.rows - LAYER_CONTENT_PAGE_ROWS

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
