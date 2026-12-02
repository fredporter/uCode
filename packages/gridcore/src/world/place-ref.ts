/**
 * PlaceRef — `ANCHOR:SPACE:L{level}-{uid}`.
 *
 * The anchor separates work from play (`EARTH` from `GAME`), the space says which surface or
 * virtual layer, the level is a scale band, and the UID is a prefix position inside that band's
 * extent.
 *
 * There is **no vertical suffix**. The March 2026 vocabulary note proposed `L300-AJ11-Z1`; Z and
 * scale belong to uCodePlus, so a `-Z` here is rejected by name rather than by accident — a
 * retired form deserves a sentence, not "invalid".
 *
 * @see docs/GRID_UNIVERSE_MAP_SPEC.md
 */
import { isUid, UID_ALPHABET, UID_MAX_LENGTH } from './uid'
import { WORLD_LEVEL_STEP } from './world-stack'

/** Surface: a body's real ground. */
export const SPACE_SURFACE = 'SUR' as const
/** Virtual: an authored play space on the same geometry. */
export const SPACE_VIRTUAL = 'VRT' as const
export const SPACES = [SPACE_SURFACE, SPACE_VIRTUAL] as const

export type Space = (typeof SPACES)[number]

export interface PlaceRef {
  anchor: string
  space: Space
  level: number
  uid: string
}

const ANCHOR = /^[A-Z]{2,8}$/
const SHAPE = /^([A-Za-z]{2,8}):([A-Za-z]{3}):L(\d+)(?:-(.*))?$/

/** Why this string is not a PlaceRef, or null when it is one. */
export function placeRefProblem(value: string): string | null {
  const trimmed = value.trim()
  // The retired form gets its own answer: a design change deserves a sentence, not "invalid".
  if (/-Z-?\d*$/i.test(trimmed)) {
    return 'a vertical suffix is retired for uCode addresses; Z and scale belong to uCodePlus'
  }
  const match = SHAPE.exec(trimmed)
  if (!match) return 'expected ANCHOR:SPACE:L{level}-{uid}'
  const [, anchor, space, levelText, uidText] = match
  const uid = uidText ?? ''
  if (!ANCHOR.test(anchor)) return `anchor ${JSON.stringify(anchor)} must be 2-8 uppercase letters`
  if (!SPACES.includes(space as Space)) return `space ${JSON.stringify(space)} must be one of ${SPACES.join(', ')}`
  const level = Number(levelText)
  if (!Number.isInteger(level) || level % WORLD_LEVEL_STEP !== 0) {
    return `level ${levelText} must be a multiple of ${WORLD_LEVEL_STEP}`
  }
  if (!isUid(uid)) {
    const offending = Array.from(uid).find((character) => !UID_ALPHABET.includes(character))
    return offending
      ? `UID character ${JSON.stringify(offending)} is not a quadrant digit; the UID uses ${UID_ALPHABET} only`
      : `UID must be 0..${UID_MAX_LENGTH} characters, given ${uid.length}`
  }
  return null
}

/** Parse, or null when the string is not a PlaceRef. */
export function parsePlaceRef(value: string): PlaceRef | null {
  if (placeRefProblem(value) !== null) return null
  const [, anchor, space, levelText, uidText] = SHAPE.exec(value.trim())!
  return { anchor, space: space as Space, level: Number(levelText), uid: uidText ?? '' }
}

/** Format, refusing to produce a string that would not parse. An empty UID is the root. */
export function formatPlaceRef(ref: PlaceRef): string {
  const value = `${ref.anchor}:${ref.space}:L${ref.level}${ref.uid ? `-${ref.uid}` : ''}`
  const problem = placeRefProblem(value)
  if (problem !== null) throw new Error(`invalid PlaceRef: ${problem}`)
  return value
}

/** Two references are in the same place when anchor, space and UID agree; level only scales. */
export function samePlace(a: PlaceRef, b: PlaceRef): boolean {
  return a.anchor === b.anchor && a.space === b.space && (a.uid.startsWith(b.uid) || b.uid.startsWith(a.uid))
}
