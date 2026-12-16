import { createGrid, type Grid } from "../geometry/grid";
import { segmentGraphemes } from "../characters/grapheme";
import { AnsiParser, parseAnsiSegments } from "./ansi";
import { completeHostCommand } from "./host-commands";
import { consumeVdu, createVduState, resetVduState, type VduState } from "./vdu";

/**
 * Classic double-width test (CP2): mirrors the catalogue's wide ranges —
 * CJK/fullwidth blocks and the astral emoji planes. Deliberately narrow:
 * box/block/extended-Latin glyphs stay single-width, as in the catalogue.
 * Callers pass one grapheme cluster (possibly multi-codepoint).
 */
export function isWideGrapheme(cluster: string): boolean {
  for (const ch of cluster) {
    const cp = ch.codePointAt(0) ?? 0;
    if (
      (cp >= 0x1100 && cp <= 0x115f) || // Hangul Jamo
      (cp >= 0x2e80 && cp <= 0x303e) || // CJK radicals .. CJK symbols
      (cp >= 0x3041 && cp <= 0x33ff) || // Hiragana .. CJK compatibility
      (cp >= 0x3400 && cp <= 0x4dbf) || // CJK ext A
      (cp >= 0x4e00 && cp <= 0x9fff) || // CJK unified
      (cp >= 0xa000 && cp <= 0xa4cf) || // Yi
      (cp >= 0xac00 && cp <= 0xd7a3) || // Hangul syllables
      (cp >= 0xf900 && cp <= 0xfaff) || // CJK compatibility ideographs
      (cp >= 0xfe30 && cp <= 0xfe4f) || // CJK compatibility forms
      (cp >= 0xff00 && cp <= 0xff60) || // fullwidth forms
      (cp >= 0xffe0 && cp <= 0xffe6) || // fullwidth signs
      (cp >= 0x1f300 && cp <= 0x1f9ff) || // emoji / pictographs
      (cp >= 0x20000 && cp <= 0x3fffd) // CJK ext B+
    ) {
      return true;
    }
  }
  return false;
}

// ── Colour indices (BBC MODE 7 palette) ──────────────────────────
export const FG = {
  BLACK: 0,
  RED: 1,
  GREEN: 2,
  YELLOW: 3,
  BLUE: 4,
  MAGENTA: 5,
  CYAN: 6,
  WHITE: 7,
} as const;

export const BG = {
  BLACK: 0,
  RED: 1,
  GREEN: 2,
  YELLOW: 3,
  BLUE: 4,
  MAGENTA: 5,
  CYAN: 6,
  WHITE: 7,
} as const;

// ── Types ─────────────────────────────────────────────────────────

export interface OutputLine {
  text: string;
  role: "prompt" | "echo" | "output" | "error";
}

export type CommandHandler = (
  line: string,
) => string | OutputLine[] | Promise<string | OutputLine[]>;

/**
 * Default Terminal geometry (Delivery Sprint 2 decision D3): the exact
 * square-register 16:9 surface, 48x27 — the live default consumed by
 * TabHost, the raw-stream transport, and the demo. The historical 80x24
 * remains available as an explicit option (`new TerminalSurface({cols:80,
 * rows:24})`), never as the silent default; see docs/GRIDCORE_DISPLAY_SPRINTS.md
 * crosswalk row "Sprint 2 — Terminal".
 */
export const DEFAULT_TERMINAL_COLS = 48;
export const DEFAULT_TERMINAL_ROWS = 27;

export interface TerminalSurfaceOptions {
  cols?: number; // default DEFAULT_TERMINAL_COLS (48, decision D3)
  rows?: number; // default DEFAULT_TERMINAL_ROWS (27; legacy shim prompt row included)
  prompt?: string; // default 'OK>'
  historySize?: number; // default 100
  /** Bounded stream scrollback lines (decision D8). Default 1000. */
  scrollbackSize?: number;
}

// ── TerminalSurface ───────────────────────────────────────────────

interface StreamCell {
  char: string;
  fg: number;
  bg: number;
  bold: boolean;
  blink: boolean;
  /** Double-width half (wide graphemes stored as a left/right pair). */
  dw?: "left" | "right";
  /** SGR 8 conceal (revealed form stored; renderers hide the ink). */
  concealed?: boolean;
}

