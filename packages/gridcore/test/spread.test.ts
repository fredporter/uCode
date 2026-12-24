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

  it("empty book is a single blank spread state", () => {
    const spread = bookSpread([], 0);
    expect(spread.left).toBeNull();
    expect(spread.spreadCount).toBe(0);
    expect(spread.canFlipNext).toBe(false);
  });
});
