import { createGrid, type Grid } from "../geometry/grid";
import { FG } from "../terminal/terminal-surface";
import {
  FLASH,
  interpretTeletextLine,
  SEPARATED_GRAPHICS,
  STEADY,
} from "./control";
import {
  DEFAULT_TELETEXT_COLS,
  DEFAULT_TELETEXT_ROWS,
  DEFAULT_TELETEXT_PROFILE,
  teletextGeometry,
  fasttextSegments,
  type TeletextProfile,
} from "./page";

// ── Constants ─────────────────────────────────────────────────────
//
// The page geometry is a leaf constant (`./page`) so layer-grid can measure a
// page without importing this interpreter. Re-exported here to keep the
// teletext surface's public API unchanged.

export { DEFAULT_TELETEXT_COLS, DEFAULT_TELETEXT_ROWS } from "./page";


// ── Types ─────────────────────────────────────────────────────────

export interface FastTextLink {
  color: "red" | "green" | "yellow" | "cyan";
  label: string;
  page: number;
}

export interface TeletextPage {
  page: number;
  title: string;
  date?: string;
  header: string;
  content: string[];
  fasttext: FastTextLink[];
  subpage?: number;
  flags?: Record<string, boolean>;
}

export type PageLoader = (
  pageNumber: number,
) => TeletextPage | Promise<TeletextPage>;

export interface TeletextSurfaceOptions {
  /** Sanctioned page profile; the modern surface defaults to `reading` (74 × 25). */
  profile?: TeletextProfile;
  cols?: number;
  rows?: number;
  pageLoader?: PageLoader;
}

// ── Colour helpers ────────────────────────────────────────────────

const FASTEXT_COLORS: Record<FastTextLink["color"], number> = {
  red: FG.RED,
  green: FG.GREEN,
  yellow: FG.YELLOW,
  cyan: FG.CYAN,
};

// ── TeletextSurface ───────────────────────────────────────────────

export class TeletextSurface {
  readonly cols: number;
  readonly rows: number;

  private grid: Grid;
  private currentPage: TeletextPage | null = null;
  private pageLoader: PageLoader | null = null;
  private onChange: (() => void) | null = null;
  private loadError: string | null = null;

  // Rich state
  private pageStack: number[] = [];
  private lastPage: number = 100;

  readonly profile: TeletextProfile;

  constructor(options: TeletextSurfaceOptions = {}) {
    const geometry = teletextGeometry(options.profile ?? DEFAULT_TELETEXT_PROFILE);
    this.profile = geometry.profile;
    this.cols = options.cols ?? geometry.cols;
    this.rows = options.rows ?? geometry.rows;
    this.pageLoader = options.pageLoader ?? null;
    this.grid = createGrid(this.cols, this.rows);
  }

  // ── public API ──────────────────────────────────────────────────

  /** Set the page loader used to resolve page numbers to content */
  setPageLoader(loader: PageLoader): void {
    this.pageLoader = loader;
  }

  /** Register a callback for display changes */
  onDisplayChange(fn: () => void): void {
    this.onChange = fn;
  }

  /** Get the raw grid for rendering */
  getGrid(): Grid {
    return this.grid;
  }

  /** Get the current page number (or 0 if none loaded) */
  getCurrentPageNumber(): number {
    return this.currentPage?.page ?? 0;
  }

  /** Get the current page data */
  getCurrentPage(): TeletextPage | null {
    return this.currentPage;
  }

  /**
   * The most recent load failure, or null after a successful load. Hosts
   * (the viewport widget, the uCore surface) read this to drive their
   * loading/ready/error status instead of sniffing the rendered error page.
   */
  getLoadError(): string | null {
    return this.loadError;
  }

  /** Navigate to a page by number. Resolves true when the page loaded. */
  async navigateTo(pageNumber: number): Promise<boolean> {
    // Push current page onto stack for "back" navigation
    if (this.currentPage) {
      this.pageStack.push(this.currentPage.page);
    }
    this.lastPage = pageNumber;
    return this.loadPage(pageNumber);
  }

  /** Go back to the previous page (surface-local stack; kept for direct users). */
  async goBack(): Promise<boolean> {
    const prev = this.pageStack.pop();
    if (prev !== undefined) {
      this.lastPage = prev;
      return this.loadPage(prev);
    }
    return this.currentPage !== null;
  }

  /** Load a page directly (without stack push). Resolves false on failure. */
  async loadPage(pageNumber: number): Promise<boolean> {
    if (!this.pageLoader) {
      const message = `No page loader configured. Cannot load page ${pageNumber}.`;
      this.loadError = message;
      this.renderError(message);
      return false;
    }

    try {
      const page = await this.pageLoader(pageNumber);
      this.loadError = null;
      this.currentPage = page;
      this.renderPage(page);
      return true;
    } catch (err) {
      const message = `Failed to load page ${pageNumber}: ${err}`;
      this.loadError = message;
      this.renderError(message);
      return false;
    }
  }

  /** Load a page object directly (bypass loader) */
  loadPageObject(page: TeletextPage): void {
    this.loadError = null;
    this.currentPage = page;
    this.renderPage(page);
  }

  // ── Rendering ───────────────────────────────────────────────────

