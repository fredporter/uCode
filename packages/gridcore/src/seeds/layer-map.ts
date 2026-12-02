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
import type { BlendMode } from "../layers/LayerComposer"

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
  /**
   * Elevation in metres above the map's datum, for relief shading and collision.
   *
   * Optional rather than defaulted to 0: a map that was never surveyed and a map surveyed
   * flat are different facts, and a v2 document must not gain a `z` it never had by being
   * written out again.
   */
  z?: number;
}

/** A named layer of sparse cells. */
export interface LayerMapLayer {
  id: string;
  name: string;
  /** Default palette colour for this layer's cells. */
  colour: number;
  /**
   * Presentation state. A seed may omit all of it, in which case the composer's defaults
   * apply; an edited project carries it so a saved map reopens looking like it was left.
   */
  visible?: boolean;
  opacity?: number;
  blendMode?: BlendMode;
  locked?: boolean;
  cells: LayerMapCell[];
}

/**
 * The current layer map format. v3 adds optional per-cell elevation.
 *
 * Unlike the world stack, a layer map carries no separate `version` field: the format
 * string is the discriminator, which is why every adoption below rewrites it.
 */
export const LAYER_MAP_FORMAT = 'ucode-layer-map-v3' as const

/** Elevation accepted on a cell, in metres. Mariana Trench to Everest, with headroom. */
export const ELEVATION_LIMITS = { min: -11_000, max: 9_000 } as const

/**
 * A layer map document.
 *
 * v1 was 40 × 25 character cells, v2 pinned 80 × 75 sub-cells, and v3 adds `z`. Earlier
 * documents are adopted, never reinterpreted — see `adoptLayerMapV1` and
 * `adoptLayerMapV2`.
 */
export interface LayerMap {
  format: string;
  name: string;
  projection: string;
  bounds: LayerMapBounds;
  cols: number;
  rows: number;
  layers: LayerMapLayer[];
}

/** Is this elevation usable on a cell? */
export function isElevation(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) &&
    value >= ELEVATION_LIMITS.min && value <= ELEVATION_LIMITS.max
}