export class TerminalSurface {
  cols: number;
  rows: number;
  readonly prompt: string;

  private grid: Grid;
  private historyBuffer: string[] = [];
  private historyIndex: number = -1;
  private maxHistory: number;
  private maxScrollback: number;

  private outputStartRow: number; // top row of scrollback region (legacy shim)
  private promptRow: number; // row where OK> prompt lives (legacy shim)
  private outputRows: OutputLine[] = [];
  private typedBuffer: string = "";
  private completionPrefix: string | null = null;
  private completionIndex = 0;
  private completionCandidates: string[] = [];

  // ── Stream model (Sprint 2 T2) ──────────────────────────────────
  // Stream lines beyond the visible viewport live in `streamLines`
  // (bounded by maxScrollback); the last `rows` of them are the viewport,
  // shifted by `viewportOffset` (0 = pinned to the newest output).
  private streamLines: StreamCell[][] = [];
  private cursorRow = 0; // absolute index into streamLines
  private cursorCol = 0;
  private viewportOffset = 0; // lines scrolled up from the newest viewport
  private parser = new AnsiParser();
  private vduState: VduState = createVduState();
  private pendingStream = "";
  private streamHasVdu = false;
  private parserStyle: import("./ansi").AnsiStyle = {};
  private savedCursor: { row: number; col: number } | null = null;
  private vduPending = false;

  private onCommand: CommandHandler | null = null;
  private onChange: (() => void) | null = null;

  constructor(options: TerminalSurfaceOptions = {}) {
    this.cols = options.cols ?? DEFAULT_TERMINAL_COLS;
    this.rows = options.rows ?? DEFAULT_TERMINAL_ROWS;
    this.prompt = options.prompt ?? "OK>";
    this.maxHistory = options.historySize ?? 100;
    this.maxScrollback = Math.max(1, options.scrollbackSize ?? 1000);

    if (this.rows < 2) throw new Error("TerminalSurface rows must be >= 2");
    if (this.cols < 1) throw new Error("TerminalSurface cols must be >= 1");
    this.promptRow = this.rows - 1;
    this.outputStartRow = 0;

    this.grid = createGrid(this.cols, this.rows);
    this.ensureStreamLine(0);
    this.redraw();
  }

  // ── public API ──────────────────────────────────────────────────

  /** Register handler for submitted commands */
  setCommandHandler(fn: CommandHandler): void {
    this.onCommand = fn;
  }

  /** Register a callback for when the display changes */
  onDisplayChange(fn: () => void): void {
    this.onChange = fn;
  }

  /** Get the raw grid for rendering */
  getGrid(): Grid {
    return this.grid;
  }

  /** Write an output line (for backend to push results) */
  writeLine(text: string, role: OutputLine["role"] = "output"): void {
    // Split embedded newlines into separate scrollback rows.
    const lines = text.split("\n");
    for (const line of lines) {
      this.outputRows.push({ text: line, role });
    }
    // Keep only visible output lines in the scrollback region
    const maxVisible = this.rows - 1; // one row reserved for prompt
    while (this.outputRows.length > maxVisible) {
      this.outputRows.shift();
    }
    this.redraw();
  }

  /** Write multiple output lines at once */
  writeLines(lines: OutputLine[]): void {
    for (const l of lines) this.writeLine(l.text, l.role);
  }

  /**
   * Clear the local view (decision D5: local view only, never the PTY).
   * Sprint 2 T7: the stream model clears with the legacy rows — previously
   * clear() left streamLines intact, so the next stream feed resurrected
   * the old output ("HELLO STREAM" reappearing after Clear).
   */
  clear(): void {
    this.outputRows = [];
    this.streamLines = [];
    this.cursorRow = 0;
    this.cursorCol = 0;
    this.viewportOffset = 0;
    this.pendingStream = "";
    this.vduPending = false;
    this.ensureStreamLine(0);
    this.redraw();
    this.redrawStream();
    this.onChange?.();
  }

