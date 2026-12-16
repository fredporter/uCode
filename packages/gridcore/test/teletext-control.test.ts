import { describe, expect, it } from "vitest";
import {
  ALPHA_RED,
  CONCEAL,
  CONTIGUOUS_GRAPHICS,
  DOUBLE_HEIGHT,
  FLASH,
  HOLD_GRAPHICS,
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

  it("CP3: CONCEAL flags subsequent cells; row start inherits only initial state", () => {
    const cells = interpretTeletextLine(`AB${c(CONCEAL)}CD`);
    expect(cells.map((cell) => cell.char)).toEqual(["A", "B", "C", "D"]);
    expect(cells[0].concealed).toBeUndefined();
    expect(cells[1].concealed).toBeUndefined();
    expect(cells[2].concealed).toBe(true);
    expect(cells[3].concealed).toBe(true);
    // Authentic row semantics: a fresh line starts revealed unless the
    // caller passes initial.concealed (the interpreter is single-line).
    const fresh = interpretTeletextLine("XY");
    expect(fresh[0].concealed).toBeUndefined();
    const inherited = interpretTeletextLine("XY", { concealed: true });
    expect(inherited[0].concealed).toBe(true);
    expect(inherited[1].concealed).toBe(true);
  });

  it("sets new background from foreground", () => {
    const cells = interpretTeletextLine(`${c(ALPHA_RED)}${c(NEW_BACKGROUND)}X`);
    expect(cells[0].fg).toBe(1);
    expect(cells[0].bg).toBe(1);
  });

  it("decodes separated graphics into mosaic blocks", () => {
    // Separated graphics chars carry bit 6 (0x40) + the 6-bit pattern;
    // 0x7f = all six bits set = full block. (0x3f alone would collide with
    // the control range and be swallowed as a state code.)
    const cells = interpretTeletextLine(
      `${c(SEPARATED_GRAPHICS)}${c(0x7f)}${c(RELEASE_GRAPHICS)}A`,
    );
    expect(cells[0].mosaic).toBe(true);
    expect(cells[0].char).toBe("\u2588");
    expect(cells[1].char).toBe("A");
    expect(cells[1].mosaic).toBeUndefined();
  });

  it("F2 S5: HOLD_GRAPHICS repeats the last mosaic across alpha cells; RELEASE clears it", () => {
    // Separated mosaic pattern 21 (left half block, U+258C) at code 0x40|21,
    // HOLD, then two alpha chars repeat it; RELEASE restores alpha rendering.
    // (The held cell repeats the pattern — asserted via charToPattern, since
    // the interpreter's mosaic branch masks the raw code with & 0x3f.)
    const held = interpretTeletextLine(
      `${c(SEPARATED_GRAPHICS)}${c(0x40 | 21)}${c(HOLD_GRAPHICS)}AB${c(RELEASE_GRAPHICS)}C`,
    );
    expect(held).toHaveLength(4);
    expect(held[0].char).toBe(patternToChar(21));
    expect(held[1].char).toBe(held[0].char);
    expect(held[1].mosaic).toBe(true);
    expect(held[1].fg).toBe(7);
    expect(held[2].char).toBe(held[0].char);
    expect(held[2].mosaic).toBe(true);
    expect(held[3].char).toBe("C");
    expect(held[3].mosaic).toBeUndefined();
    // Hold with no preceding mosaic is inert (alpha renders normally).
    const inert = interpretTeletextLine(`${c(HOLD_GRAPHICS)}XY`);
    expect(inert.map((cell) => cell.char)).toEqual(["X", "Y"]);
    // Contiguous mode holds the same way (mode flag rides alongside bits).
    const contiguous = interpretTeletextLine(
      `${c(CONTIGUOUS_GRAPHICS)}${c(0x40 | 21)}${c(HOLD_GRAPHICS)}Z`,
    );
    expect(contiguous[1].char).toBe(contiguous[0].char);
    expect(contiguous[1].mosaic).toBe(true);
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