  private renderPage(page: TeletextPage): void {
    this.clearGrid();

    // An art page supplies its own masthead, so the chrome is optional.
    const ownHeader = page.flags?.ownHeader === true;
    const chrome = page.flags?.chrome !== false;

    if (!ownHeader) {
      // Row 0: header bar (blue background, white text, double height)
      this.writeInterpretedRow(0, page.header, FG.WHITE, FG.BLUE, {
        doubleHeight: true,
      });

      // Row 1: mosaic block separator (full-width solid blocks)
      const separator =
        String.fromCharCode(SEPARATED_GRAPHICS) +
        String.fromCharCode(0x3f).repeat(this.cols);
      this.writeInterpretedRow(1, separator, FG.CYAN, FG.BLACK);
    }

    // Rows 2-21: content area, or every row when the page brings its own header
    const contentStartRow = ownHeader ? 0 : 2;
    const contentEndRow = chrome ? this.rows - 4 : this.rows - 1;
    const maxContentRows = contentEndRow - contentStartRow + 1;

    for (let i = 0; i < Math.min(page.content.length, maxContentRows); i++) {
      this.writeInterpretedRow(
        contentStartRow + i,
        page.content[i],
        FG.YELLOW,
        FG.BLACK,
      );
    }

    if (!chrome) {
      this.onChange?.();
      return;
    }

    // FASTEXT row: colored navigation links at bottom
    const fasttextRow = this.rows - 2;
    this.renderFastText(fasttextRow, page.fasttext);

    // Status row: page number (flashing), subpage indicator, date
    const statusRow = this.rows - 1;
    const subpageStr =
      page.subpage !== undefined && page.subpage > 0
        ? `/${page.subpage.toString().padStart(2, "0")}`
        : "";
    const statusText = `${String.fromCharCode(FLASH)}P${page.page}${subpageStr}${String.fromCharCode(STEADY)}  ${page.date ?? ""}`;
    this.writeInterpretedRow(statusRow, statusText, FG.GREEN, FG.BLACK);

    this.onChange?.();
  }

  private renderFastText(row: number, links: FastTextLink[]): void {
    if (links.length === 0) return;

    const segments = fasttextSegments(this.cols, links.length);
    for (let i = 0; i < links.length; i++) {
      const link = links[i];
      const fg = FASTEXT_COLORS[link.color] ?? FG.WHITE;
      const { start: startCol, width: segWidth } = segments[i];
      const label = ` ${link.label} `.padEnd(segWidth).slice(0, segWidth);
      this.writeRowSegment(
        row,
        startCol,
        label,
        fg,
        link.color === "red" ? FG.RED : FG.BLACK,
        true,
      );
    }
  }

  private renderError(message: string): void {
    this.clearGrid();
    this.writeRow(2, "ERROR", FG.RED, FG.BLACK, true);
    this.writeRow(4, message, FG.RED, FG.BLACK);
    this.onChange?.();
  }

  // ── cell helpers ────────────────────────────────────────────────

  private clearGrid(): void {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const cell = this.grid.cells.get(`${x}:${y}:0`);
        if (cell) {
          cell.char = " ";
          cell.fg = FG.WHITE;
          cell.bg = FG.BLACK;
        }
      }
    }
  }

  private writeRow(
    row: number,
    text: string,
    fg: number,
    bg: number,
    bold = false,
  ): void {
    for (let col = 0; col < this.cols; col++) {
      const key = `${col}:${row}:0`;
      const cell = this.grid.cells.get(key);
      if (cell) {
        cell.char = col < text.length ? text[col] : " ";
        cell.fg = fg;
        cell.bg = bg;
      }
    }
  }

  private writeRowSegment(
    row: number,
    startCol: number,
    text: string,
    fg: number,
    bg: number,
    bold = false,
  ): void {
    for (let i = 0; i < text.length && startCol + i < this.cols; i++) {
      const key = `${startCol + i}:${row}:0`;
      const cell = this.grid.cells.get(key);
      if (cell) {
        cell.char = text[i];
        cell.fg = fg;
        cell.bg = bg;
      }
    }
  }

  /** Write a row, interpreting teletext control codes into per-cell styling. */
  private writeInterpretedRow(
    row: number,
    text: string,
    defaultFg: number,
    defaultBg: number,
    initial: { doubleHeight?: boolean } = {},
  ): void {
    const cells = interpretTeletextLine(text, {
      fg: defaultFg,
      bg: defaultBg,
      doubleHeight: initial.doubleHeight,
    });
    for (let col = 0; col < this.cols; col++) {
      const key = `${col}:${row}:0`;
      const cell = this.grid.cells.get(key);
      if (!cell) continue;
      const tc = cells[col];
      if (tc) {
        cell.char = tc.char;
        cell.fg = tc.fg;
        cell.bg = tc.bg;
        cell.dh = tc.dh;
        cell.blink = tc.blink;
        cell.concealed = tc.concealed ?? false;
        if (tc.mosaic !== undefined) cell.mosaic = tc.mosaic;
      } else {
        cell.char = " ";
        cell.fg = defaultFg;
        cell.bg = defaultBg;
      }
    }
  }
}