  /** Handle a typed character (Sprint F1: grapheme-safe). */
  typeChar(ch: string): void {
    // One whole grapheme cluster is typed input — a combined é or a ZWJ
    // emoji stays intact, instead of the old ASCII-only `length === 1` +
    // charCodeAt gate dropping everything outside 32–126. Control
    // characters and multi-cluster (named-key) strings are not typed input;
    // backspace goes through typeBackspace.
    const clusters = segmentGraphemes(ch);
    if (clusters.length === 1) {
      const text = clusters[0].text;
      const code = text.codePointAt(0) ?? 0;
      if (code >= 0x20 && code !== 0x7f) this.typedBuffer += text;
    }
    this.invalidateCompletion();
    this.redraw();
  }

  /** Handle backspace: drops the last grapheme cluster, never half of one. */
  typeBackspace(): void {
    if (this.typedBuffer.length > 0) {
      const clusters = segmentGraphemes(this.typedBuffer);
      this.typedBuffer = clusters
        .slice(0, -1)
        .map((cluster) => cluster.text)
        .join("");
    }
    this.invalidateCompletion();
    this.redraw();
  }

  /** Submit the typed buffer as a command */
  async submit(): Promise<void> {
    const cmd = this.typedBuffer.trim();
    this.typedBuffer = "";
    this.invalidateCompletion();

    if (!cmd) {
      // Empty input → just show prompt again
      this.redraw();
      return;
    }

    // Show echo of the command
    this.writeLine(`${this.prompt} ${cmd}`, "echo");

    // Push to history
    this.historyBuffer.push(cmd);
    if (this.historyBuffer.length > this.maxHistory) {
      this.historyBuffer.shift();
    }
    this.historyIndex = -1;

    // Dispatch
    if (this.onCommand) {
      try {
        const result = await this.onCommand(cmd);
        if (typeof result === "string") {
          this.writeLine(result);
        } else if (Array.isArray(result)) {
          this.writeLines(result);
        }
      } catch (err) {
        this.writeLine(`Error: ${err}`, "error");
      }
    }

    this.redraw();
  }

  /** Get the current typed input */
  getInput(): string {
    return this.typedBuffer;
  }

  /** Set the typed input buffer */
  setInput(text: string): void {
    this.typedBuffer = text;
    this.invalidateCompletion();
    this.redraw();
  }

  /** Navigate history: -1 = older, +1 = newer */
  navigateHistory(direction: -1 | 1): string {
    this.invalidateCompletion();
    if (this.historyBuffer.length === 0) return this.typedBuffer;

    if (direction === -1) {
      // Go back in history
      if (this.historyIndex < this.historyBuffer.length - 1) {
        this.historyIndex++;
      }
    } else if (direction === 1) {
      // Go forward in history
      if (this.historyIndex >= 0) {
        this.historyIndex--;
      }
    }

    if (this.historyIndex === -1) {
      this.typedBuffer = "";
    } else {
      this.typedBuffer =
        this.historyBuffer[this.historyBuffer.length - 1 - this.historyIndex];
    }
    this.redraw();
    return this.typedBuffer;
  }

  /** Completion candidates for the current typed buffer (Tab). */
  getCompletions(): string[] {
    return completeHostCommand(this.typedBuffer);
  }

  /** Apply the next completion candidate to the typed buffer (Tab cycling). */
  completeInput(): string {
    // Anchor the session to the buffer at the first Tab so repeated Tab
    // cycles the same candidate set even after the buffer is replaced.
    if (this.completionPrefix === null) {
      this.completionPrefix = this.typedBuffer;
      this.completionCandidates = completeHostCommand(this.typedBuffer);
      this.completionIndex = 0;
    }

    const candidates = this.completionCandidates;
    if (candidates.length === 0) return this.typedBuffer;

    const next = candidates[this.completionIndex % candidates.length];
    this.completionIndex += 1;

    this.typedBuffer = next;
    this.redraw();
    return this.typedBuffer;
  }

  /** Reset the terminal fully */
  reset(): void {
    this.outputRows = [];
    this.typedBuffer = "";
    this.historyIndex = -1;
    this.invalidateCompletion();
    // Stream model resets too (Sprint 2 T2): fresh lines, cursor home.
    this.streamLines = [];
    this.cursorRow = 0;
    this.cursorCol = 0;
    this.viewportOffset = 0;
    this.parser.reset();
    resetVduState(this.vduState);
    this.pendingStream = "";
    this.streamHasVdu = false;
    this.parserStyle = {};
    this.savedCursor = null;
    this.vduPending = false;
    this.ensureStreamLine(0);
    this.redraw();
  }

