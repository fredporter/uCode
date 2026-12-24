/**
 * Teletext book-spread reader — classic 40x25 side-by-side (Fred, 2026-12-24).
 *
 * Classic MODE 7 pages render in the desktop reader as a book spread:
 * two 40x25 panels side by side (2:1, roughly the grid base size), nav
 * and integration rows above/below, flipping left to right like a
 * reading book. Left panel is the earlier page, right panel the next;
 * navigation follows book order, not single-page order. A classic
 * edition is composed as paired 40-wide panels — never stretched to
 * 80, never clipped from a wide page (see library/teletext/README.md).
 *
 * Pure model: pairing, flipping, odd-page handling and the nav-row
 * layout. Rendering surfaces consume `BookSpread` + `spreadNavRows`.
 */
import { TELETEXT_PROFILES } from "./page";

export const SPREAD_PANEL_COLS = TELETEXT_PROFILES.classic.cols; // 40
export const SPREAD_PANEL_ROWS = TELETEXT_PROFILES.classic.rows; // 25
export const SPREAD_GUTTER_COLS = 1;
export const SPREAD_COLS = SPREAD_PANEL_COLS * 2 + SPREAD_GUTTER_COLS; // 81
export const SPREAD_NAV_ROWS_ABOVE = 2;
export const SPREAD_NAV_ROWS_BELOW = 2;
export const SPREAD_ROWS =
  SPREAD_NAV_ROWS_ABOVE + SPREAD_PANEL_ROWS + SPREAD_NAV_ROWS_BELOW;

export interface BookSpread<T> {
  /** 0-based spread index in book order. */
  index: number;
  /** Earlier page (left panel), null only for an empty book. */
  left: T | null;
  /** Next page (right panel), null on an odd final page. */
  right: T | null;
  leftPageIndex: number | null;
  rightPageIndex: number | null;
  spreadCount: number;
  pageCount: number;
  canFlipNext: boolean;
  canFlipPrev: boolean;
}

export function spreadCount(pageCount: number): number {
  return Math.ceil(Math.max(0, pageCount) / 2);
}

/** Spread containing a 0-based page index (book pairing 0|1, 2|3, ...). */
export function spreadIndexForPage(pageIndex: number): number {
  return Math.floor(Math.max(0, pageIndex) / 2);
}

export function bookSpread<T>(pages: readonly T[], index: number): BookSpread<T> {
  const count = spreadCount(pages.length);
  const clamped = count === 0 ? 0 : Math.min(count - 1, Math.max(0, Math.floor(index)));
  const leftPageIndex = count === 0 ? null : clamped * 2;
  const rightPageIndex =
    leftPageIndex !== null && leftPageIndex + 1 < pages.length
      ? leftPageIndex + 1
      : null;
  return {
    index: clamped,
    left: leftPageIndex === null ? null : pages[leftPageIndex],
    right: rightPageIndex === null ? null : pages[rightPageIndex],
    leftPageIndex,
    rightPageIndex,
    spreadCount: count,
    pageCount: pages.length,
    canFlipNext: clamped < count - 1,
    canFlipPrev: clamped > 0,
  };
}

/** Flip one spread forward (book order); clamps at the back cover. */
export function flipNext<T>(pages: readonly T[], index: number): BookSpread<T> {
  return bookSpread(pages, index + 1);
}

/** Flip one spread back; clamps at the front cover. */
export function flipPrev<T>(pages: readonly T[], index: number): BookSpread<T> {
  return bookSpread(pages, index - 1);
}

/** Jump to the spread holding a page (either panel). */
export function spreadForPage<T>(pages: readonly T[], pageIndex: number): BookSpread<T> {
  return bookSpread(pages, spreadIndexForPage(pageIndex));
}

export interface SpreadNavRows {
  /** Integration rows above the panels. */
  above: string[];
  /** Nav rows below the panels. */
  below: string[];
}

/**
 * Nav/integration row model around the panels. Labels are plain text;
 * surfaces style them with USX tokens. `label` names a page (e.g. p700).
 */
export function spreadNavRows<T>(
  spread: BookSpread<T>,
  label: (page: T, pageIndex: number) => string,
  title = "TELETEXT",
): SpreadNavRows {
  const leftLabel =
    spread.left !== null && spread.leftPageIndex !== null
      ? label(spread.left, spread.leftPageIndex)
      : "";
  const rightLabel =
    spread.right !== null && spread.rightPageIndex !== null
      ? label(spread.right, spread.rightPageIndex)
      : "";
  const position =
    spread.spreadCount === 0
      ? "no pages"
      : `spread ${spread.index + 1}/${spread.spreadCount}`;
  return {
    above: [title, position],
    below: [
      `${spread.canFlipPrev ? "< prev" : "      "}  ${leftLabel}`.trimEnd(),
      `${rightLabel}  ${spread.canFlipNext ? "next >" : ""}`.trimEnd(),
    ],
  };
}

/**
 * Compose two 40-wide panel row sets into spread rows with a gutter.
 * Missing/short panels pad with blanks (odd final page = blank right).
 */
export function composeSpreadRows(
  leftRows: readonly string[],
  rightRows: readonly string[],
  gutter = "|",
): string[] {
  const panel = (rows: readonly string[], row: number) =>
    (rows[row] ?? "").padEnd(SPREAD_PANEL_COLS).slice(0, SPREAD_PANEL_COLS);
  return Array.from({ length: SPREAD_PANEL_ROWS }, (_, row) =>
    `${panel(leftRows, row)}${gutter}${panel(rightRows, row)}`,
  );
}
