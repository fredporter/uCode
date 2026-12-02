import { describe, expect, it } from 'vitest'
import {
  CELL_DOTS,
  LAYER_DOTS,
  LAYER_GRID,
  LAYER_HUD_PAGE_ROWS,
  LAYER_PX,
  MOSAIC,
  PAGE_CELLS,
  dotRectFitsLayer,
  footprintFits,
  glyphFootprintDots,
  subCellFootprintFromDots,
  subCellFootprintFromPx,
  isLayerDots,
  isLayerGrid,
  layerCellDotRect,
  layerCellMosaicRect,
  layerDotsFor,
  layerGridFor,
  mosaicSubCellDots,
} from '../src/layers/layer-grid'

describe('layer lattice', () => {
  it('declares an 80 × 96 canvas and 120 × 160 dots', () => {
    expect(PAGE_CELLS).toEqual({ cols: 40, rows: 25 })
    expect(MOSAIC).toEqual({ cols: 2, rows: 3 })
    expect(LAYER_GRID).toEqual({ cols: 80, rows: 96 })
    expect(CELL_DOTS).toEqual({ w: 3, h: 5 })
    expect(LAYER_DOTS).toEqual({ cols: 120, rows: 160 })
    expect(LAYER_PX).toEqual({ w: 480, h: 640 })
    // The bottom rows are reserved for a HUD, not content: 32 page rows less a 25-row page.
    expect(LAYER_HUD_PAGE_ROWS).toBe(7)
  })

  it('maps a cell to 2 × 3 sub-cells and 3 × 5 dots', () => {
    expect(layerCellMosaicRect(0, 0)).toEqual({ x: 0, y: 0, w: 2, h: 3 })
    expect(layerCellMosaicRect(39, 24)).toEqual({ x: 78, y: 72, w: 2, h: 3 })
    expect(layerCellDotRect(0, 0)).toEqual({ x: 0, y: 0, w: 3, h: 5 })
    expect(layerCellDotRect(39, 24)).toEqual({ x: 117, y: 120, w: 3, h: 5 })
  })

  it('keeps every cell inside both extents', () => {
    for (let col = 0; col < PAGE_CELLS.cols; col++) {
      for (let row = 0; row < PAGE_CELLS.rows; row++) {
        const mosaic = layerCellMosaicRect(col, row)
        expect(mosaic.x + mosaic.w).toBeLessThanOrEqual(LAYER_GRID.cols)
        expect(mosaic.y + mosaic.h).toBeLessThanOrEqual(LAYER_GRID.rows)
        expect(dotRectFitsLayer(layerCellDotRect(col, row))).toBe(true)
      }
    }
  })

  it('states that a mosaic sub-cell is fractional in dots', () => {
    // 2 and 3 do not divide 3 and 5, so the grids are not commensurable: mosaic art
    // is rasterised, never used to place a glyph.
    const sub = mosaicSubCellDots()
    expect(sub).toEqual({ w: 1.5, h: 5 / 3 })
    expect(Number.isInteger(sub.w)).toBe(false)
    expect(Number.isInteger(sub.h)).toBe(false)
  })

  it('sizes glyphs by their own register', () => {
    expect(glyphFootprintDots({ width: 8, height: 8 })).toEqual({ w: 2, h: 2 })
    expect(glyphFootprintDots({ width: 12, height: 12 })).toEqual({ w: 3, h: 3 })
    expect(glyphFootprintDots({ width: 12, height: 20 })).toEqual({ w: 3, h: 5 })
    expect(() => glyphFootprintDots({ width: 10, height: 10 })).toThrow(/not a whole number/)
  })

  it('sizes sub-cell footprints from pixels and from dots', () => {
    // A 12 × 20 px character is exactly one teletext cell = 2 × 3 sub-cells.
    expect(subCellFootprintFromPx({ width: 12, height: 20 })).toEqual({ w: 2, h: 3 })
    // 8 × 8 px terminal glyph: 1.33 × 1.2 sub-cells, rounded up to 2 × 2.
    expect(subCellFootprintFromPx({ width: 8, height: 8 })).toEqual({ w: 2, h: 2 })
    // 12 × 12 px: 2 × 1.8 sub-cells → 2 × 2.
    expect(subCellFootprintFromPx({ width: 12, height: 12 })).toEqual({ w: 2, h: 2 })
    // Dots: one sub-cell is 1.5 × 1.67, so a 3 × 3 dot glyph needs 2 × 2.
    expect(subCellFootprintFromDots({ w: 3, h: 3 })).toEqual({ w: 2, h: 2 })
    expect(subCellFootprintFromDots({ w: 3, h: 5 })).toEqual({ w: 2, h: 3 })
  })

  it('knows when a footprint fits', () => {
    expect(footprintFits(0, 0, { w: 2, h: 3 })).toBe(true)
    expect(footprintFits(78, 72, { w: 2, h: 3 })).toBe(true)
    expect(footprintFits(79, 72, { w: 2, h: 3 })).toBe(false)
    expect(footprintFits(-1, 0, { w: 1, h: 1 })).toBe(false)
  })

  it('recognises its own extents only', () => {
    expect(isLayerGrid(80, 96)).toBe(true)
    expect(isLayerGrid(80, 24)).toBe(false)
    expect(isLayerDots(120, 160)).toBe(true)
    expect(isLayerDots(80, 75)).toBe(false)
  })

  it('generalises to other page sizes', () => {
    expect(layerGridFor({ cols: 40, rows: 24 })).toEqual({ cols: 80, rows: 72 })
    expect(layerDotsFor({ cols: 40, rows: 24 })).toEqual({ cols: 120, rows: 120 })
  })
})
