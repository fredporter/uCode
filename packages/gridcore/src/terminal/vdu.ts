// BBC VDU subset for the stream surface (decision D7).
//
// BBC BASIC Console output in practice is ANSI/VT100; the VDU sequences that
// reach the Terminal are consumed here so their parameter bytes never leak as
// glyphs. Implemented: VDU 17 (text colour, 128+colour = foreground in MODE 7
// ordering) and VDU 31 (TAB x,y — cursor placement). Everything else is
// consumed with its correct parameter count and otherwise ignored (D7):
//   0 ignored · 1 (sound, 3 params) · 2-6 (graphics, 4) · 7 bell ·
//   8 backspace · 10 LF · 11 home · 12 clear · 13 CR · 14 page ·
//   15 ?? · 16 clear graphics · 18 (gcol, 2) · 19 (colour redefine, 5) ·
//   20 reset colours · 21 flush · 22 (mode, 1) · 23 (def, 8) · 24 (graphics
//   origin, 4) · 25 (line, 5) · 26 text home · 27 esc · 28 (text window, 4) ·
//   29 (text origin, 2) · 30 home · 32 space (printable, handled by caller) ·
//   >=32 printable glyph.
//
// Sprint 2 T3 probe (deferred, not implemented): there is no `dw`
// (double-width) field on the shared cell contract (`geometry/cell.ts` /
// `buffer/cell.ts` carry `blink`/`dh` only — see the crosswalk in
// `docs/GRIDCORE_DISPLAY_SPRINTS.md`), and VDU 13 (CR), 28 (text window)
// and 29 (text origin) are arity-safe skips here, so double-width and
// double-height Terminal rendering stay deferred to a successor card.
// The probe tests in `terminal-surface.test.ts` pin this skip semantics.
//   29 (text origin, 2) · 30 home · 32 space (printable, handled by caller) ·
//   >=32 printable glyph.

export interface VduState {
  /** Foreground palette index 0-7 from the last VDU 17, or null if none. */
  fg: number | null;
  /** Cursor placement from the last VDU 31, or null if none. */
  tab: { x: number; y: number } | null;
}

export function createVduState(): VduState {
  return { fg: null, tab: null };
}

export function resetVduState(state: VduState): VduState {
  state.fg = null;
  state.tab = null;
  return state;
}

/** Parameter counts for VDU codes with fixed arities (D7 safe-skip table). */
export const VDU_PARAM_COUNTS: Readonly<Record<number, number>> = {
  1: 3,
  2: 4,
  3: 4,
  4: 4,
  5: 4,
  6: 4,
  17: 1,
  18: 2,
  19: 5,
  22: 1,
  23: 8,
  24: 4,
  25: 5,
  28: 4,
  29: 2,
  31: 2,
};

/**
 * Consume one VDU sequence from a stream.
 *
 * `data` begins at the VDU code byte. Returns the number of bytes consumed
 * (code + parameters), or 0 when the sequence is incomplete and more stream
 * bytes are needed. Implemented codes update `state`; all others are skipped
 * with their correct parameter counts and never emitted as glyphs.
 */
export function consumeVdu(
  data: string,
  state: VduState,
): { consumed: number } | null {
  if (data.length < 1) return null;
  const code = data.charCodeAt(0);
  const arity = VDU_PARAM_COUNTS[code] ?? 0;
  if (data.length < 1 + arity) return null;
  const params: number[] = [];
  for (let i = 0; i < arity; i++) params.push(data.charCodeAt(1 + i));
  if (code === 17 && params.length === 1) {
    // VDU 17,n: n >= 128 selects foreground colour n-128 (MODE 7 palette
    // ordering matches ANSI 30-37); n < 128 is background in BBC terms, kept
    // as-is for the caller rather than guessed.
    state.fg = params[0] >= 128 ? params[0] - 128 : params[0];
  } else if (code === 31 && params.length === 2) {
    state.tab = { x: params[0], y: params[1] };
  }
  return { consumed: 1 + arity };
}
