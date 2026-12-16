export interface QRSlot {
  id: number;
  payload?: string;
}

/**
 * Spatially-addressed cell (Map-based `Grid`, surfaces).
 *
 * Display attributes shared with `buffer/GridCell`: `char/fg/bg/bold/blink/
 * dh/dw/mosaic/width/concealed` (canonical names: `blink` for teletext flash,
 * `dh` for double-height half, `dw` for double-width half, `concealed` for
 * teletext CONCEAL; `width` = per-cell CSS-px render width — distinct from
 * `dw`, which is a display flag, not a pixel width). All display attributes
 * are optional here; conversion
 * to a buffer cell (`cellToBuffer`) normalizes them (`char:" "`, `fg:7`,
 * `bg:0`, `bold:false`). Spatial-only fields (`coord/x/y/layer/qrGrid/
 * storage/pixels`) are dropped on Cell→Buffer and freshly synthesized on
 * Buffer→Cell: round-trip equality covers display attributes plus
 * `x/y/layer` only, never `coord/qrGrid/storage/pixels`.
 */
export interface Cell {
  coord: string;
  x: number;
  y: number;
  layer: number;
  qrGrid: QRSlot[][];
  storage: number;
  char?: string;
  fg?: number;
  bg?: number;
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
  /** Optional 24x24 pixel bitmap (colour indices). */
  pixels?: Uint8Array;
}

export function calculateQRGrid(coord: string): QRSlot[][] {
  const slots: QRSlot[][] = [];
  let index = 0;
  for (let row = 0; row < 3; row++) {
    const line: QRSlot[] = [];
    for (let col = 0; col < 3; col++) {
      line.push({ id: index++, payload: `${coord}:qr:${row}-${col}` });
    }
    slots.push(line);
  }
  return slots;
}

export function createCell(coord: string, x = 0, y = 0, layer = 0): Cell {
  return {
    coord,
    x,
    y,
    layer,
    qrGrid: calculateQRGrid(coord),
    storage: 45 * 1024,
    char: " ",
    fg: 7,
    bg: 0,
    bold: false,
  };
}