/** Predicate: is this a valid ucode-layer-map-v3 document? */
export function isLayerMap(value: unknown): value is LayerMap {
  if (typeof value !== 'object' || value === null) return false;
  const map = value as Partial<LayerMap>;
  if (
    map.format !== LAYER_MAP_FORMAT ||
    typeof map.cols !== 'number' ||
    typeof map.rows !== 'number' ||
    !isLayerMapGrid(map as Pick<LayerMap, 'cols' | 'rows'>) ||
    !Array.isArray(map.layers) ||
    !map.bounds
  ) return false;
  // Elevation is checked where it appears, so a document cannot smuggle a NaN or a
  // 40,000 m summit into a seed that a renderer will treat as real.
  return map.layers.every(layer =>
    Array.isArray(layer.cells) && layer.cells.every(cell => cell.z === undefined || isElevation(cell.z)),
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

/**
 * Does this document store single-dot cells rather than 40 × 25 sextant cells?
 *
 * v2 already split each sextant into single-dot cells, so v3 reads the same way. A loader
 * that branches on the format string keeps a copy of this knowledge and drifts; this is the
 * one place that answers it.
 */
export function isExpandedLayerMap(map: Pick<LayerMap, 'format'>): boolean {
  return map.format === LAYER_MAP_FORMAT || map.format === 'ucode-layer-map-v2'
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
    to: 'ucode-layer-map-v3-80x75'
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
 *
 * The adopted document is relabelled `ucode-layer-map-v3`. It used not to be, which left
 * a map whose contents were 80 × 75 but whose `format` still said v1 — so a loader
 * choosing how to read patterns by format would render it unexpanded.
 */
export function adoptLayerMapV1(map: LayerMap): LayerMapAdoption {
  const cellsBefore = map.layers.reduce((total, layer) => total + layer.cells.length, 0)
  let cellsAfter = 0

  const layers = map.layers.map((layer) => {
    const cells: LayerMapCell[] = []
    for (const cell of layer.cells) {
      const base = { fg: cell.fg, bg: cell.bg, z: cell.z }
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
      format: LAYER_MAP_FORMAT,
      cols: LAYER_MAP_GRID.cols,
      rows: LAYER_MAP_GRID.rows,
      layers,
      bounds: map.bounds,
    },
    migration: {
      from: 'ucode-layer-map-v1-40x25',
      to: 'ucode-layer-map-v3-80x75',
      cellsBefore,
      cellsAfter,
      scale: { cols: MOSAIC.cols, rows: MOSAIC.rows },
    },
  }
}


/** What a v2 → v3 adoption did. */
export interface LayerMapElevationAdoption {
  map: LayerMap
  migration: {
    from: 'ucode-layer-map-v2'
    to: 'ucode-layer-map-v3'
    layers: number
    cells: number
    /** Cells that actually carry elevation — usually none in a v2 document. */
    surveyed: number
  }
}

/**
 * Adopt a v2 layer map as v3.
 *
 * v2 already pinned 80 × 75 and had nowhere to record height, so nothing is resampled:
 * cells carry over unchanged, any `z` a hand-edited document already holds is kept, and
 * `surveyed` reports how many cells carry elevation. A v1 document is refused rather than
 * expanded here, because that adoption also changes the size — one at a time, and say so.
 */
export function adoptLayerMapV2(value: unknown): LayerMapElevationAdoption {
  const legacy = value as Partial<LayerMap> & { format?: unknown }
  if (!legacy || typeof legacy !== 'object') throw new Error('Invalid layer map')
  if (legacy.format === 'ucode-layer-map-v1') {
    throw new Error('v1 layer map must be adopted with adoptLayerMapV1')
  }
  if (legacy.format !== 'ucode-layer-map-v2') throw new Error('Unsupported layer map format')
  if (legacy.cols !== LAYER_MAP_GRID.cols || legacy.rows !== LAYER_MAP_GRID.rows) {
    throw new Error(`v2 layer map must be ${LAYER_MAP_GRID.cols}×${LAYER_MAP_GRID.rows} sub-cells`)
  }
  if (!Array.isArray(legacy.layers)) throw new Error('Invalid layer map')

  const layers = legacy.layers.map(layer => ({ ...layer, cells: layer.cells.map(cell => ({ ...cell })) }))
  const cells = layers.reduce((total, layer) => total + layer.cells.length, 0)
  const surveyed = layers.reduce(
    (total, layer) => total + layer.cells.filter(cell => cell.z !== undefined).length,
    0,
  )

  const map: LayerMap = { ...(legacy as LayerMap), format: LAYER_MAP_FORMAT, layers }
  if (!isLayerMap(map)) throw new Error('Invalid layer map document')
  return {
    map,
    migration: {
      from: 'ucode-layer-map-v2',
      to: 'ucode-layer-map-v3',
      layers: layers.length,
      cells,
      surveyed,
    },
  }
}

/**
 * Elevation at one cell, from the first layer that surveys it.
 *
 * Only cells carrying `z` count. A cell that exists but was never surveyed must not read
 * as sea level — "flat" and "unknown" are different answers for shading and for collision.
 */
export function elevationAt(map: LayerMap, col: number, row: number): number | null {
  for (const layer of map.layers) {
    for (const cell of layer.cells) {
      if (cell.col === col && cell.row === row && cell.z !== undefined) return cell.z
    }
  }
  return null
}

/** How much of a map has been surveyed, and the height range it covers. */
export function elevationExtent(map: LayerMap): {
  surveyed: number
  cells: number
  min: number | null
  max: number | null
} {
  let surveyed = 0
  let cells = 0
  let min: number | null = null
  let max: number | null = null
  for (const layer of map.layers) {
    for (const cell of layer.cells) {
      cells += 1
      if (cell.z === undefined) continue
      surveyed += 1
      min = min === null ? cell.z : Math.min(min, cell.z)
      max = max === null ? cell.z : Math.max(max, cell.z)
    }
  }
  return { surveyed, cells, min, max }
}