  // ── Stream API (Sprint 2 T2) ────────────────────────────────────

  /**
   * Feed raw PTY stream bytes: cursor/wrap/CR/LF/BS/TAB, CSI cursor+erase+CUP,
   * bounded scrollback, and the VDU 17/31 subset. Ordinary ANSI streams are
   * never reinterpreted as VDU (see the `vduPending` note below).
   */
  feedStream(data: string): void {
    // A reader scrolled up into scrollback keeps reading the same lines
    // while new output streams in: remember the offset and grow it by the
    // lines this feed adds, so the viewport does not slide under them.
    const scrolledOffset = this.viewportOffset;
    const linesBefore = this.streamLines.length;
    const combined = this.pendingStream + data;
    this.pendingStream = "";
    if (combined.length === 0) return;
    let rest = combined;
    // VDU mode is entered only by an explicit 17/31 prefix (or a pending
    // continuation) so ANSI control bytes (CR/LF/BS…) keep their meaning.
    if (this.vduPending || rest.charCodeAt(0) === 17 || rest.charCodeAt(0) === 31) {
      const consumed = this.consumeVduPrefix(rest);
      if (consumed === null) {
        this.pendingStream = rest;
        this.vduPending = true;
        return;
      }
      this.vduPending = false;
      rest = consumed;
      if (rest.length === 0) {
        this.preserveScrolledView(scrolledOffset, linesBefore);
        this.redrawStream();
        this.onChange?.();
        return;
      }
    }
    for (const token of this.parser.push(rest)) {
      if (token.kind === "text") {
        // One grapheme cluster per cell (or per dw pair): a ZWJ emoji or a
        // combining sequence is never split across cells.
        for (const cluster of segmentGraphemes(token.text)) this.streamPutChar(cluster.text, token.style);
      } else if (token.kind === "sgr") {
        this.parserStyle = token.style;
      } else if (token.kind === "csi") {
        this.applyCsi(token.final, token.params);
      } else if (token.kind === "control") {
        this.applyControl(token.char);
      } else if (token.kind === "esc") {
        if (token.char === "7") {
          this.savedCursor = { row: this.cursorRow, col: this.cursorCol };
        } else if (token.char === "8") {
          if (this.savedCursor) {
            this.cursorRow = this.savedCursor.row;
            this.cursorCol = this.savedCursor.col;
          }
        } else if (token.char === "c") {
          this.reset();
          return;
        }
      }
    }
    this.preserveScrolledView(scrolledOffset, linesBefore);
    this.notifyStream();
  }

  /**
   * After a stream feed, keep a scrolled-up viewport anchored to the lines
   * the reader was reading: the offset grows by the lines the feed added
   * (lines appended minus lines evicted by the scrollback bound), clamped
   * so the view never scrolls past the retained start. A bottom-pinned
   * viewport (offset 0) follows new output as before.
   */
  private preserveScrolledView(scrolledOffset: number, linesBefore: number): void {
    if (scrolledOffset <= 0) return;
    const added = this.streamLines.length - linesBefore;
    const maxOffset = Math.max(0, this.streamLines.length - this.rows);
    this.viewportOffset = Math.min(maxOffset, Math.max(0, scrolledOffset + added));
  }

  /** Consume leading VDU sequences; null means "need more bytes". */
  private consumeVduPrefix(data: string): string | null {
    let rest = data;
    while (rest.length > 0) {
      const code = rest.charCodeAt(0);
      if (code >= 32 || code === 27) break;
      const result = consumeVdu(rest, this.vduState);
      if (result === null) return null;
      this.streamHasVdu = true;
      if (code === 31 && this.vduState.tab) {
        this.cursorRow = Math.min(
          Math.max(0, this.streamLines.length - 1),
          Math.max(0, this.vduState.tab.y),
        );
        this.cursorCol = Math.min(this.cols - 1, Math.max(0, this.vduState.tab.x));
      }
      rest = rest.slice(result.consumed);
      if (rest.length === 0) return "";
      const next = rest.charCodeAt(0);
      if (next >= 32 || next === 27) break;
    }
    return rest;
  }

  private ensureStreamLine(index: number): void {
    while (this.streamLines.length <= index) this.streamLines.push([]);
    while (this.streamLines.length > this.maxScrollback) {
      this.streamLines.shift();
      this.cursorRow = Math.max(0, this.cursorRow - 1);
    }
  }

