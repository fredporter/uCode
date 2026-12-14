/**
 * Shared cross-surface contract (Sprint F5 CP3).
 *
 * One tested home for the values every surface must agree on, instead of
 * each widget restating them: the 16:9 geometry in lattice dots per register,
 * the minimum coarse-pointer target, the forced-colour palette mapping, the
 * keyboard-visible focus outline, and the register of surface-specific
 * character/input forks that remain (each with its explicit compatibility
 * reason and the test that witnesses it — the F5 exit gate).
 *
 * Pure functions of explicit inputs, like the rest of `interaction/`, so the
 * viewport widgets and host surfaces resolve the same numbers and colours.
 */

/** Lattice dots per cell for each register (square 2×2, reading 3×5). */
export const REGISTER_DOTS = {
  square: { w: 2, h: 2 },
  reading: { w: 3, h: 5 },
} as const

export type SurfaceRegister = keyof typeof REGISTER_DOTS

/** The pinned 16:9 lattice extent every modern surface tiles (dots). */
export const SURFACE_LATTICE = { widthDots: 222, heightDots: 125 } as const

export interface SurfaceGeometry {
  register: SurfaceRegister
  cols: number
  rows: number
  widthDots: number
  heightDots: number
  /** Content aspect ratio (width/height in dots); ~16/9 for every register. */
  aspectRatio: number
}

/** Exact 16:9 tiling for a register (floor to whole cells). */
export function surfaceGeometry(register: SurfaceRegister): SurfaceGeometry {
  const dots = REGISTER_DOTS[register]
  const cols = Math.floor(SURFACE_LATTICE.widthDots / dots.w)
  const rows = Math.floor(SURFACE_LATTICE.heightDots / dots.h)
  const widthDots = cols * dots.w
  const heightDots = rows * dots.h
  return { register, cols, rows, widthDots, heightDots, aspectRatio: widthDots / heightDots }
}

/** Desktop/touch sizes the F5 matrix pins (container px). Widths are 16:9. */
export const SURFACE_MATRIX_SIZES = [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'touch', width: 800, height: 450 },
  { name: 'narrow', width: 480, height: 270 },
] as const

export type SurfaceMatrixSize = (typeof SURFACE_MATRIX_SIZES)[number]

/** Minimum touch target edge (CSS px) for coarse-pointer controls. */
export const MIN_COARSE_TARGET_PX = 44

/** Coarse-pointer expansion in lattice dots for region hit-testing. */
export const COARSE_REGION_EXPANSION_DOTS = 1

export interface TargetSize {
  widthPx: number
  heightPx: number
}

/**
 * Size a control to the coarse-pointer minimum when a coarse pointer is
 * reported, leaving fine-pointer layout untouched. Pure so every toolbar
 * (editors, glyph panel, tab host) applies the same rule.
 */
export function coarseTargetSize(size: TargetSize, coarsePointer: boolean): TargetSize {
  if (!coarsePointer) return { ...size }
  return {
    widthPx: Math.max(size.widthPx, MIN_COARSE_TARGET_PX),
    heightPx: Math.max(size.heightPx, MIN_COARSE_TARGET_PX),
  }
}

/** True when a control meets the coarse-pointer minimum (44×44 CSS px). */
export function meetsCoarseTarget(size: TargetSize): boolean {
  return size.widthPx >= MIN_COARSE_TARGET_PX && size.heightPx >= MIN_COARSE_TARGET_PX
}

/**
 * Whether a host media probe reports a coarse pointer or a forced-colour
 * scheme. Same safe-read contract as `mediaPrefersReducedMotion`: an absent
 * or throwing probe resolves to false (fine pointer / no forced colours).
 */
export function mediaQueryMatches(
  get: () => { matches: boolean } | null | undefined,
): boolean {
  try {
    return get()?.matches === true
  } catch {
    return false
  }
}


export type ForcedColourScheme = 'none' | 'active'

/**
 * Forced-colour (Windows High Contrast) palette mapping. Under forced
 * colours the UA overrides backgrounds; text must use a system colour so
 * glyphs stay visible, and the cursor/selection outline uses `Highlight`.
 */
export const FORCED_COLOUR_PALETTE: readonly string[] = [
  'CanvasText', 'CanvasText', 'CanvasText', 'CanvasText',
  'CanvasText', 'CanvasText', 'CanvasText', 'CanvasText',
]

