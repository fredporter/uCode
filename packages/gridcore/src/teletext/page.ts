/**
 * Teletext page geometry — the leaf constants.
 *
 * A teletext page is 40 × 25 character cells. They live in their own module so
 * the layer lattice (`layers/layer-grid`) can measure a page without importing
 * the control-code interpreter. The interpreter reads the seed barrel, and the
 * seed barrel reads the lattice, so importing the surface from here closed a
 * cycle that left `LAYER_GRID` in its temporal dead zone at runtime.
 *
 * @see docs/GRID_CELL_ALGEBRA.md
 */

/** Default teletext page width in character cells. */
export const DEFAULT_TELETEXT_COLS = 40;

/** Default teletext page height in character cells. */
export const DEFAULT_TELETEXT_ROWS = 25;

/**
 * The two sanctioned teletext page profiles.
 *
 * Wide (80 × 25) is the modern 16:9 profile; classic (40 × 25) is the
 * traditional teletext layout and the fallback for narrow screens.
 */
export type TeletextProfile = "wide" | "classic";

export interface TeletextGeometry {
  profile: TeletextProfile;
  cols: number;
  rows: number;
}

/** Single source of truth for teletext page geometry. */
export const TELETEXT_PROFILES: Record<TeletextProfile, TeletextGeometry> = {
  wide: { profile: "wide", cols: 80, rows: 25 },
  classic: { profile: "classic", cols: 40, rows: 25 },
};

/** Resolve a profile to its fixed page geometry. */
export function teletextGeometry(profile: TeletextProfile): TeletextGeometry {
  return TELETEXT_PROFILES[profile];
}
