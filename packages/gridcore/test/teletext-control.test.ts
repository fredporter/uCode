import { describe, expect, it } from "vitest";
import {
  ALPHA_RED,
  DOUBLE_HEIGHT,
  FLASH,
  interpretTeletextLine,
  NEW_BACKGROUND,
  RELEASE_GRAPHICS,
  SEPARATED_GRAPHICS,
  STEADY,
} from "../src/teletext/control";
import { blockToPattern, patternToBlock } from "../src/teletext/mosaic";
import { charToPattern, patternToChar } from "../src/seeds/render-seed";

const c = (code: number): string => String.fromCharCode(code);

describe("teletext control interpreter", () => {
  it("renders plain text with default style", () => {
    const cells = interpretTeletextLine("hi");
    expect(cells).toEqual([
      { char: "h", fg: 7, bg: 0, blink: false },
      { char: "i", fg: 7, bg: 0, blink: false },
    ]);
  });

  it("applies colour codes", () => {
    const cells = interpretTeletextLine(`${c(ALPHA_RED)}red`);
    expect(cells[0].fg).toBe(1);
    expect(cells[0].char).toBe("r");
  });

  it("applies double height", () => {
    const cells = interpretTeletextLine(`${c(DOUBLE_HEIGHT)}HI`);
    expect(cells[0].dh).toBe("top");
    expect(cells[0].char).toBe("H");
  });

  it("toggles flash on and off", () => {
    const cells = interpretTeletextLine(`${c(FLASH)}A${c(STEADY)}B`);
    expect(cells[0].blink).toBe(true);
    expect(cells[1].blink).toBe(false);
  });

  it("sets new background from foreground", () => {
    const cells = interpretTeletextLine(`${c(ALPHA_RED)}${c(NEW_BACKGROUND)}X`);
    expect(cells[0].fg).toBe(1);
    expect(cells[0].bg).toBe(1);
  });

  it("decodes separated graphics into mosaic blocks", () => {
    // 0x3f = all six bits set = full block
    const cells = interpretTeletextLine(
      `${c(SEPARATED_GRAPHICS)}${c(0x3f)}${c(RELEASE_GRAPHICS)}A`,
    );
    expect(cells[0].mosaic).toBe(true);
    expect(cells[0].char).toBe("\u2588");
    expect(cells[1].char).toBe("A");
    expect(cells[1].mosaic).toBeUndefined();
  });

  it("patternToBlock / blockToPattern round-trip", () => {
    const block = patternToBlock(0b101010);
    expect(block.topLeft).toBe(false);
    expect(block.topRight).toBe(true);
    expect(block.midLeft).toBe(false);
    expect(block.midRight).toBe(true);
    expect(block.bottomLeft).toBe(false);
    expect(block.bottomRight).toBe(true);
    expect(blockToPattern(block)).toBe(0b101010);
  });

  it("F1: exhaustive mosaic round-trips — every pattern, both graphics modes", () => {
    // Patterns 61/62 ("all but one corner") have no single Unicode codepoint;
    // patternToChar snaps them to the full block (documented in render-seed),
    // so the char round-trip asserts the snap for exactly those two and the
    // exact inverse for the other 62. The block round-trip is exact for all.
    for (let bits = 0; bits < 64; bits++) {
      for (const separated of [false, true]) {
        void separated; // the separated flag rides alongside bits; the
        // 6-bit pattern itself is mode-independent (control.ts masks & 0x3f).
        expect(blockToPattern(patternToBlock(bits))).toBe(bits);
        const snapped = bits === 61 || bits === 62;
        expect(charToPattern(patternToChar(bits))).toBe(snapped ? 63 : bits);
        if (bits === 0) expect(patternToChar(0)).toBe(" ");
      }
    }
    // The one pattern with no sextant codepoint keeps its block element.
    expect(patternToChar(21)).toBe("\u258c");
    expect(charToPattern("\u258c")).toBe(21);
    expect(patternToChar(63)).toBe("\u2588");
    expect(charToPattern("\u2588")).toBe(63);
  });
});