  private blankStreamCell(): StreamCell {
    return {
      char: " ",
      fg: this.parserStyle.fg ?? FG.WHITE,
      bg: this.parserStyle.bg ?? BG.BLACK,
      bold: this.parserStyle.bold ?? false,
      blink: this.parserStyle.blink ?? false,
      concealed: this.parserStyle.concealed ?? false,
    };
  }

  private streamPutChar(ch: string, style: import("./ansi").AnsiStyle): void {
    this.ensureStreamLine(this.cursorRow);
    const line = this.streamLines[this.cursorRow];
    // Classic double-width (CP2): a wide grapheme occupies two cells — the
    // glyph in the left cell, a blank `dw: "right"` continuation in the
    // right cell — mirroring the dh top/bottom pair. A wide grapheme at the
    // last column wraps first so the pair never splits across lines.
    const wide = isWideGrapheme(ch);
    if (wide && this.cursorCol >= this.cols - 1 && this.cols >= 2) {
      this.cursorCol = 0;
      this.cursorRow += 1;
      this.ensureStreamLine(this.cursorRow);
    }
    const activeLine = this.streamLines[this.cursorRow];
    while (activeLine.length <= this.cursorCol) activeLine.push(this.blankStreamCell());
    let fg = style.fg ?? FG.WHITE;
    let bg = style.bg ?? BG.BLACK;
    if (style.reverse) {
      const t = fg;
      fg = bg;
      bg = t;
    }
    if (this.vduState.fg !== null && style.fg === undefined) fg = this.vduState.fg;
    const base = {
      fg,
      bg,
      bold: style.bold ?? false,
      blink: style.blink ?? false,
      concealed: style.concealed ?? false,
    };
    activeLine[this.cursorCol] = { char: ch, ...base, ...(wide ? { dw: "left" as const } : {}) };
    this.cursorCol += 1;
    if (wide && this.cursorCol < this.cols) {
      while (activeLine.length <= this.cursorCol) activeLine.push(this.blankStreamCell());
      activeLine[this.cursorCol] = { char: " ", ...base, dw: "right" as const };
      this.cursorCol += 1;
    }
    if (this.cursorCol >= this.cols) {
      this.cursorCol = 0;
      this.cursorRow += 1;
      this.ensureStreamLine(this.cursorRow);
    }
  }

  private applyControl(ch: string): void {
    if (ch === "\r") {
      this.cursorCol = 0;
    } else if (ch === "\n") {
      this.cursorRow += 1;
      this.ensureStreamLine(this.cursorRow);
    } else if (ch === "\b" || ch === "\x7f") {
      this.cursorCol = Math.max(0, this.cursorCol - 1);
    } else if (ch === "\t") {
      this.cursorCol = Math.min(this.cols - 1, (Math.floor(this.cursorCol / 8) + 1) * 8);
    }
  }

  private applyCsi(final: string, params: number[]): void {
    const n = params[0] > 0 ? params[0] : 1;
    switch (final) {
      case "A":
        this.cursorRow = Math.max(0, this.cursorRow - n);
        break;
      case "B":
        this.cursorRow += n;
        this.ensureStreamLine(this.cursorRow);
        break;
      case "C":
        this.cursorCol = Math.min(this.cols - 1, this.cursorCol + n);
        break;
      case "D":
        this.cursorCol = Math.max(0, this.cursorCol - n);
        break;
      case "G":
        this.cursorCol = Math.min(this.cols - 1, Math.max(0, n - 1));
        break;
      case "H":
      case "f": {
        const row = params[0] > 0 ? params[0] - 1 : 0;
        const col = params[1] > 0 ? params[1] - 1 : 0;
        this.cursorRow = Math.min(Math.max(0, this.streamLines.length - 1), Math.max(0, row));
        this.cursorCol = Math.min(this.cols - 1, Math.max(0, col));
        break;
      }
      case "J":
        if (params[0] === 2 || params[0] === 3) {
          this.streamLines = [];
          this.cursorRow = 0;
          this.cursorCol = 0;
          this.ensureStreamLine(0);
        } else if (params[0] === 1) {
          this.eraseRange(0, 0, this.cursorRow, this.cursorCol);
        } else {
          this.eraseRange(this.cursorRow, this.cursorCol, this.streamLines.length - 1, this.cols - 1);
        }
        break;
      case "K":
        if (params[0] === 1) this.eraseRange(this.cursorRow, 0, this.cursorRow, this.cursorCol);
        else if (params[0] === 2) this.eraseRange(this.cursorRow, 0, this.cursorRow, this.cols - 1);
        else this.eraseRange(this.cursorRow, this.cursorCol, this.cursorRow, this.cols - 1);
        break;
      default:
        break;
    }
  }

