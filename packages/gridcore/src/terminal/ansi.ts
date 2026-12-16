// ANSI / VDU escape-sequence parsing for the terminal surface.

export interface AnsiStyle {
  /** 0-7 palette index (BBC MODE 7 ordering matches ANSI 30-37). */
  fg?: number;
  bg?: number;
  bold?: boolean;
  blink?: boolean;
  reverse?: boolean;
  /** SGR 8 conceal (until SGR 28 reveal or SGR 0 reset). */
  concealed?: boolean;
}

export interface AnsiSpan {
  text: string;
  style: AnsiStyle;
}

/**
 * Apply a list of SGR parameter values to a style, returning the next style.
 *
 * Extended colours (38/48) consume their following parameters (``5;n`` or
 * ``2;r;g;b``) so the palette index is never misread as a standalone SGR
 * code (Sprint 2 T7: 196 was previously read as blink). The 8-colour grid
 * keeps ``n % 8`` for 256-colour mode and the high bit of the first RGB
 * component for truecolour — a bounded, honest quantisation, not a full
 * colour model.
 */
export function applySgr(style: AnsiStyle, params: number[]): AnsiStyle {
  let next: AnsiStyle = { ...style };
  if (params.length === 0) params = [0];

  for (let i = 0; i < params.length; i++) {
    const p = params[i];
    if (p === 38 || p === 48) {
      const target = p === 38 ? "fg" : "bg";
      const mode = params[i + 1];
      if (mode === 5 && typeof params[i + 2] === "number") {
        next = { ...next, [target]: ((params[i + 2] % 8) + 8) % 8 };
        i += 2;
      } else if (mode === 2) {
        const rgb = params.slice(i + 2, i + 5);
        if (rgb.length === 3) {
          next = { ...next, [target]: (rgb[0] >= 128 ? 1 : 0) + (rgb[1] >= 128 ? 2 : 0) + (rgb[2] >= 128 ? 4 : 0) };
        }
        i += 1 + rgb.length;
      }
      continue;
    }
    if (p === 0) {
      next = {};
      continue;
    }
    if (p === 1) {
      next = { ...next, bold: true };
      continue;
    }
    if (p === 5) {
      next = { ...next, blink: true };
      continue;
    }
    if (p === 7) {
      next = { ...next, reverse: true };
      continue;
    }
    if (p === 8) {
      next = { ...next, concealed: true };
      continue;
    }
    if (p === 22) {
      next = { ...next, bold: false };
      continue;
    }
    if (p === 25) {
      next = { ...next, blink: false };
      continue;
    }
    if (p === 27) {
      next = { ...next, reverse: false };
      continue;
    }
    if (p === 28) {
      next = { ...next };
      delete next.concealed;
      continue;
    }
    if (p === 39) {
      next = { ...next };
      delete next.fg;
      continue;
    }
    if (p === 49) {
      next = { ...next };
      delete next.bg;
      continue;
    }
    if (p >= 30 && p <= 37) {
      next = { ...next, fg: p - 30 };
      continue;
    }
    if (p >= 90 && p <= 97) {
      next = { ...next, fg: p - 90, bold: true };
      continue;
    }
    if (p >= 40 && p <= 47) {
      next = { ...next, bg: p - 40 };
      continue;
    }
    if (p >= 100 && p <= 107) {
      next = { ...next, bg: p - 100 };
      continue;
    }
  }
  return next;
}

function isCsiFinal(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return c >= 0x40 && c <= 0x7e;
}

/** One parsed token from a (possibly chunk-split) byte stream. */
export type AnsiToken =
  | { kind: "text"; text: string; style: AnsiStyle }
  | { kind: "sgr"; style: AnsiStyle }
  | { kind: "csi"; final: string; params: number[] }
  | { kind: "control"; char: string }
  | { kind: "esc"; char: string };

/**
 * Stateful ANSI parser tolerant of escape sequences split across chunks.
 *
 * Feed stream bytes with {@link AnsiParser.push}; a partial sequence at the
 * end of a chunk is buffered and completed by the next push, so colour and
 * cursor state persist across chunks. {@link parseAnsiSegments} is a
 * one-shot convenience over the same logic for complete lines.
 */
export class AnsiParser {
  private style: AnsiStyle = {};
  private pending = "";

  /** Current SGR style (a copy). */
  getStyle(): AnsiStyle {
    return { ...this.style };
  }

  /** Reset parser state (style and any buffered partial sequence). */
  reset(): void {
    this.style = {};
    this.pending = "";
  }

  /** Feed one chunk; returns the tokens completed by it. */
  push(chunk: string): AnsiToken[] {
    const data = this.pending + chunk;
    this.pending = "";
    const tokens: AnsiToken[] = [];
    let current = "";
    const flush = (): void => {
      if (current.length > 0) {
        tokens.push({ kind: "text", text: current, style: { ...this.style } });
        current = "";
      }
    };
    let i = 0;
    while (i < data.length) {
      const ch = data[i];
      if (ch === "\x1b") {
        if (i + 1 >= data.length) {
          this.pending = data.slice(i);
          break;
        }
        if (data[i + 1] === "[") {
          let j = i + 2;
          while (j < data.length && !isCsiFinal(data[j])) j++;
          if (j >= data.length) {
            this.pending = data.slice(i);
            break;
          }
          const final = data[j];
          const raw = data.slice(i + 2, j);
          const params = raw.length
            ? raw.split(";").map((s) => (s === "" ? 0 : parseInt(s, 10) || 0))
            : [0];
          i = j + 1;
          if (final === "m") {
            flush();
            this.style = applySgr(this.style, params);
            tokens.push({ kind: "sgr", style: { ...this.style } });
          } else {
            flush();
            tokens.push({ kind: "csi", final, params });
          }
          continue;
        }
        // Two-character escape (ESC + one byte); incomplete ESC is buffered.
        flush();
        tokens.push({ kind: "esc", char: data[i + 1] });
        i += 2;
        continue;
      }
      if (ch < " ") {
        flush();
        tokens.push({ kind: "control", char: ch });
        i++;
        continue;
      }
      current += ch;
      i++;
    }
    flush();
    return tokens;
  }
}

/**
 * Split text into styled spans, parsing ANSI SGR escape sequences.
 * Non-SGR control sequences (cursor/clear) are skipped at this level;
 * use stripAnsi to remove them entirely.
 */
export function parseAnsiSegments(text: string): AnsiSpan[] {
  const parser = new AnsiParser();
  const spans: AnsiSpan[] = [];
  for (const token of parser.push(text)) {
    if (token.kind === "text") spans.push({ text: token.text, style: token.style });
  }
  return spans;
}

// eslint-disable-next-line no-control-regex
const ANSI_PATTERN =
  /[\u001B\u009B][[\]()#;?]*(?:(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007)|(?:(?:\d{1,4}(?:[;:]\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g;

/** Remove all ANSI escape sequences from a string. */
export function stripAnsi(text: string): string {
  return text.replace(ANSI_PATTERN, "");
}
