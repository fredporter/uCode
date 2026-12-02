/**
 * UID — the trailing part of a GridCore address, as a prefix code.
 *
 * An address is `L{level}-{uid}`: the level says which scale you are speaking at, and the UID
 * says where inside that level's extent. **Length is precision.** One character carries 4 bits
 * = two bits per axis = exactly **two fractal steps**, so each character divides each axis by
 * four and truncating a UID yields its ancestor.
 *
 * That is why the alphabet is sixteen characters and not thirty-six. A base-36 digit holds
 * 5.17 bits, so a character would cut the fractal path mid-step and truncation would stop
 * meaning "the enclosing area". `0`–`9` and `A`–`F` keep every character on a step boundary.
 *
 * @see docs/GRID_UNIVERSE_MAP_SPEC.md
 */
import { LAYER_DOTS, LAYER_GRID } from '../layers/layer-grid'
import { WORLD_LEVEL_STEP } from './world-stack'

/** Sixteen characters, because each must carry exactly two fractal steps. */
export const UID_ALPHABET = '0123456789ABCDEF'
export const UID_MAX_LENGTH = 10
/** Two bits per axis per character. */
export const STEPS_PER_UID_CHAR = 2
/** The first level with a planet-surface extent; L100 is the system band. */
export const FIRST_SURFACE_LEVEL = 200

export interface Extent {
  lonMin: number
  lonMax: number
  latMin: number
  latMax: number
}

/** Is this a well-formed UID? Uppercase only: case must not change a place. */
export function isUid(value: string): boolean {
  if (value.length < 1 || value.length > UID_MAX_LENGTH) return false
  return Array.from(value).every((character) => UID_ALPHABET.includes(character))
}

/** Fractal steps below the level's extent. */
export function uidSteps(uid: string): number {
  return uid.length * STEPS_PER_UID_CHAR
}

/** Divisions per axis: two per step. */
export function uidDivisions(uid: string): number {
  return 2 ** uidSteps(uid)
}

/**
 * Encode a cell index at a given UID length.
 *
 * Steps run coarsest first, and each step's two bits are ordered `y * 2 + x` — the same
 * convention the mosaic masks use, so one bit order holds across GridCore.
 */
export function encodeUid(xIndex: number, yIndex: number, length: number): string {
  if (!Number.isInteger(length) || length < 1 || length > UID_MAX_LENGTH) {
    throw new Error(`UID length must be an integer 1..${UID_MAX_LENGTH}`)
  }
  const divisions = 4 ** length
  if (!Number.isInteger(xIndex) || !Number.isInteger(yIndex) ||
      xIndex < 0 || yIndex < 0 || xIndex >= divisions || yIndex >= divisions) {
    throw new Error(`UID indices must be integers in 0..${divisions - 1}`)
  }
  const steps = length * STEPS_PER_UID_CHAR
  let out = ''
  for (let character = 0; character < length; character++) {
    let value = 0
    for (let half = 0; half < STEPS_PER_UID_CHAR; half++) {
      const step = character * STEPS_PER_UID_CHAR + half
      const bit = steps - 1 - step
      const quadrant = ((xIndex >> bit) & 1) | (((yIndex >> bit) & 1) << 1)
      value |= quadrant << (half * 2)
    }
    out += UID_ALPHABET[value]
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

/** The extent a level covers on a body, 360° × 180° at L200 and halving each step. */
export function levelExtent(level: number): Extent {
  if (!Number.isInteger(level) || level % WORLD_LEVEL_STEP !== 0) {
    throw new Error(`level must be a multiple of ${WORLD_LEVEL_STEP}`)
  }
  if (level < FIRST_SURFACE_LEVEL) {
    throw new Error(`L${level} is the system band and has no single surface extent; pass one explicitly`)
  }
  const halvings = (level - FIRST_SURFACE_LEVEL) / WORLD_LEVEL_STEP
  const lonSpan = 360 / 2 ** halvings
  const latSpan = lonSpan / 2
  return { lonMin: -lonSpan / 2, lonMax: lonSpan / 2, latMin: -latSpan / 2, latMax: latSpan / 2 }
}

/**
 * Decode a UID into a cell of a level's extent.
 *
 * `extent` defaults to the level's globe-sized extent; pass a tile's bounds to decode inside a
 * body that is tiled rather than mapped once.
 */
export function decodeUid(uid: string, options: { level: number; extent?: Extent }): UidDecode {
  if (!isUid(uid)) throw new Error(`invalid UID ${JSON.stringify(uid)}`)
  const extent = options.extent ?? levelExtent(options.level)
  const steps = uidSteps(uid)
  const divisions = uidDivisions(uid)

  let xIndex = 0
  let yIndex = 0
  for (let step = 0; step < steps; step++) {
    const value = UID_ALPHABET.indexOf(uid[Math.floor(step / STEPS_PER_UID_CHAR)])
    const quadrant = (value >> ((step % STEPS_PER_UID_CHAR) * 2)) & 0b11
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

/** The enclosing UID one character coarser — two fractal steps up. */
export function parentUid(uid: string): string | null {
  return uid.length > 1 ? uid.slice(0, -1) : null
}

/** Does `outer` enclose `inner`? Prefix comparison, which is what the encoding buys. */
export function uidContains(outer: string, inner: string): boolean {
  return isUid(outer) && isUid(inner) && inner.startsWith(outer)
}

/** Degrees per axis for one decoded cell — resolution, not accuracy. */
export function cellSpanDegrees(decoded: UidDecode): { lon: number; lat: number } {
  return {
    lon: (decoded.extent.lonMax - decoded.extent.lonMin) / decoded.divisions,
    lat: (decoded.extent.latMax - decoded.extent.latMin) / decoded.divisions,
  }
}
