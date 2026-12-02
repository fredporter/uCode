/**
 * UID — the trailing part of a GridCore address, as a prefix code.
 *
 * An address is `L{level}-{uid}`. The UID carries the depth: **one character is one fractal
 * step**, so each character selects one quadrant of the cell above it, appending a character
 * descends one level, and dropping the last character climbs to the parent.
 *
 * The alphabet is therefore four characters — `0`–`3`, the quadrant itself. A wider alphabet
 * would be denser in characters but break alignment: with sixteen characters one glyph spans
 * two steps, so a single 2×2 step could not be written down, and the level ladder (+100) and the
 * UID ladder would disagree about what one step is.
 *
 * An empty UID is the root: the whole of the level's extent, which is how a body's surface is
 * named before any subdivision.
 *
 * @see docs/GRID_UNIVERSE_MAP_SPEC.md
 */
import { LAYER_DOTS, LAYER_GRID } from '../layers/layer-grid'
import { WORLD_LEVEL_STEP } from './world-stack'

/** Four characters: the quadrant a step selects. */
export const UID_ALPHABET = '0123'
/** Deep enough to reach ~38 m inside a whole-globe L200 extent (2^20 divisions). */
export const UID_MAX_LENGTH = 20
/** One quadrant per character. */
export const STEPS_PER_UID_CHAR = 1
/** The first level with a planet-surface extent; L100 is the system band. */
export const FIRST_SURFACE_LEVEL = 200

export interface Extent {
  lonMin: number
  lonMax: number
  latMin: number
  latMax: number
}

/** Is this a well-formed UID? The empty string is the root of the extent. */
export function isUid(value: string): boolean {
  if (value.length > UID_MAX_LENGTH) return false
  return Array.from(value).every((character) => UID_ALPHABET.includes(character))
}

/** Fractal steps below the level's extent — one per character. */
export function uidSteps(uid: string): number {
  return uid.length * STEPS_PER_UID_CHAR
}

/** Divisions per axis: two per step, so 2^length. */
export function uidDivisions(uid: string): number {
  return 2 ** uidSteps(uid)
}

/**
 * Encode a cell index at a given UID length.
 *
 * Steps run coarsest first and each step's two bits are ordered `y * 2 + x` — the same
 * convention the mosaic masks use, so one bit order holds across GridCore.
 */
export function encodeUid(xIndex: number, yIndex: number, length: number): string {
  if (!Number.isInteger(length) || length < 0 || length > UID_MAX_LENGTH) {
    throw new Error(`UID length must be an integer 0..${UID_MAX_LENGTH}`)
  }
  const divisions = 2 ** length
  if (!Number.isInteger(xIndex) || !Number.isInteger(yIndex) ||
      xIndex < 0 || yIndex < 0 || xIndex >= divisions || yIndex >= divisions) {
    throw new Error(`UID indices must be integers in 0..${divisions - 1}`)
  }
  let out = ''
  for (let step = 0; step < length; step++) {
    const bit = length - 1 - step
    const quadrant = ((xIndex >> bit) & 1) | (((yIndex >> bit) & 1) << 1)
    out += UID_ALPHABET[quadrant]
  }
  return out
}

export interface UidDecode {
  uid: string
  length: number
  steps: number
  divisions: number
  /** Index of the cell inside the level's extent, per axis. */
  xIndex: number
  yIndex: number
  /** The extent searched, and the cell's own bounds inside it. */
  extent: Extent
  bounds: Extent
  /** Position in the 80 × 96 canvas. */
  cell: { col: number; row: number }
  /** Position in the 120 × 160 dot grid. */
  dot: { x: number; y: number }
}

/**
 * The extent a level covers, when the level alone is enough to say so.
 *
 * Only L200 has an extent independent of its address: a body's surface. At L300 and deeper the
 * extent is one quadrant of the parent, and **which** quadrant is chosen by the UID — so the
 * extent cannot be computed from the level alone. Passing it is the caller's job.
 */