  private eraseRange(r1: number, c1: number, r2: number, c2: number): void {
    for (let r = r1; r <= r2; r++) {
      const line = this.streamLines[r];
      if (!line) continue;
      const from = r === r1 ? c1 : 0;
      const to = r === r2 ? c2 : this.cols - 1;
      for (let c = from; c <= to; c++) {
        if (c < line.length) line[c] = this.blankStreamCell();
      }
    }
  }

  /** Repaint from the stream model (no legacy prompt row in stream mode). */
  private notifyStream(): void {
    this.redrawStream();
    this.onChange?.();
  }

  private redrawStream(): void {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const cell = this.grid.cells.get(`${x}:${y}:0`);
        if (cell) {
          cell.char = " ";
          cell.fg = FG.WHITE;
          cell.bg = BG.BLACK;
          cell.bold = false;
          cell.blink = false;
          cell.dw = undefined;
          cell.concealed = false;
        }
      }
    }
    const total = this.streamLines.length;
    const start = Math.max(0, total - this.rows - this.viewportOffset);
    for (let y = 0; y < this.rows; y++) {
      const line = this.streamLines[start + y];
      if (!line) continue;
      for (let x = 0; x < Math.min(this.cols, line.length); x++) {
        const src = line[x];
        const cell = this.grid.cells.get(`${x}:${y}:0`);
        if (cell) {
          cell.char = src.char;
          cell.fg = src.fg;
          cell.bg = src.bg;
          cell.bold = src.bold;
          cell.blink = src.blink;
          cell.dw = src.dw;
          cell.concealed = src.concealed;
        }
      }
    }
    const cy = this.cursorRow - start;
    if (cy >= 0 && cy < this.rows && this.cursorCol < this.cols) {
      const cell = this.grid.cells.get(`${this.cursorCol}:${cy}:0`);
      if (cell && cell.char === " ") {
        cell.char = "_";
        cell.fg = FG.GREEN;
        cell.bg = FG.GREEN;
      }
    }
  }

  /** Scroll the viewport up into scrollback by `lines` (clamped). */
  scrollUp(lines = 1): void {
    const maxOffset = Math.max(0, this.streamLines.length - this.rows);
    this.viewportOffset = Math.min(maxOffset, this.viewportOffset + Math.max(0, lines));
    this.redrawStream();
    this.onChange?.();
  }

  /** Scroll the viewport down toward the newest output by `lines` (clamped). */
  scrollDown(lines = 1): void {
    this.viewportOffset = Math.max(0, this.viewportOffset - Math.max(0, lines));
    this.redrawStream();
    this.onChange?.();
  }

  /** True when the viewport is pinned to the newest output. */
  isAtBottom(): boolean {
    return this.viewportOffset === 0;
  }

  /** Number of retained stream lines (scrollback + viewport). */
  scrollbackCount(): number {
    return this.streamLines.length;
  }

  /** Plain-text rendering of the visible viewport (golden-fixture helper). */
  renderText(): string {
    const lines: string[] = [];
    for (let y = 0; y < this.rows; y++) {
      let row = "";
      for (let x = 0; x < this.cols; x++) {
        row += this.grid.cells.get(`${x}:${y}:0`)?.char ?? " ";
      }
      lines.push(row.replace(/\s+$/, ""));
    }
    return lines.join("\n");
  }

  /**
   * Resize the surface, preserving stream content (clamped to the new size).
   * Legacy prompt-row bookkeeping follows the new row count.
   */
  resize(cols: number, rows: number): void {
    const nextCols = Math.max(1, Math.floor(cols));
    const nextRows = Math.max(2, Math.floor(rows));
    this.cols = nextCols;
    this.rows = nextRows;
    this.promptRow = nextRows - 1;
    this.grid = createGrid(nextCols, nextRows);
    // Clamp stream lines/cursor into the new geometry (content preserved).
    for (const line of this.streamLines) {
      if (line.length > nextCols) line.length = nextCols;
    }
    this.cursorCol = Math.min(this.cursorCol, Math.max(0, nextCols - 1));
    const maxOffset = Math.max(0, this.streamLines.length - nextRows);
    this.viewportOffset = Math.min(this.viewportOffset, maxOffset);
    this.redrawStream();
    this.onChange?.();
  }

  // ── internal ────────────────────────────────────────────────────

  private invalidateCompletion(): void {
    this.completionPrefix = null;
    this.completionIndex = 0;
    this.completionCandidates = [];
  }

  private redraw(): void {
    // Clear grid
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const cell = this.grid.cells.get(`${x}:${y}:0`);
        if (cell) {
          cell.char = " ";
          cell.fg = FG.WHITE;
          cell.bg = BG.BLACK;
        }
      }
    }

    // Render output lines in the scrollback region
    const maxVisible = this.rows - 1;
    const startIdx = Math.max(0, this.outputRows.length - maxVisible);
    for (let i = startIdx; i < this.outputRows.length; i++) {
      const line = this.outputRows[i];
      const row = this.outputStartRow + (i - startIdx);
      const fg = this.roleFg(line.role);
      this.writeStyledRow(row, line.text, fg);
    }

    // Render prompt × input at the bottom
    const promptText = `${this.prompt} ${this.typedBuffer}`;
    // Cursor position counts grapheme cells, not UTF-16 code units, so a
    // multi-unit cluster occupies exactly the one cell writeCellRow gives it.
    const cursorCol =
      this.prompt.length + 1 + segmentGraphemes(this.typedBuffer).length;
    this.writeCellRow(this.promptRow, promptText, FG.GREEN, BG.BLACK);

    // Show cursor indicator at the input position
    if (cursorCol < this.cols) {
      const key = `${cursorCol}:${this.promptRow}:0`;
      const cell = this.grid.cells.get(key);
      if (cell) {
        cell.char = this.typedBuffer.length > 0 ? " " : "_";
        cell.fg = FG.GREEN;
        cell.bg = FG.GREEN; // inverted cursor block
      }
    }

    this.onChange?.();
  }

  private roleFg(role: OutputLine["role"]): number {
    switch (role) {
      case "prompt":
        return FG.GREEN;
      case "echo":
        return FG.WHITE;
      case "output":
        return FG.CYAN;
      case "error":
        return FG.RED;
      default:
        return FG.WHITE;
    }
  }

  private writeCellRow(
    row: number,
    text: string,
    fg: number,
    bg: number,
  ): void {
    // One cell per grapheme cluster (prompt + typed buffer), never a split
    // surrogate or ZWJ sequence across cells.
    const clusters = segmentGraphemes(text);
    for (let col = 0; col < this.cols; col++) {
      const key = `${col}:${row}:0`;
      const cell = this.grid.cells.get(key);
      if (cell) {
        cell.char = col < clusters.length ? clusters[col].text : " ";
        cell.fg = fg;
        cell.bg = bg;
      }
    }
  }

  /** Write a row, parsing ANSI SGR sequences into per-cell styling. */
  private writeStyledRow(row: number, text: string, defaultFg: number): void {
    const spans = parseAnsiSegments(text);
    let col = 0;
    const put = (
      ch: string,
      fg: number,
      bg: number,
      bold: boolean,
      blink: boolean,
    ): void => {
      if (col >= this.cols) return;
      const cell = this.grid.cells.get(`${col}:${row}:0`);
      if (cell) {
        cell.char = ch;
        cell.fg = fg;
        cell.bg = bg;
        cell.bold = bold;
        cell.blink = blink;
      }
      col++;
    };

    for (const span of spans) {
      let fg = span.style.fg ?? defaultFg;
      let bg = span.style.bg ?? BG.BLACK;
      if (span.style.reverse) {
        const t = fg;
        fg = bg;
        bg = t;
      }
      const bold = span.style.bold ?? false;
      const blink = span.style.blink ?? false;
      for (const ch of span.text) put(ch, fg, bg, bold, blink);
    }
    while (col < this.cols) put(" ", defaultFg, BG.BLACK, false, false);
  }
}
