import { describe, expect, it } from "vitest";

import {
  SPREAD_COLS,
  SPREAD_ROWS,
  bookSpread,
  composeSpreadRows,
  flipNext,
  flipPrev,
  spreadCount,
  spreadForPage,
  spreadNavRows,
} from "../src/teletext/spread";

const pages = ["p700", "p701", "p702", "p703", "p704", "p705"];

describe("teletext book spread", () => {
  it("pairs pages in book order, left earlier right next", () => {
    const spread = bookSpread(pages, 1);
    expect(spread.left).toBe("p702");
    expect(spread.right).toBe("p703");
    expect(spreadCount(pages.length)).toBe(3);
    expect(SPREAD_COLS).toBe(81);
    expect(SPREAD_ROWS).toBe(29);
  });

  it("flips like a book and clamps at both covers", () => {
    expect(flipNext(pages, 0).left).toBe("p702");
    expect(flipNext(pages, 2).index).toBe(2);
    expect(flipNext(pages, 2).canFlipNext).toBe(false);
    expect(flipPrev(pages, 0).index).toBe(0);
    expect(flipPrev(pages, 2).right).toBe("p703");
  });

  it("odd final page leaves a blank right panel", () => {
    const spread = bookSpread([...pages, "p706"], 3);
    expect(spread.left).toBe("p706");
    expect(spread.right).toBeNull();
    expect(spread.rightPageIndex).toBeNull();
  });

  it("jump to page lands on its spread, either panel", () => {
    expect(spreadForPage(pages, 3).index).toBe(1);
    expect(spreadForPage(pages, 4).left).toBe("p704");
  });

  it("nav rows sit above/below with book-order labels", () => {
    const nav = spreadNavRows(bookSpread(pages, 1), (page) => page);
    expect(nav.above).toEqual(["TELETEXT", "spread 2/3"]);
    expect(nav.below[0]).toContain("< prev");
    expect(nav.below[0]).toContain("p702");
    expect(nav.below[1]).toContain("p703");
    expect(nav.below[1]).toContain("next >");
  });

  it("composes 40-wide panels with gutter, padding blanks", () => {
    const rows = composeSpreadRows(["LEFT"], []);
    expect(rows).toHaveLength(25);
    expect(rows[0]).toHaveLength(81);
    expect(rows[0].startsWith("LEFT")).toBe(true);
    expect(rows[0][40]).toBe("|");
    expect(rows[1].trim()).toBe("|");
  });

  it("composes astral mosaic cells whole, gutter stays at cell 40", () => {
    // U+1FBB9 SEPARATED BLOCK SEXTANT-... is one cell, two UTF-16 units.
    const sextant = "\u{1FBB9}";
    const full = sextant.repeat(40);
    const rows = composeSpreadRows([full, sextant.repeat(41)], [full]);
    for (const row of rows) {
      expect(Array.from(row)).toHaveLength(81);
      expect(Array.from(row)[40]).toBe("|");
      // No lone surrogates anywhere in the composed row.
      expect(row.isWellFormed()).toBe(true);
    }
    expect(Array.from(rows[0]).slice(0, 40).join("")).toBe(full);
    // Over-wide panel truncates by cell, not by UTF-16 unit.
    expect(Array.from(rows[1]).slice(0, 40).join("")).toBe(full);
    // A multi-cell gutter cannot widen the spread.
    const wide = composeSpreadRows(["L"], ["R"], "||");
    expect(Array.from(wide[0])).toHaveLength(81);
    expect(Array.from(wide[0])[40]).toBe("|");
  });

  it("non-finite indexes collapse to the front cover, never NaN", () => {
    expect(bookSpread(pages, Number.NaN).index).toBe(0);
    expect(bookSpread(pages, Number.NaN).left).toBe("p700");
    expect(bookSpread(pages, Number.POSITIVE_INFINITY).index).toBe(0);
    expect(spreadIndexForPage(Number.NaN)).toBe(0);
    expect(spreadCount(Number.NaN)).toBe(0);
  });

  it("empty book is a single blank spread state", () => {
    const spread = bookSpread([], 0);
    expect(spread.left).toBeNull();
    expect(spread.spreadCount).toBe(0);
    expect(spread.canFlipNext).toBe(false);
  });
});
