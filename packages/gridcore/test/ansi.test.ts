import { describe, expect, it } from "vitest";
import { applySgr, parseAnsiSegments, stripAnsi } from "../src/terminal/ansi";

describe("ansi parsing", () => {
  it("returns a single span for plain text", () => {
    const spans = parseAnsiSegments("hello");
    expect(spans).toEqual([{ text: "hello", style: {} }]);
  });

  it("parses foreground colour codes", () => {
    const spans = parseAnsiSegments("\x1b[31mred\x1b[0m");
    expect(spans).toEqual([{ text: "red", style: { fg: 1 } }]);
  });

  it("parses combined bold + colour and reset", () => {
    const spans = parseAnsiSegments("A\x1b[1;32mB\x1b[0mC");
    expect(spans).toEqual([
      { text: "A", style: {} },
      { text: "B", style: { bold: true, fg: 2 } },
      { text: "C", style: {} },
    ]);
  });

  it("maps bright colours to bold", () => {
    const spans = parseAnsiSegments("\x1b[91mX\x1b[0m");
    expect(spans[0].style).toEqual({ fg: 1, bold: true });
  });

  it("parses background colour codes", () => {
    const spans = parseAnsiSegments("\x1b[44mX\x1b[0m");
    expect(spans[0].style).toEqual({ bg: 4 });
  });

  it("parses reverse and blink", () => {
    const spans = parseAnsiSegments("\x1b[5;7mflash\x1b[0m");
    expect(spans[0].style).toEqual({ reverse: true, blink: true });
  });

  it("applySgr resets on code 0", () => {
    expect(applySgr({ fg: 3, bold: true }, [0])).toEqual({});
  });

  it("extended colours consume params instead of misreading them (T7)", () => {
    // 38;5;196 must not read 5 as blink or 196 as a standalone code.
    expect(applySgr({}, [38, 5, 196])).toEqual({ fg: 4 });
    expect(applySgr({}, [48, 5, 21])).toEqual({ bg: 5 });
    // Truecolour quantised to the 8-colour palette by high bits.
    expect(applySgr({}, [38, 2, 255, 0, 0])).toEqual({ fg: 1 });
    expect(applySgr({}, [38, 2, 0, 200, 0])).toEqual({ fg: 2 });
    expect(applySgr({}, [38, 2, 10, 20, 30])).toEqual({ fg: 0 });
    // Following codes still apply after an extended colour.
    expect(applySgr({}, [38, 5, 9, 1])).toEqual({ fg: 1, bold: true });
  });

  it("stripAnsi removes colour and control sequences", () => {
    expect(stripAnsi("\x1b[31mred\x1b[0m")).toBe("red");
    expect(stripAnsi("A\x1b[2J\x1b[H B")).toBe("A B");
  });
});

describe("AnsiParser (stateful, chunk-split tolerant)", () => {
  it("buffers a split CSI across pushes and applies SGR once complete", async () => {
    const { AnsiParser } = await import("../src/terminal/ansi");
    const parser = new AnsiParser();
    expect(parser.push("\x1b[3")).toEqual([]);
    const tokens = parser.push("1mRED");
    expect(tokens.some((t) => t.kind === "sgr")).toBe(true);
    expect(parser.getStyle()).toEqual({ fg: 1 });
  });

  it("buffers a lone ESC until the next byte arrives", async () => {
    const { AnsiParser } = await import("../src/terminal/ansi");
    const parser = new AnsiParser();
    expect(parser.push("A\x1b").map((t) => t.kind)).toEqual(["text"]);
    const tokens = parser.push("[31mB");
    expect(tokens.map((t) => t.kind)).toContain("sgr");
  });

  it("keeps colour across chunks without a new sequence", async () => {
    const { AnsiParser } = await import("../src/terminal/ansi");
    const parser = new AnsiParser();
    parser.push("\x1b[32mG");
    const tokens = parser.push("REEN");
    expect(tokens[0]).toMatchObject({ kind: "text", text: "REEN", style: { fg: 2 } });
  });
});
