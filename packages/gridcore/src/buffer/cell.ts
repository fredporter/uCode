/**
 * Display cell for 2D buffers (editors).
 *
 * One attribute contract, shared with `geometry/Cell`: `char/fg/bg` are
 * required here (optional on `Cell`, normalized by `cellToBuffer`), plus
 * `bold/blink/dh/dw/mosaic/width/concealed`. Canonical names are `blink`
 * (teletext flash; the interpreter's local `flash` state maps to it), `dh`
 * (double-height half; local `doubleHeight` maps to it), `dw` (double-width
 * half) and `concealed` (teletext CONCEAL). `width` is a per-cell CSS-px
 * render width, distinct from the `dw` display flag. Spatial-only fields
 * of `Cell` (`coord/x/y/layer/qrGrid/storage/pixels`) are deliberately not
 * carried here; see `buffer/convert.ts`.
 */
export interface GridCell {
  char: string;
  fg: number;
  bg: number;
  bold?: boolean;
  /** Teletext flash (blink). */
  blink?: boolean;
  /** Double-height glyph half. */
  dh?: "top" | "bottom";
  /** Double-width glyph half (left draws the glyph over two cells). */
  dw?: "left" | "right";
  /** Mosaic block graphic flag (sextant glyph lives in `char`). */
  mosaic?: boolean;
  /** Optional per-cell render width in CSS px (variable char width). */
  width?: number;
  /** Teletext CONCEAL: ink hidden until revealed (fg rendered as bg). */
  concealed?: boolean;
}

/** @deprecated use `GridCell`. */
export type BufferCell = GridCell;
export type GridBuffer = GridCell[][];

/**
 * Terminal geometry (Delivery Sprint 2 decision D3): the live default
 * surface is the exact square-register 16:9, 48x27. The historical 80x24
 * values survive only as `LEGACY_TERMINAL_COLS`/`LEGACY_TERMINAL_ROWS` for
 * callers that explicitly opt into the old geometry. The Python PTY's
 * 40x25 (`ucode_runtime/terminal_runtime.py`) is its intentional
 * pre-resize winsize per D3 — the client resize drives it to 48x27.
 */
export const TERMINAL_COLS = 48;
export const TERMINAL_ROWS = 27;

/** @deprecated historical 80x24 Terminal geometry; pass explicit
 * `new TerminalSurface({ cols: 80, rows: 24 })` if still needed. */
export const LEGACY_TERMINAL_COLS = 80;
/** @deprecated historical 80x24 Terminal geometry. */
export const LEGACY_TERMINAL_ROWS = 24;

export function createBufferCell(
  char = " ",
  fg = 7,
  bg = 0,
  bold = false,
  blink?: boolean,
  mosaic?: boolean,
  dh?: "top" | "bottom",
  width?: number,
  dw?: "left" | "right",
  concealed?: boolean,
): GridCell {
  return { char, fg, bg, bold, blink, mosaic, dh, width, dw, concealed };
}

export function createBuffer(cols: number, rows: number): GridBuffer {
  const out: GridBuffer = [];
  for (let y = 0; y < rows; y++) {
    const row: BufferCell[] = [];
    for (let x = 0; x < cols; x++) row.push(createBufferCell());
    out.push(row);
  }
  return out;
}

export function cloneBuffer(buf: GridBuffer): GridBuffer {
  return buf.map((row) => row.map((cell) => ({ ...cell })));
}

export function getBufferDimensions(buf: GridBuffer): {
  cols: number;
  rows: number;
} {
  return { rows: buf.length, cols: buf.length ? buf[0].length : 0 };
}

export function getDimensions(buf: GridBuffer): { cols: number; rows: number } {
  return getBufferDimensions(buf);
}

export function sameDimensions(a: GridBuffer, b: GridBuffer): boolean {
  const da = getBufferDimensions(a);
  const db = getBufferDimensions(b);
  return da.cols === db.cols && da.rows === db.rows;
}