export const FORCED_COLOUR_BACKGROUND = 'Canvas'
export const FORCED_COLOUR_FOCUS = 'Highlight'
export const FORCED_COLOUR_PRESSED = 'HighlightText'

/** Resolve fg/bg CSS colours under a forced-colour scheme. */
export function forcedColourColors(
  scheme: ForcedColourScheme,
  fg: string,
  bg: string,
): { fg: string; bg: string } {
  if (scheme !== 'active') return { fg, bg }
  return { fg: 'CanvasText', bg: FORCED_COLOUR_BACKGROUND }
}

/** Outline colour for a visible focus/pressed rect under a scheme. */
export function focusOutlineColor(
  scheme: ForcedColourScheme,
  pressed: boolean,
): string {
  if (scheme === 'active') return pressed ? FORCED_COLOUR_PRESSED : FORCED_COLOUR_FOCUS
  return pressed ? 'rgba(255,255,0,0.95)' : 'rgba(255,255,255,0.95)'
}

/**
 * Keyboard-visible focus contract for DOM controls: a 2px `outline` in the
 * theme canvas colour, offset so it never clips into the control box.
 */
export const FOCUS_VISIBLE_STYLE = {
  outlineStyle: 'solid',
  outlineWidth: '2px',
  outlineColor: 'CanvasText',
  outlineOffset: '2px',
} as const


/**
 * Register of remaining surface-specific character/input forks (F5 exit:
 * "no surface-specific character or input fork remains without an explicit
 * compatibility reason and test"). Byte-protocol `charCodeAt` peeks (ANSI/VDU
 * parsing, the mosaic seed hash, the teletext control-code interpreter) are
 * deliberately excluded — they are byte protocols, not character handling,
 * and stay documented at their call sites.
 */
export interface SurfaceFork {
  id: string
  surface: string
  reason: string
  test: string
}

export const SURFACE_FORKS: readonly SurfaceFork[] = [
  {
    id: 'remote-pty-byte-stream',
    surface: 'Terminal (remote PTY)',
    reason:
      'The remote PTY is a raw byte stream (Sprint 2 T4 / B0): keys already ' +
      'resolved to bytes by the shell travel byte-for-byte, while local-mode ' +
      'typing is grapheme-safe. The split is the transport contract, and ' +
      'remote text insertion still iterates grapheme clusters (no split ' +
      'surrogates reach the socket).',
    test: 'packages/viewport-renderer/test/terminal-widget.test.ts',
  },
  {
    id: 'teletext-control-codes',
    surface: 'Teletext (control-code surface)',
    reason:
      'MODE 7 control codes are single bytes < 0x20 interpreted before any ' +
      'grapheme handling; the modern reader path consumes grapheme-safe ' +
      'strings through the canonical catalogue. The interpreter must stay ' +
      'byte-oriented to remain authentic.',
    test: 'packages/gridcore/test/teletext-control.test.ts',
  },
  {
    id: 'ansi-vdu-byte-protocol',
    surface: 'Terminal (ANSI/VDU stream parser)',
    reason:
      'ANSI and BBC VDU escape sequences are byte protocols: `charCodeAt` ' +
      'peeks at the leading byte only to decide sequence boundaries. ' +
      'Printable text after the prefix is consumed whole by the surface.',
    test: 'packages/gridcore/test/ansi.test.ts',
  },
  {
    id: 'classic-mode7-geometry',
    surface: 'Teletext (classic 40x25 profile)',
    reason:
      'Authentic MODE 7 is 40x25, not the modern 74x25 reading register; ' +
      'the classic profile is the compatibility view and never the default. ' +
      'Geometry lives in teletext/page.ts as the single source.',
    test: 'packages/gridcore/test/reader-golden.test.ts',
  },
  {
    id: 'capsule-runtime-boundary',
    surface: 'Capsule surfaces (NetHack/Repton/Elite/Eamon/uConstruct)',
    reason:
      'Capsules are host-owned runtimes behind the RuntimeBridge command ' +
      'surface (CAPSULE.LIST/GET/RUN); GridCore supplies only the shared ' +
      'character/input vocabulary, never a capsule renderer. No capsule ' +
      'surface forks character handling inside this repository.',
    test: 'packages/gridcore/test/sonic-commands.test.ts',
  },
] as const
