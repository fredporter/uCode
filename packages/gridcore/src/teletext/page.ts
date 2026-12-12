/**
 * Teletext page geometry — the leaf constants.
 *
 * The sanctioned profiles live here as the single source of truth, in their
 * own module so peers can measure a page without importing the control-code
 * interpreter (which reads the seed barrel, which reads the lattice — so
 * importing the surface from a settings module closed a cycle). Everything
 * that needs a starting size derives it from `DEFAULT_TELETEXT_PROFILE`
 * rather than restating a number: the modern reader is the 74 × 25 reading
 * register; 40 × 25 MODE 7 (`classic`) is the compatibility view.
 *
 * @see docs/UCODE_ARCHITECTURE.md
 */

/** Default teletext page width: the reading profile's 74 columns. */
export const DEFAULT_TELETEXT_COLS = 74;

/** Default teletext page height in character cells. */
export const DEFAULT_TELETEXT_ROWS = 25;

/**
 * The sanctioned teletext page profiles.
 *
 * - `reading` (74 × 25) is the modern 16:9 reading register and the default
 *   vault-reader geometry (`docs/UCODE_ARCHITECTURE.md`: "The modern Teletext
 *   vault reader is 74x25 reading-register cells"). At 3×5 dots per cell it
 *   tiles the 16:9 lattice exactly (74 × 3 = 222 dots wide, 25 × 5 = 125 dots
 *   tall; 222:125 ≈ 16:9).
 * - `wide` (80 × 25) is the After Hours art geometry: exported editions are
 *   80 columns of mosaic art, so that collection keeps its own profile.
 * - `classic` (40 × 25) is authentic MODE 7, retained as the runtime
 *   compatibility view and the narrow-screen fallback — never the default.
 */
export type TeletextProfile = "reading" | "wide" | "classic";

export interface TeletextGeometry {
  profile: TeletextProfile;
  cols: number;
  rows: number;
}

/** Single source of truth for teletext page geometry. */
export const TELETEXT_PROFILES: Record<TeletextProfile, TeletextGeometry> = {
  reading: { profile: "reading", cols: 74, rows: 25 },
  wide: { profile: "wide", cols: 80, rows: 25 },
  classic: { profile: "classic", cols: 40, rows: 25 },
};

/** The default modern reader profile (74 × 25 reading register). */
export const DEFAULT_TELETEXT_PROFILE: TeletextProfile = "reading";

/** Resolve a profile to its fixed page geometry. */
export function teletextGeometry(profile: TeletextProfile): TeletextGeometry {
  return TELETEXT_PROFILES[profile];
}

/**
 * Remainder-aware FASTEXT stripe layout.
 *
 * At 74 columns over four links this is 19/19/18/18, so the rightmost stripe
 * still owns the final column. Every consumer — the reader renderer, the
 * control-code surface, and the semantic lattice regions — must agree on
 * these boundaries, so they all call this one helper.
 */
export function fasttextSegments(
  cols: number,
  count: number,
): { start: number; width: number }[] {
  const n = Math.max(1, count);
  const base = Math.floor(cols / n);
  const remainder = cols - base * n;
  return Array.from({ length: n }, (_, index) => ({
    start: index * base + Math.min(index, remainder),
    width: base + (index < remainder ? 1 : 0),
  }));
}
