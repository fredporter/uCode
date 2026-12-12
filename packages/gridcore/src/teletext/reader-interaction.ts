import { registerDotsH, registerDotsW, TALL_CELL } from "../coordinates/dot";
import type { GridRegion, LatticeRect } from "../interaction";
import { fasttextSegments } from "./page";

export interface ReaderFasttextLink {
  label: string;
  page: number;
}

export function readingCellRect(
  col: number,
  row: number,
  width: number,
  height = 1,
): LatticeRect {
  const latticeWidth = registerDotsW(TALL_CELL);
  const latticeHeight = registerDotsH(TALL_CELL);
  return {
    x: col * latticeWidth,
    y: row * latticeHeight,
    width: width * latticeWidth,
    height: height * latticeHeight,
  };
}

export interface TeletextReaderRegionOptions {
  /**
   * The index line the page body starts on. Lines at or after this index are
   * not page links (a header that names a page must not navigate away).
   */
  linkStartLine?: number;
  /**
   * The first page-row the content renders on (default 6: the reader
   * renderer's title/masthead block). Hosts whose surface renders content
   * from a different row pass theirs so a region covers the row it labels.
   */
  linkStartRow?: number;
  /** Extra semantic controls below the body (subpage, back, retry…). */
  controls?: readonly { id: string; label: string; action: GridRegion["action"] }[];
}

/**
 * Semantic page and FASTEXT regions for the modern Teletext reader.
 *
 * Page-link rows span the full reading width so a touch target is the whole
 * line; FASTEXT stripes share the renderer's remainder-aware layout
 * (`fasttextSegments`), so the region a pointer hits is the stripe it sees.
 */
export function teletextReaderRegions(
  lines: readonly string[],
  cols: number,
  rows: number,
  fasttext: readonly ReaderFasttextLink[],
  options: TeletextReaderRegionOptions = {},
): GridRegion[] {
  const regions: GridRegion[] = [];
  lines.forEach((line, index) => {
    if (options.linkStartLine !== undefined && index < options.linkStartLine) return;
    const match = line.match(/\b(\d{3})\b/);
    if (!match) return;
    const page = Number(match[1]);
    regions.push({
      id: `teletext-page-${page}-${index}`,
      bounds: readingCellRect(0, (options.linkStartRow ?? 6) + index, cols),
      action: { type: "page", page },
      label: line.trim(),
      role: "link",
      focusOrder: index,
    });
  });

  const segments = fasttextSegments(cols, fasttext.length);
  fasttext.forEach((link, index) => {
    const segment = segments[index];
    regions.push({
      id: `teletext-fasttext-${index}`,
      bounds: readingCellRect(segment.start, rows - 2, segment.width),
      action: { type: "fasttext", index },
      label: `${link.label}, page ${link.page}`,
      role: "link",
      focusOrder: 100 + index,
    });
  });

  // Controls sit on the row above FASTEXT (rows-3), tiled across the page
  // width with the same remainder-aware segments as FASTEXT so each control
  // owns a distinct rect a pointer can actually hit. (Previously every
  // control shared the identical full-width bounds, so hit-testing could
  // only ever return the first.)
  const controls = options.controls ?? [];
  if (controls.length > 0) {
    const segments = fasttextSegments(cols, controls.length);
    controls.forEach((control, index) => {
      const segment = segments[index];
      regions.push({
        id: `teletext-control-${control.id}`,
        bounds: readingCellRect(segment.start, Math.max(0, rows - 3), segment.width),
        action: control.action,
        label: control.label,
        role: "button",
        focusOrder: 200 + index,
      });
    });
  }
  return regions;
}
