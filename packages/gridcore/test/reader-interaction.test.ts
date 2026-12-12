import { describe, expect, it } from "vitest";
import { actionFromKey, actionFromPoint, gridAction } from "../src/interaction";
import { readingCellRect, teletextReaderRegions } from "../src/teletext";
import {
  createTeletextReaderState,
  dispatchTeletextAction,
  resolveTeletextEntry,
  teletextKeypadAction,
} from "../src/teletext/reader-state";

describe("modern Teletext semantic regions", () => {
  it("creates page links and FASTEXT targets in lattice coordinates", () => {
    const regions = teletextReaderRegions(
      ["NEWS ........ 101", "not a link"],
      74,
      25,
      [{ label: "Index", page: 100 }],
    );
    expect(regions.map((region) => region.id)).toEqual([
      "teletext-page-101-0",
      "teletext-fasttext-0",
    ]);
    expect(regions[0].bounds).toEqual(readingCellRect(0, 6, 74));
  });

  it("tiles FASTEXT regions with the renderer layout (74 = 19/19/18/18)", () => {
    const regions = teletextReaderRegions(
      [],
      74,
      25,
      [
        { label: "Index", page: 100 },
        { label: "Docs", page: 200 },
        { label: "Knowledge", page: 300 },
        { label: "Help", page: 888 },
      ],
    );
    expect(regions.map((region) => region.bounds)).toEqual([
      readingCellRect(0, 23, 19),
      readingCellRect(19, 23, 19),
      readingCellRect(38, 23, 18),
      readingCellRect(56, 23, 18),
    ]);
  });

  it("keeps header lines out of page links", () => {
    const regions = teletextReaderRegions(
      ["P101 uCode", "NEWS ........ 101"],
      74,
      25,
      [],
      { linkStartLine: 1 },
    );
    expect(regions.map((region) => region.action)).toEqual([
      { type: "page", page: 101 },
    ]);
  });

  it("routes pointer, touch, keyboard and keypad through one state machine", () => {
    const fasttext = [
      { label: "Index", page: 100 },
      { label: "Docs", page: 200 },
    ];
    const regions = teletextReaderRegions(
      ["  GUIDE .......... 300"],
      74,
      25,
      fasttext,
    );
    const state = createTeletextReaderState(101);

    const pointer = actionFromPoint(regions, regions[0].bounds.x + 1, regions[0].bounds.y + 1, "pointer")!;
    expect(dispatchTeletextAction(state, pointer, { fasttext }).page).toBe(300);

    const touch = actionFromPoint(regions, regions[2].bounds.x + 1, regions[2].bounds.y + 1, "touch")!;
    expect(touch.source).toBe("touch");
    expect(dispatchTeletextAction(state, touch, { fasttext }).page).toBe(200);

    const keypad = gridAction(teletextKeypadAction("2")!, "keypad", "keydown");
    const afterDigit = dispatchTeletextAction(
      state,
      gridAction(teletextKeypadAction("5")!, "keypad", "keydown"),
      { fasttext },
    );
    expect(dispatchTeletextAction(afterDigit, keypad, { fasttext }).entry).toBe("52");

    const keyboard = actionFromKey({ key: "Escape" })!;
    expect(dispatchTeletextAction(
      dispatchTeletextAction(state, pointer, { fasttext }),
      keyboard,
      { fasttext },
    ).page).toBe(101);

    const subpage = gridAction({ type: "subpage", delta: 1 }, "keyboard", "keydown");
    expect(dispatchTeletextAction(state, subpage, { fasttext, subpages: 3 }).subpage).toBe(1);
    expect(resolveTeletextEntry(state, 250).page).toBe(250);
    expect(resolveTeletextEntry(state, null)).toBe(state);
  });

  it("F1: extra controls get distinct, individually hittable rects", () => {
    const regions = teletextReaderRegions([], 74, 25, [], {
      controls: [
        { id: "subpage", label: "Next subpage", action: { type: "subpage", delta: 1 } },
        { id: "retry", label: "Retry", action: { type: "tool", tool: "retry" } },
      ],
    });
    expect(regions.map((region) => region.bounds)).toEqual([
      readingCellRect(0, 22, 37),
      readingCellRect(37, 22, 37),
    ]);
    // A point in the second half resolves to the second control, not the first.
    expect(
      actionFromPoint(regions, regions[1].bounds.x + 1, regions[1].bounds.y + 1, "pointer")?.action,
    ).toEqual({ type: "tool", tool: "retry" });
    expect(
      actionFromPoint(regions, regions[0].bounds.x + 1, regions[0].bounds.y + 1, "pointer")?.action,
    ).toEqual({ type: "subpage", delta: 1 });
  });

  it("F1: linkStartRow places page links on the host's content rows", () => {
    const regions = teletextReaderRegions(["NEWS ........ 101"], 40, 25, [], {
      linkStartRow: 2,
    });
    expect(regions[0].bounds).toEqual(readingCellRect(0, 2, 40));
  });

  it("activates the same page action from a touch hit", () => {
    const regions = teletextReaderRegions(
      ["  200  Documentation"],
      74,
      25,
      [],
    );
    const bounds = regions[0].bounds;
    expect(
      actionFromPoint(regions, bounds.x + 1, bounds.y + 1, "touch")?.action,
    ).toEqual({ type: "page", page: 200 });
  });
});