export function levelExtent(level: number): Extent {
  if (!Number.isInteger(level) || level % WORLD_LEVEL_STEP !== 0) {
    throw new Error(`level must be a multiple of ${WORLD_LEVEL_STEP}`)
  }
  if (level < FIRST_SURFACE_LEVEL) {
    throw new Error(`L${level} is the system band and has no single surface extent; pass one explicitly`)
  }
  if (level > FIRST_SURFACE_LEVEL) {
    throw new Error(
      `L${level} is one quadrant of L${level - WORLD_LEVEL_STEP}; its extent comes from the parent ` +
      `tile that the UID selects, so pass it explicitly`,
    )
  }
  return { lonMin: -180, lonMax: 180, latMin: -90, latMax: 90 }
}

/**
 * Decode a UID into a cell of a level's extent.
 *
 * `extent` defaults to the level's globe-sized extent at L200; pass a tile's bounds to decode
 * inside a body that is tiled rather than mapped once.
 */
export function decodeUid(uid: string, options: { level: number; extent?: Extent }): UidDecode {
  if (!isUid(uid)) throw new Error(`invalid UID ${JSON.stringify(uid)}`)
  const extent = options.extent ?? levelExtent(options.level)
  const steps = uidSteps(uid)
  const divisions = uidDivisions(uid)

  let xIndex = 0
  let yIndex = 0
  for (const character of uid) {
    const quadrant = UID_ALPHABET.indexOf(character)
    xIndex = (xIndex << 1) | (quadrant & 1)
    yIndex = (yIndex << 1) | ((quadrant >> 1) & 1)
  }

  const lonSpan = extent.lonMax - extent.lonMin
  const latSpan = extent.latMax - extent.latMin
  const bounds: Extent = {
    lonMin: extent.lonMin + (xIndex / divisions) * lonSpan,
    lonMax: extent.lonMin + ((xIndex + 1) / divisions) * lonSpan,
    // y runs south from the northern edge, as the layer grid does.
    latMin: extent.latMax - ((yIndex + 1) / divisions) * latSpan,
    latMax: extent.latMax - (yIndex / divisions) * latSpan,
  }

  return {
    uid,
    length: uid.length,
    steps,
    divisions,
    xIndex,
    yIndex,
    extent,
    bounds,
    cell: {
      col: Math.min(LAYER_GRID.cols - 1, Math.floor((xIndex / divisions) * LAYER_GRID.cols)),
      row: Math.min(LAYER_GRID.rows - 1, Math.floor((yIndex / divisions) * LAYER_GRID.rows)),
    },
    dot: {
      x: Math.min(LAYER_DOTS.cols - 1, Math.floor((xIndex / divisions) * LAYER_DOTS.cols)),
      y: Math.min(LAYER_DOTS.rows - 1, Math.floor((yIndex / divisions) * LAYER_DOTS.rows)),
    },
  }
}

/** The enclosing UID one step coarser — the parent quadrant, or null at the root. */
export function parentUid(uid: string): string | null {
  return uid.length > 0 ? uid.slice(0, -1) : null
}

/** Does `outer` enclose `inner`? Prefix comparison, which is what the encoding buys. */
export function uidContains(outer: string, inner: string): boolean {
  return isUid(outer) && isUid(inner) && inner.startsWith(outer)
}

/**
 * The four children of a UID, in quadrant order `0, 1, 2, 3` — one step down, one character
 * longer. This is the 2 × 2 fractal made addressable.
 */
export function childUids(uid: string): string[] {
  if (!isUid(uid) || uid.length >= UID_MAX_LENGTH) {
    if (!isUid(uid)) throw new Error(`invalid UID ${JSON.stringify(uid)}`)
    throw new Error(`UID already at maximum length ${UID_MAX_LENGTH}`)
  }
  return Array.from(UID_ALPHABET, (character) => uid + character)
}

/** Degrees per axis for one decoded cell — resolution, not accuracy. */
export function cellSpanDegrees(decoded: UidDecode): { lon: number; lat: number } {
  return {
    lon: (decoded.extent.lonMax - decoded.extent.lonMin) / decoded.divisions,
    lat: (decoded.extent.latMax - decoded.extent.latMin) / decoded.divisions,
  }
}
