import { describe, expect, it } from "vitest";
import { BEDSTEAD_ATLAS } from "../src/seeds/bedstead-atlas";
import atlasReference from "../../../seeds/gridcore/glyph-atlas.bedstead.json";

const latin1Key = (code: number): string =>
  `U+${code.toString(16).toUpperCase().padStart(4, "0")}`;

describe("bedstead atlas", () => {
  it("bakes the full Latin-1 range so glyphs render deterministically", () => {
    for (let code = 0xa0; code <= 0xff; code++) {
      expect(latin1Key(code) in BEDSTEAD_ATLAS.glyphs).toBe(true);
    }
  });

  it("covers the same glyph keys as the JSON reference", () => {
    const tsKeys = Object.keys(BEDSTEAD_ATLAS.glyphs).sort();
    const jsonKeys = Object.keys(atlasReference.glyphs).sort();
    expect(tsKeys).toEqual(jsonKeys);
    expect(tsKeys.length).toBeGreaterThanOrEqual(394);
  });

  it("keeps ASCII glyphs baked alongside the Latin-1 range", () => {
    expect("U+0020" in BEDSTEAD_ATLAS.glyphs).toBe(true);
    expect("U+007E" in BEDSTEAD_ATLAS.glyphs).toBe(true);
  });
});
