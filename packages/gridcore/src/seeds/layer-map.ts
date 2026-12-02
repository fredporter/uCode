/**
 * Layer Map — multi-layer seed dataset schema (ucode-layer-map-v1).
 *
 * A layer map is a grid of gcells (cols × rows), where each cell is a 6-bit
 * sextant pattern (2×3 sub-cells). Layers are sparse cell lists composed
 * bottom-up (terrain → details → entities). The bounds + equirectangular
 * projection let tools map cell coords to lat/lon and vice-versa.
 *
 * Since the layer lattice was pinned, a layer map must be 80 × 75 sub-cells — use
 * `assertLayerMapGrid` and `adoptLayerMapV1` to bring a 40 × 25 document forward.
 *
 * @see seeds/gridcore/layers/*.json
 * @see load-layer-map.ts
 */
import { LAYER_GRID, MOSAIC } from "../layers/layer-grid"

/** Geographic bounds of the map (equirectangular projection). */
export interface LayerMapBounds {
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
}

/** A single sparse cell in a layer. */
export interface LayerMapCell {
  col: number;
  row: number;
  /** 6-bit sextant pattern (0-63); 0 = empty/transparent. */
  pattern: number;
  /** Literal glyph for labels, markers, collision masks, and entities. */
  char?: string;
  /** Optional foreground colour override (palette index 0-7). */
  fg?: number;
  /** Optional background colour override (palette index 0-7). */
  bg?: number;
}

/** A named layer of sparse cells. */
export interface LayerMapLayer {
  id: string;
  name: string;
  /** Default palette colour for this layer's cells. */
  colour: number;
  cells: LayerMapCell[];
}

/** A layer map document (ucode-layer-map-v1). */
export interface LayerMap {
  format: string;
  name: string;
  projection: string;
  bounds: LayerMapBounds;
  cols: number;
  rows: number;
  layers: LayerMapLayer[];
}

/** Predicate: is this a valid ucode-layer-map-v1 document? */
export function isLayerMap(value: unknown): value is LayerMap {
  if (typeof value !== "object" || value === null) return false;
  const map = value as Partial<LayerMap>;
  return (
    map.format === "ucode-layer-map-v2" &&
    typeof map.cols === "number" &&
    typeof map.rows === "number" &&
    isLayerMapGrid(map as Pick<LayerMap, "cols" | "rows">) &&
    Array.isArray(map.layers) &&
    !!map.bounds
  );
}

/** Map a gcell column to its centre longitude (equirectangular). */
export function colToLon(map: LayerMap, col: number): number {
  const { lonMin, lonMax } = map.bounds;
  return lonMin + ((col + 0.5) / map.cols) * (lonMax - lonMin);
}

/** Map a gcell row to its centre latitude (equirectangular). */
export function rowToLat(map: LayerMap, row: number): number {
  const { latMin, latMax } = map.bounds;
  return latMax - ((row + 0.5) / map.rows) * (latMax - latMin);
}

/** Map a longitude to the nearest gcell column. */
export function lonToCol(map: LayerMap, lon: number): number {
  const { lonMin, lonMax } = map.bounds;
  return Math.floor(((lon - lonMin) / (lonMax - lonMin)) * map.cols);
}

/** Map a latitude to the nearest gcell row. */
export function latToRow(map: LayerMap, lat: number): number {
  const { latMin, latMax } = map.bounds;
  return Math.floor(((latMax - lat) / (latMax - latMin)) * map.rows);
}

// ── Layer grid pin and v1 adoption ────────────────────────────────
//
// A layer map is a layer: 80 × 75 mosaic sub-cells (the teletext 2:3 dimension of a
// 40 × 25 page). v1 documents were 40 × 25 character cells whose `pattern` already
// described a 2 × 3 sextant block, so they expand exactly — one v1 cell becomes up to
// six single-dot cells. Nothing is resampled.

/** The only layer map size accepted from here on. */
export const LAYER_MAP_GRID = LAYER_GRID

/** Is this map pinned to the layer grid? */
export function isLayerMapGrid(map: Pick<LayerMap, 'cols' | 'rows'>): boolean {
  return map.cols === LAYER_MAP_GRID.cols && map.rows === LAYER_MAP_GRID.rows
}

/** Throw unless the map is pinned to the layer grid. */
export function assertLayerMapGrid(map: LayerMap): void {
  if (!isLayerMapGrid(map)) {
    throw new Error(
      `layer map ${map.name || '(unnamed)'} is ${map.cols}×${map.rows}; ` +
        `the layer grid is ${LAYER_MAP_GRID.cols}×${LAYER_MAP_GRID.rows}`,
    )
  }
}

/** What an adoption did, so a caller can archive the original and write a receipt. */
export interface LayerMapAdoption {
  map: LayerMap
  migration: {
    from: 'ucode-layer-map-v1-40x25'
    to: 'ucode-layer-map-v2-80x75'
    cellsBefore: number
    cellsAfter: number
    scale: { cols: number; rows: number }
  }
}

/**
 * Adopt a 40 × 25 layer map as 80 × 75.
 *
 * Each v1 cell carries a 6-bit sextant pattern, so it expands into single-dot cells:
 * bit `b` lands at sub-cell `col * 2 + b % 2`, `row * 3 + floor(b / 2)` — the same
 * bit order GridCore uses everywhere (`y * 2 + x`). A cell's colour carries to all of
 * its sub-cells; a literal `char` cell lands on its top-left sub-cell.
 */
export function adoptLayerMapV1(map: LayerMap): LayerMapAdoption {
  const cellsBefore = map.layers.reduce((total, layer) => total + layer.cells.length, 0)
  let cellsAfter = 0

  const layers = map.layers.map((layer) => {
    const cells: LayerMapCell[] = []
    for (const cell of layer.cells) {
      const base = { fg: cell.fg, bg: cell.bg }
      if (cell.char) {
        cells.push({
          ...base,
          char: cell.char,
          col: cell.col * MOSAIC.cols,
          row: cell.row * MOSAIC.rows,
          pattern: 0,
        })
      }
      const pattern = cell.pattern ?? 0
      for (let bit = 0; bit < MOSAIC.cols * MOSAIC.rows; bit++) {
        if ((pattern & (1 << bit)) === 0) continue
        cells.push({
          ...base,
          col: cell.col * MOSAIC.cols + (bit % MOSAIC.cols),
          row: cell.row * MOSAIC.rows + Math.floor(bit / MOSAIC.cols),
          pattern: 1 << bit,
        })
      }
    }
    cellsAfter += cells.length
    return { ...layer, cells }
  })

  return {
    map: {
      ...map,
      cols: LAYER_MAP_GRID.cols,
      rows: LAYER_MAP_GRID.rows,
      layers,
      bounds: map.bounds,
    },
    migration: {
      from: 'ucode-layer-map-v1-40x25',
      to: 'ucode-layer-map-v2-80x75',
      cellsBefore,
      cellsAfter,
      scale: { cols: MOSAIC.cols, rows: MOSAIC.rows },
    },
  }
}

